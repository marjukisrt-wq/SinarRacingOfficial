const fs = require("fs");
const path = require("path");
const supabase = require("../config/supabase");
const cashbonModel = require("./cashbon");

const LOCAL_FILE = path.resolve(__dirname, "../../data/mechanics.json");
const CLOUD_FALLBACK_ID = 99; // Row cadangan di Supabase store_settings jika tabel mechanics belum dibuat

const withTimeout = (promise, ms = 3000) => {
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error("Supabase request timeout")), ms)
    ),
  ]);
};

// Baca cadangan lokal file JSON (jika filesystem writable)
const readLocalMechanics = () => {
  try {
    if (!fs.existsSync(LOCAL_FILE)) {
      return [];
    }
    const data = fs.readFileSync(LOCAL_FILE, "utf-8");
    return JSON.parse(data || "[]");
  } catch (e) {
    return [];
  }
};

const writeLocalMechanics = (data) => {
  try {
    fs.writeFileSync(LOCAL_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (e) {
    // Abaikan jika di Vercel serverless read-only filesystem
  }
};

// Helper: Cek apakah tabel dedicated 'mechanics' ada di Supabase
let dedicatedTableExists = null;
const checkDedicatedTable = async () => {
  if (dedicatedTableExists !== null) return dedicatedTableExists;
  try {
    const { error } = await withTimeout(supabase.from("mechanics").select("id").limit(1), 2500);
    if (!error) {
      dedicatedTableExists = true;
      return true;
    }
    if (error && error.code === "PGRST205") {
      dedicatedTableExists = false;
      return false;
    }
  } catch (e) {
    // Timeout atau offline
  }
  return false;
};

// Helper: Ambil data mekanik dari Supabase Cloud Store (id: 99)
const readCloudStore = async () => {
  try {
    const { data, error } = await withTimeout(
      supabase.from("store_settings").select("address").eq("id", CLOUD_FALLBACK_ID).single(),
      3000
    );
    if (!error && data && data.address) {
      const parsed = JSON.parse(data.address);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}

  return null;
};

// Helper: Simpan data mekanik ke Supabase Cloud Store (id: 99)
const writeCloudStore = async (list) => {
  try {
    await withTimeout(
      supabase.from("store_settings").upsert({
        id: CLOUD_FALLBACK_ID,
        store_name: "__MECHANICS_DATA__",
        tagline: "MECHANICS",
        address: JSON.stringify(list),
        phone: "SYSTEM",
        updated_at: new Date().toISOString(),
      }),
      3500
    );
  } catch (e) {
    console.warn("Gagal simpan ke Supabase Cloud Store id 99:", e?.message);
  }
};

module.exports = {
  getAllMechanics: async (includeInactive = false) => {
    // 1. Coba dari tabel dedicated Supabase jika ada
    const hasTable = await checkDedicatedTable();
    if (hasTable) {
      try {
        let query = supabase.from("mechanics").select("*").order("name", { ascending: true });
        if (!includeInactive) {
          query = query.eq("is_active", true);
        }
        const { data, error } = await withTimeout(query, 3000);
        if (!error && data) return data;
      } catch (e) {}
    }

    // 2. Ambil dari Supabase Cloud Store (id: 99) - Berfungsi di Vercel Production
    let list = await readCloudStore();

    // 3. Fallback ke local JSON jika cloud store kosong
    if (!list || list.length === 0) {
      list = readLocalMechanics();
      if (list.length > 0) {
        writeCloudStore(list).catch(() => {});
      }
    }

    if (!includeInactive) {
      list = list.filter((m) => m.is_active);
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  },

  getMechanicById: async (id) => {
    const hasTable = await checkDedicatedTable();
    if (hasTable) {
      try {
        const { data, error } = await withTimeout(
          supabase.from("mechanics").select("*").eq("id", id).single(),
          2500
        );
        if (!error && data) return data;
      } catch (e) {}
    }

    let list = await readCloudStore();
    if (!list) list = readLocalMechanics();
    return list.find((m) => String(m.id) === String(id)) || null;
  },

  createMechanic: async (mechanicData) => {
    const hasTable = await checkDedicatedTable();
    if (hasTable) {
      try {
        const { data, error } = await withTimeout(
          supabase
            .from("mechanics")
            .insert([{
              name: mechanicData.name,
              phone: mechanicData.phone || "",
              commission_rate: (mechanicData.commission_rate !== undefined && mechanicData.commission_rate !== null && !isNaN(mechanicData.commission_rate)) ? Number(mechanicData.commission_rate) : 50,
              is_active: true,
            }])
            .select()
            .single(),
          3000
        );
        if (!error && data) {
          return data;
        }
      } catch (e) {}
    }

    // Simpan ke Supabase Cloud Store (id: 99)
    let list = await readCloudStore();
    if (!list || list.length === 0) list = readLocalMechanics();

    const newId = list.length > 0 ? Math.max(...list.map((m) => Number(m.id) || 0)) + 1 : 1;
    const newRecord = {
      id: newId,
      name: mechanicData.name,
      phone: mechanicData.phone || "",
      commission_rate: (mechanicData.commission_rate !== undefined && mechanicData.commission_rate !== null && !isNaN(mechanicData.commission_rate)) ? Number(mechanicData.commission_rate) : 50,
      is_active: true,
      created_at: new Date().toISOString(),
    };
    list.push(newRecord);

    await writeCloudStore(list);
    writeLocalMechanics(list);
    return newRecord;
  },

  updateMechanic: async (id, updateData) => {
    const hasTable = await checkDedicatedTable();
    if (hasTable) {
      try {
        const { data, error } = await withTimeout(
          supabase
            .from("mechanics")
            .update(updateData)
            .eq("id", id)
            .select()
            .single(),
          3000
        );
        if (!error && data) {
          return data;
        }
      } catch (e) {}
    }

    // Perbarui di Supabase Cloud Store (id: 99)
    let list = await readCloudStore();
    if (!list || list.length === 0) list = readLocalMechanics();

    const index = list.findIndex((m) => String(m.id) === String(id));
    if (index !== -1) {
      list[index] = { ...list[index], ...updateData, updated_at: new Date().toISOString() };
      await writeCloudStore(list);
      writeLocalMechanics(list);
      return list[index];
    }
    return null;
  },

  deleteMechanic: async (id) => {
    const hasTable = await checkDedicatedTable();
    if (hasTable) {
      try {
        const { data, error } = await withTimeout(
          supabase.from("mechanics").delete().eq("id", id).select().single(),
          3000
        );
        if (!error && data) {
          return data;
        }
      } catch (e) {}
    }

    // Hapus dari Supabase Cloud Store (id: 99)
    let list = await readCloudStore();
    if (!list || list.length === 0) list = readLocalMechanics();

    const index = list.findIndex((m) => String(m.id) === String(id));
    if (index !== -1) {
      const removed = list.splice(index, 1);
      await writeCloudStore(list);
      writeLocalMechanics(list);
      return removed[0];
    }
    return null;
  },

  // Rekap Jasa per Mekanik (Mendukung Rentang Tanggal / Per 2 Minggu Sabtu, maupun Bulanan Data Lama)
  getMonthlyRecap: async (yearMonth, period = "full", customStart = null, customEnd = null) => {
    const monthNames = [
      "Januari", "Februari", "Maret", "April", "Mei", "Juni",
      "Juli", "Agustus", "September", "Oktober", "November", "Desember",
    ];
    const shortMonthNames = [
      "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
      "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
    ];
    const weekdayNames = [
      "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu",
    ];

    const formatIdDateWithDay = (yyyyMmDd) => {
      const [yy, mm, dd] = yyyyMmDd.split("-").map(Number);
      const dt = new Date(Date.UTC(yy, (mm || 1) - 1, dd || 1));
      const dayName = weekdayNames[dt.getUTCDay()];
      const monName = shortMonthNames[(mm || 1) - 1] || mm;
      return `${dayName}, ${dd} ${monName} ${yy}`;
    };

    const isValidDateStr = (s) => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

    let target = yearMonth;
    let normalizedPeriod = period === "p1" || period === "p2" ? period : "full";
    let startDate = "";
    let endDate = "";
    let periodLabel = "";
    let dateRangeMeta = {};

    if (isValidDateStr(customStart) && isValidDateStr(customEnd)) {
      const [sStr, eStr] = customStart <= customEnd ? [customStart, customEnd] : [customEnd, customStart];
      startDate = new Date(`${sStr}T00:00:00.000+07:00`).toISOString();
      endDate = new Date(`${eStr}T23:59:59.999+07:00`).toISOString();

      const [sy, sm, sd] = sStr.split("-").map(Number);
      const [ey, em, ed] = eStr.split("-").map(Number);
      const diffDays =
        Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86400000) + 1;

      normalizedPeriod = "range";
      target = `${sStr} s/d ${eStr}`;
      periodLabel = `${formatIdDateWithDay(sStr)} – ${formatIdDateWithDay(eStr)} (${diffDays} Hari)`;
      dateRangeMeta = { start: startDate, end: endDate, start_date: sStr, end_date: eStr, days: diffDays };
    } else {
      if (!target) {
        const now = new Date();
        target = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      }

      const [y, m] = target.split("-").map(Number);
      const lastDay = new Date(y, m, 0).getDate();
      const monthLabel = `${monthNames[(m || 1) - 1] || target} ${y}`;

      startDate = `${target}-01T00:00:00.000Z`;
      endDate = `${target}-${String(lastDay).padStart(2, "0")}T23:59:59.999Z`;
      periodLabel = `Bulanan (${monthLabel})`;

      if (normalizedPeriod === "p1") {
        startDate = `${target}-01T00:00:00.000Z`;
        // 15th 23:59:59.999 WIB (UTC+7)
        endDate = `${target}-15T16:59:59.999Z`;
        periodLabel = `Periode 1 (1–15 ${monthLabel})`;
      } else if (normalizedPeriod === "p2") {
        // 16th 00:00:00.000 WIB (UTC+7)
        startDate = `${target}-15T17:00:00.000Z`;
        endDate = `${target}-${String(lastDay).padStart(2, "0")}T23:59:59.999Z`;
        periodLabel = `Periode 2 (16–${lastDay} ${monthLabel})`;
      }
      dateRangeMeta = { start: startDate, end: endDate, last_day: lastDay };
    }

    // Ambil transaksi COMPLETED
    let transactions = [];
    try {
      const { data, error } = await withTimeout(
        supabase
          .from("transactions")
          .select(`
            id, invoice_number, created_at, customer_name, vehicle_plate, vehicle_model,
            items:transaction_items (*)
          `)
          .neq("status", "DRAFT")
          .gte("created_at", startDate)
          .lte("created_at", endDate)
          .order("created_at", { ascending: true }),
        3500
      );

      if (!error && data) {
        transactions = data;
      }
    } catch (e) {
      console.warn("Gagal mengambil transaksi Supabase untuk rekap mekanik:", e?.message);
    }

    // Ambil daftar mekanik terdaftar
    let mechanicsList = await module.exports.getAllMechanics(true);

    const mechanicMap = {};
    for (const m of mechanicsList) {
      mechanicMap[m.name.toLowerCase().trim()] = {
        id: m.id,
        name: m.name,
        phone: m.phone || "",
        commission_rate: (m.commission_rate !== undefined && m.commission_rate !== null && !isNaN(m.commission_rate)) ? Number(m.commission_rate) : 50,
        total_services: 0,
        total_revenue: 0,
        total_commission: 0,
        total_workshop_share: 0,
        jobs: [],
      };
    }

    // Kategori "Belum Dipilih / Umum"
    const unassignedKey = "umum / tanpa mekanik";
    mechanicMap[unassignedKey] = {
      id: null,
      name: "Umum / Belum Dipilih",
      phone: "-",
      commission_rate: 0,
      total_services: 0,
      total_revenue: 0,
      total_commission: 0,
      total_workshop_share: 0,
      jobs: [],
    };

    let totalWorkshopServiceOmset = 0;
    let totalWorkshopServiceCount = 0;

    for (const trx of transactions) {
      if (!trx.items || !Array.isArray(trx.items)) continue;

      for (const item of trx.items) {
        if (!item.is_service) continue;

        const servicePrice = Number(item.subtotal || item.unit_price * item.quantity || 0);
        totalWorkshopServiceOmset += servicePrice;
        totalWorkshopServiceCount += Number(item.quantity || 1);

        // Ambil nama mekanik & persentase komisi: prioritaskan item.mechanic_name dan brand_name (MEK:Nama#Persen)
        let mechName = (item.mechanic_name || "").trim();
        let customRate = null;

        if (item.brand_name && item.brand_name.startsWith("MEK:")) {
          const rawMek = item.brand_name.replace("MEK:", "").trim();
          if (rawMek.includes("#")) {
            const parts = rawMek.split("#");
            if (!mechName) mechName = parts[0].trim();
            const rNum = Number(parts[1]);
            customRate = !isNaN(rNum) ? rNum : null;
          } else if (rawMek.includes("@")) {
            const parts = rawMek.split("@");
            if (!mechName) mechName = parts[0].trim();
          } else {
            if (!mechName) mechName = rawMek;
          }
        }

        let key = mechName ? mechName.toLowerCase() : unassignedKey;

        // Jika mekanik diinput manual di kasir / rekap (belum terdaftar di master data)
        if (!mechanicMap[key]) {
          mechanicMap[key] = {
            id: item.mechanic_id || null,
            name: mechName,
            phone: "-",
            commission_rate: 50,
            total_services: 0,
            total_revenue: 0,
            total_commission: 0,
            total_workshop_share: 0,
            jobs: [],
          };
        }

        const mObj = mechanicMap[key];
        // Jika mekanik terdaftar di master Data Mekanik, utamakan persentase yang diset oleh admin
        const commRate = (mObj.id && mObj.commission_rate !== undefined)
          ? mObj.commission_rate
          : (customRate !== null ? customRate : (mObj.commission_rate !== undefined ? mObj.commission_rate : 50));
        const commissionAmount = Math.round((servicePrice * commRate) / 100);
        const workshopShare = servicePrice - commissionAmount;

        mObj.total_services += Number(item.quantity || 1);
        mObj.total_revenue += servicePrice;
        mObj.total_commission += commissionAmount;
        mObj.total_workshop_share += workshopShare;
        mObj.jobs.push({
          id: trx.id,
          item_id: item.id,
          invoice_number: trx.invoice_number,
          date: trx.created_at,
          customer_name: trx.customer_name,
          vehicle_plate: trx.vehicle_plate || "-",
          vehicle_model: trx.vehicle_model || "-",
          service_name: item.product_name,
          quantity: item.quantity,
          price: item.unit_price,
          subtotal: servicePrice,
          rate_percent: commRate,
          commission: commissionAmount,
          workshop_share: workshopShare,
        });
      }
    }

    const recapList = Object.values(mechanicMap)
      .filter((m) => m.total_services > 0 || (m.name !== "Umum / Belum Dipilih"))
      .sort((a, b) => b.total_revenue - a.total_revenue);

    // Hitung saldo & riwayat cashbon per mekanik tanpa mengubah komisi bruto
    let allCashbons = [];
    try {
      allCashbons = await cashbonModel.getAllCashbons();
    } catch (e) {
      allCashbons = [];
    }

    const cbStart =
      dateRangeMeta.start_date ||
      (normalizedPeriod === "p2" ? `${target}-16` : `${target}-01`);
    const cbEnd =
      dateRangeMeta.end_date ||
      (normalizedPeriod === "p1"
        ? `${target}-15`
        : `${target}-${String(dateRangeMeta.last_day || 31).padStart(2, "0")}`);

    const cashbonSummaryMap = cashbonModel.summarizeByMechanic(
      mechanicsList,
      allCashbons,
      cbStart,
      cbEnd
    );

    let totalMechanicCommission = 0;
    let totalOutstandingCashbon = 0;
    for (const m of recapList) {
      totalMechanicCommission += m.total_commission || 0;
      const key = String(m.name || "").toLowerCase().trim();
      const cbStats = cashbonSummaryMap[key];
      const outstanding = cbStats ? cbStats.outstanding_cashbon : 0;

      m.outstanding_cashbon = outstanding;
      m.total_cashbon_borrowed = cbStats ? cbStats.total_borrowed : 0;
      m.total_cashbon_paid = cbStats ? cbStats.total_paid : 0;
      m.period_cashbon_borrowed = cbStats ? cbStats.period_borrowed : 0;
      m.period_cashbon_paid = cbStats ? cbStats.period_paid : 0;
      m.net_salary = Math.max(0, (m.total_commission || 0) - outstanding);

      if (m.name !== "Umum / Belum Dipilih") {
        totalOutstandingCashbon += outstanding;
      }
    }
    const totalWorkshopServiceProfit = totalWorkshopServiceOmset - totalMechanicCommission;

    return {
      period: target,
      period_type: normalizedPeriod,
      period_label: periodLabel,
      date_range: dateRangeMeta,
      total_workshop_service_omset: totalWorkshopServiceOmset,
      total_workshop_service_count: totalWorkshopServiceCount,
      total_mechanic_commission: totalMechanicCommission,
      total_workshop_service_profit: totalWorkshopServiceProfit,
      total_outstanding_cashbon: totalOutstandingCashbon,
      mechanics: recapList,
    };
  },

  // Input Jasa Mekanik Manual langsung dari menu Rekap Mekanik
  createManualServiceJob: async (jobData) => {
    const transactionModel = require("./transaction");
    const now = jobData.date ? new Date(jobData.date) : new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, "");
    const rand = Math.floor(1000 + Math.random() * 9000);
    const invoiceNumber = `MAN-${dateStr}-${rand}`;
    const price = Number(jobData.price) || 0;
    const rawRate = Number(jobData.commission_rate);
    const rate = (jobData.commission_rate !== undefined && jobData.commission_rate !== null && !isNaN(rawRate)) ? rawRate : 50;
    const mechName = (jobData.mechanic_name || "").trim();

    const trxPayload = {
      invoice_number: invoiceNumber,
      customer_name: jobData.customer_name?.trim() || "Servis Manual",
      vehicle_plate: (jobData.vehicle_plate || "").trim().toUpperCase() || "-",
      vehicle_model: (jobData.vehicle_model || "").trim() || "Motor",
      subtotal: price,
      discount: 0,
      total_amount: price,
      payment_method: "TUNAI",
      cash_given: price,
      change_due: 0,
      status: "COMPLETED",
      notes: jobData.notes ? `[INPUT MANUAL MEKANIK] ${jobData.notes}` : "[INPUT MANUAL MEKANIK]",
      created_at: now.toISOString(),
    };

    const items = [
      {
        product_name: (jobData.service_name || "Jasa Servis Manual").trim(),
        is_service: true,
        unit_price: price,
        quantity: 1,
        subtotal: price,
        mechanic_name: mechName,
        mechanic_rate: rate,
        brand_name: mechName ? (rate !== 50 ? `MEK:${mechName}#${rate}` : `MEK:${mechName}`) : "JASA",
      },
    ];

    const result = await transactionModel.createTransaction(trxPayload, items);
    return result;
  },

  // Edit / Ganti Mekanik pada item jasa transaksi yang sudah tercatat (Khusus Super Admin)
  // Tidak mengubah harga, qty, subtotal, tanggal, atau histori transaksi lain
  updateJobMechanic: async (itemId, mechanicName) => {
    const { data: existingItem, error: fetchErr } = await withTimeout(
      supabase
        .from("transaction_items")
        .select("*")
        .eq("id", itemId)
        .single(),
      3500
    );

    if (fetchErr || !existingItem) {
      const notFoundErr = new Error("Item jasa transaksi tidak ditemukan");
      notFoundErr.statusCode = 404;
      throw notFoundErr;
    }

    if (!existingItem.is_service) {
      const badReqErr = new Error("Hanya item jasa servis yang dapat diubah mekaniknya");
      badReqErr.statusCode = 400;
      throw badReqErr;
    }

    const cleanMechName = (mechanicName || "").trim();
    let brandVal = "JASA";
    let matchedMech = null;
    let canonicalName = "";

    if (cleanMechName) {
      const allMechanics = await module.exports.getAllMechanics(true);
      matchedMech = allMechanics.find(
        (m) => m.name.toLowerCase().trim() === cleanMechName.toLowerCase()
      );
      const rawRate = matchedMech ? Number(matchedMech.commission_rate) : NaN;
      const rate =
        matchedMech && matchedMech.commission_rate !== undefined && matchedMech.commission_rate !== null && !isNaN(rawRate)
          ? rawRate
          : 50;
      canonicalName = matchedMech ? matchedMech.name : cleanMechName;
      brandVal = rate !== 50 ? `MEK:${canonicalName}#${rate}` : `MEK:${canonicalName}`;
    }

    const updateFields = { brand_name: brandVal };
    if (Object.prototype.hasOwnProperty.call(existingItem, "mechanic_name")) {
      updateFields.mechanic_name = canonicalName || null;
    }
    if (Object.prototype.hasOwnProperty.call(existingItem, "mechanic_id")) {
      updateFields.mechanic_id = matchedMech ? matchedMech.id : null;
    }

    const { data: updatedItem, error: updateErr } = await withTimeout(
      supabase
        .from("transaction_items")
        .update(updateFields)
        .eq("id", itemId)
        .select()
        .single(),
      3500
    );

    if (updateErr) {
      throw updateErr;
    }

    return updatedItem;
  },
};
