const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const supabase = require("../config/supabase");

const LOCAL_CASHBON_FILE = path.resolve(__dirname, "../../data/cashbons.json");
const CLOUD_CASHBON_ID = 98; // Row cadangan di Supabase store_settings jika tabel mechanic_cashbons belum dibuat

const withTimeout = (promise, ms = 3500) => {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Supabase request timeout")), ms)
    ),
  ]);
};

const readLocalCashbons = () => {
  try {
    if (!fs.existsSync(LOCAL_CASHBON_FILE)) return [];
    const raw = fs.readFileSync(LOCAL_CASHBON_FILE, "utf-8");
    const parsed = JSON.parse(raw || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
};

const writeLocalCashbons = (list) => {
  try {
    fs.writeFileSync(LOCAL_CASHBON_FILE, JSON.stringify(list, null, 2), "utf-8");
  } catch (e) {
    // Abaikan jika filesystem serverless Vercel read-only
  }
};

let dedicatedCashbonTableExists = null;
const checkCashbonTable = async () => {
  if (dedicatedCashbonTableExists !== null) return dedicatedCashbonTableExists;
  try {
    const { error } = await withTimeout(
      supabase.from("mechanic_cashbons").select("id").limit(1),
      2500
    );
    if (!error) {
      dedicatedCashbonTableExists = true;
      return true;
    }
    if (error && error.code === "PGRST205") {
      dedicatedCashbonTableExists = false;
      return false;
    }
  } catch (e) {
    // Timeout atau offline
  }
  return false;
};

const readCloudCashbons = async () => {
  try {
    const { data, error } = await withTimeout(
      supabase
        .from("store_settings")
        .select("address")
        .eq("id", CLOUD_CASHBON_ID)
        .single(),
      3000
    );
    if (!error && data && data.address) {
      const parsed = JSON.parse(data.address);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return null;
};

const writeCloudCashbons = async (list) => {
  await withTimeout(
    supabase.from("store_settings").upsert({
      id: CLOUD_CASHBON_ID,
      store_name: "__CASHBONS_DATA__",
      tagline: "CASHBONS",
      address: JSON.stringify(list),
      phone: "SYSTEM",
      updated_at: new Date().toISOString(),
    }),
    3500
  );
};

const sortCashbonsNewest = (list) => {
  return [...list].sort((a, b) => {
    const dateDiff = String(b.date || "").localeCompare(String(a.date || ""));
    if (dateDiff !== 0) return dateDiff;
    return String(b.created_at || "").localeCompare(String(a.created_at || ""));
  });
};

module.exports = {
  getStorageMode: async () => {
    const hasTable = await checkCashbonTable();
    return hasTable ? "mechanic_cashbons" : "store_settings_98";
  },

  getAllCashbons: async () => {
    const hasTable = await checkCashbonTable();
    if (hasTable) {
      try {
        const { data, error } = await withTimeout(
          supabase
            .from("mechanic_cashbons")
            .select("*")
            .order("date", { ascending: false })
            .order("created_at", { ascending: false }),
          3500
        );
        if (!error && Array.isArray(data)) return data;
      } catch (e) {
        console.warn("Gagal baca mechanic_cashbons Supabase:", e?.message);
      }
    }

    let list = await readCloudCashbons();
    if (!list) {
      list = readLocalCashbons();
    }
    return sortCashbonsNewest(list);
  },

  createCashbon: async (payload) => {
    const amount = Number(payload.amount) || 0;
    const type = String(payload.type || "PINJAM").toUpperCase() === "BAYAR" ? "BAYAR" : "PINJAM";
    const mechName = String(payload.mechanic_name || "").trim();
    const dateStr =
      typeof payload.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(payload.date)
        ? payload.date
        : new Date().toISOString().slice(0, 10);

    const newRecord = {
      id: crypto.randomUUID ? crypto.randomUUID() : `cb_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      mechanic_id: payload.mechanic_id ? Number(payload.mechanic_id) : null,
      mechanic_name: mechName,
      type,
      amount,
      date: dateStr,
      notes: String(payload.notes || "").trim(),
      created_by: String(payload.created_by || "Admin").trim(),
      created_at: new Date().toISOString(),
    };

    const hasTable = await checkCashbonTable();
    if (hasTable) {
      const { data, error } = await withTimeout(
        supabase.from("mechanic_cashbons").insert([newRecord]).select().single(),
        3500
      );
      if (!error && data) return data;
      if (error) throw error;
    }

    let list = await readCloudCashbons();
    if (!list) list = readLocalCashbons();
    list.unshift(newRecord);

    await writeCloudCashbons(list);
    writeLocalCashbons(list);
    return newRecord;
  },

  deleteCashbon: async (id) => {
    const hasTable = await checkCashbonTable();
    if (hasTable) {
      const { data, error } = await withTimeout(
        supabase.from("mechanic_cashbons").delete().eq("id", id).select().single(),
        3500
      );
      if (!error && data) return data;
    }

    let list = await readCloudCashbons();
    if (!list) list = readLocalCashbons();
    const idx = list.findIndex((item) => String(item.id) === String(id));
    if (idx === -1) return null;

    const [removed] = list.splice(idx, 1);
    await writeCloudCashbons(list);
    writeLocalCashbons(list);
    return removed;
  },

  summarizeByMechanic: (mechanicsList = [], allCashbons = [], startDateStr = null, endDateStr = null) => {
    const summaryMap = {};

    const ensureEntry = (name, mechId = null) => {
      const key = String(name || "").toLowerCase().trim();
      if (!key) return null;
      if (!summaryMap[key]) {
        summaryMap[key] = {
          mechanic_id: mechId,
          mechanic_name: name,
          total_borrowed: 0,
          total_paid: 0,
          outstanding_cashbon: 0,
          period_borrowed: 0,
          period_paid: 0,
        };
      }
      return summaryMap[key];
    };

    for (const m of mechanicsList) {
      ensureEntry(m.name, m.id);
    }

    for (const cb of allCashbons) {
      const entry = ensureEntry(cb.mechanic_name, cb.mechanic_id);
      if (!entry) continue;

      const amt = Number(cb.amount) || 0;
      const inRange =
        Boolean(startDateStr && endDateStr) &&
        String(cb.date || "") >= startDateStr &&
        String(cb.date || "") <= endDateStr;

      if (cb.type === "BAYAR") {
        entry.total_paid += amt;
        if (inRange) entry.period_paid += amt;
      } else {
        entry.total_borrowed += amt;
        if (inRange) entry.period_borrowed += amt;
      }
    }

    for (const key of Object.keys(summaryMap)) {
      const item = summaryMap[key];
      item.outstanding_cashbon = Math.max(0, item.total_borrowed - item.total_paid);
    }

    return summaryMap;
  },
};
