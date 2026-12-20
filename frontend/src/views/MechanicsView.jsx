import React, { useState, useEffect } from 'react';
import api from '../utils/api';
import { useAuth } from '../context/AuthContext';
import {
  IoBuildOutline,
  IoPersonAddOutline,
  IoCalendarOutline,
  IoCashOutline,
  IoCheckmarkDoneCircleOutline,
  IoPeopleOutline,
  IoPrintOutline,
  IoPencilOutline,
  IoTrashOutline,
  IoCloseOutline,
  IoEyeOutline,
  IoDocumentTextOutline,
  IoAddCircleOutline,
  IoWalletOutline,
  IoConstructOutline,
  IoReceiptOutline,
  IoWarningOutline,
  IoPersonOutline,
  IoChevronBackOutline,
  IoChevronForwardOutline,
} from 'react-icons/io5';

// Format angka menjadi format ribuan Rupiah
const formatRupiahInput = (val) => {
  if (val === undefined || val === null || val === '') return '';
  const cleanNumber = String(val).replace(/\D/g, '');
  if (!cleanNumber) return '';
  return new Intl.NumberFormat('id-ID').format(cleanNumber);
};

const parseRupiahInput = (val) => {
  const cleanNumber = String(val).replace(/\D/g, '');
  return cleanNumber ? Number(cleanNumber) : 0;
};

const resolveCommissionRate = (rate) => {
  if (rate === undefined || rate === null || rate === '') return 50;
  const num = Number(rate);
  return !isNaN(num) ? num : 50;
};

const formatUtcDateStr = (utcMs) => {
  const d = new Date(utcMs);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
};

const addDaysToDateStr = (yyyyMmDd, deltaDays) => {
  const [y, m, d] = yyyyMmDd.split('-').map(Number);
  const utc = Date.UTC(y, (m || 1) - 1, d || 1) + deltaDays * 86400000;
  return formatUtcDateStr(utc);
};

// Siklus gajian 2 minggu fix di hari Sabtu (Minggu s/d Sabtu = 14 hari, patokan gajian Sabtu 26 Des 2026)
const getActiveBiweeklyRange = () => {
  const now = new Date();
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const anchorStartUtc = Date.UTC(2026, 11, 13); // Minggu, 13 Des 2026 -> berakhir Sabtu, 26 Des 2026
  const cycleIndex = Math.floor((todayUtc - anchorStartUtc) / (14 * 86400000));
  const startUtc = anchorStartUtc + cycleIndex * 14 * 86400000;
  const endUtc = startUtc + 13 * 86400000;
  return {
    startDate: formatUtcDateStr(startUtc),
    endDate: formatUtcDateStr(endUtc),
  };
};

export const MechanicsView = () => {
  const { isSuperAdmin } = useAuth();
  const [activeSubTab, setActiveSubTab] = useState('recap'); // 'recap' atau 'manage'
  const [mechanics, setMechanics] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filter Mode: 'range' (Per 2 Minggu Sabtu / Pilih Tanggal) atau 'monthly' (Bulanan Data Lama)
  const currentMonthStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  };
  const getLocalDateStr = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const [filterMode, setFilterMode] = useState('range');
  const [dateRange, setDateRange] = useState(getActiveBiweeklyRange);
  const [selectedMonth, setSelectedMonth] = useState(currentMonthStr());

  // Data Rekap Bulanan
  const [recapData, setRecapData] = useState(null);
  const [loadingRecap, setLoadingRecap] = useState(false);

  // Data Cashbon Mekanik
  const [cashbonData, setCashbonData] = useState({ total_outstanding: 0, summary: [], records: [] });
  const [loadingCashbons, setLoadingCashbons] = useState(false);
  const [cashbonFilterMechanic, setCashbonFilterMechanic] = useState('ALL');
  const [showCashbonModal, setShowCashbonModal] = useState(false);
  const [cashbonLoading, setCashbonLoading] = useState(false);
  const [cashbonError, setCashbonError] = useState(null);
  const [cashbonForm, setCashbonForm] = useState({
    mechanic_name: '',
    type: 'PINJAM',
    amount: 0,
    date: getLocalDateStr(),
    notes: '',
  });

  // Modal Tambah/Edit Mekanik
  const [showModal, setShowModal] = useState(false);
  const [editingMechanic, setEditingMechanic] = useState(null);
  const [formData, setFormData] = useState({ name: '', phone: '', commission_rate: 50 });
  const [formError, setFormError] = useState(null);

  // Modal Detail Rincian Pekerjaan Mekanik
  const [selectedMechanicJobs, setSelectedMechanicJobs] = useState(null);

  // Modal Edit Mekanik Pengerjaan (Khusus Admin / Owner)
  const [editingJob, setEditingJob] = useState(null);
  const [editJobSourceMechanic, setEditJobSourceMechanic] = useState('');
  const [editJobMechName, setEditJobMechName] = useState('');
  const [editJobIsCustom, setEditJobIsCustom] = useState(false);
  const [editJobLoading, setEditJobLoading] = useState(false);
  const [editJobError, setEditJobError] = useState(null);

  // Modal Input Jasa Manual Langsung
  const [showManualJobModal, setShowManualJobModal] = useState(false);
  const [manualJobLoading, setManualJobLoading] = useState(false);
  const [manualJobError, setManualJobError] = useState(null);
  const [manualJobForm, setManualJobForm] = useState({
    mechanic_name: '',
    is_custom_mechanic: false,
    service_name: '',
    vehicle_plate: '',
    vehicle_model: '',
    price: 0,
    commission_rate: 50,
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  });

  // Ambil data mekanik
  const fetchMechanics = async () => {
    try {
      setLoading(true);
      const res = await api.get('/mechanics?include_inactive=true');
      setMechanics(res.data?.data || []);
    } catch (e) {
      console.error('Gagal mengambil daftar mekanik:', e);
    } finally {
      setLoading(false);
    }
  };

  // Ambil rekap (per 2 minggu / pilih tanggal, atau bulanan data lama)
  const fetchRecap = async (opts = {}) => {
    const mode = opts.mode ?? filterMode;
    const start = opts.startDate ?? dateRange.startDate;
    const end = opts.endDate ?? dateRange.endDate;
    const month = opts.month ?? selectedMonth;

    try {
      setLoadingRecap(true);
      const url =
        mode === 'range'
          ? `/mechanics/recap/monthly?start_date=${start}&end_date=${end}`
          : `/mechanics/recap/monthly?month=${month}&period=full`;
      const res = await api.get(url);
      const data = res.data?.data || null;
      setRecapData(data);
      return data;
    } catch (e) {
      console.error('Gagal mengambil rekap mekanik:', e);
      return null;
    } finally {
      setLoadingRecap(false);
    }
  };

  // Ambil data cashbon mekanik
  const fetchCashbons = async () => {
    try {
      setLoadingCashbons(true);
      const res = await api.get('/mechanics/cashbons');
      const data = res.data?.data || { total_outstanding: 0, summary: [], records: [] };
      setCashbonData(data);
      return data;
    } catch (e) {
      console.error('Gagal mengambil data cashbon:', e);
      return null;
    } finally {
      setLoadingCashbons(false);
    }
  };

  useEffect(() => {
    fetchMechanics();
    fetchRecap();
    fetchCashbons();
  }, []);

  const handleOpenCashbonModal = (presetMechanicName = '', presetType = 'PINJAM', presetAmount = 0, presetNotes = '') => {
    if (!isSuperAdmin) return;
    setCashbonError(null);
    const defaultMech = presetMechanicName || mechanics.find((m) => m.is_active)?.name || '';
    setCashbonForm({
      mechanic_name: defaultMech,
      type: presetType,
      amount: presetAmount || 0,
      date: getLocalDateStr(),
      notes: presetNotes || '',
    });
    setShowCashbonModal(true);
  };

  const handleSubmitCashbon = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    if (!cashbonForm.mechanic_name.trim()) {
      setCashbonError('Pilih mekanik terlebih dahulu');
      return;
    }
    const numAmount = Number(cashbonForm.amount) || 0;
    if (numAmount <= 0) {
      setCashbonError('Nominal cashbon harus lebih dari Rp 0');
      return;
    }

    try {
      setCashbonLoading(true);
      setCashbonError(null);
      await api.post('/mechanics/cashbons', {
        mechanic_name: cashbonForm.mechanic_name.trim(),
        type: cashbonForm.type,
        amount: numAmount,
        date: cashbonForm.date,
        notes: cashbonForm.notes.trim(),
      });
      setShowCashbonModal(false);
      await Promise.all([fetchCashbons(), fetchRecap()]);
    } catch (err) {
      setCashbonError(err.response?.data?.message || 'Gagal menyimpan catatan cashbon');
    } finally {
      setCashbonLoading(false);
    }
  };

  const handleDeleteCashbon = async (record) => {
    if (!isSuperAdmin) return;
    const labelType = record.type === 'BAYAR' ? 'pelunasan/potong gaji' : 'pinjaman cashbon';
    if (
      !window.confirm(
        `Hapus catatan ${labelType} ${record.mechanic_name} sebesar Rp ${Number(record.amount).toLocaleString('id-ID')}? Saldo utang akan dihitung ulang otomatis.`
      )
    ) {
      return;
    }
    try {
      await api.delete(`/mechanics/cashbons/${record.id}`);
      await Promise.all([fetchCashbons(), fetchRecap()]);
    } catch (err) {
      alert(err.response?.data?.message || 'Gagal menghapus catatan cashbon');
    }
  };

  const handleFilterModeChange = (nextMode) => {
    setFilterMode(nextMode);
    fetchRecap({ mode: nextMode });
  };

  const handleMonthChange = (e) => {
    const val = e.target.value;
    setSelectedMonth(val);
    fetchRecap({ mode: 'monthly', month: val });
  };

  const handleDateChange = (field, val) => {
    if (!val) return;
    let nextStart = field === 'startDate' ? val : dateRange.startDate;
    let nextEnd = field === 'endDate' ? val : dateRange.endDate;
    if (nextStart > nextEnd) {
      if (field === 'startDate') nextEnd = val;
      else nextStart = val;
    }
    setDateRange({ startDate: nextStart, endDate: nextEnd });
    fetchRecap({ mode: 'range', startDate: nextStart, endDate: nextEnd });
  };

  const handleShiftBiweekly = (deltaDays) => {
    const nextStart = addDaysToDateStr(dateRange.startDate, deltaDays);
    const nextEnd = addDaysToDateStr(dateRange.endDate, deltaDays);
    setDateRange({ startDate: nextStart, endDate: nextEnd });
    fetchRecap({ mode: 'range', startDate: nextStart, endDate: nextEnd });
  };

  const handleResetActiveBiweekly = () => {
    const activeRange = getActiveBiweeklyRange();
    setDateRange(activeRange);
    setFilterMode('range');
    fetchRecap({ mode: 'range', ...activeRange });
  };

  // Buka Modal Tambah/Edit
  const handleOpenModal = (mechanic = null) => {
    setEditingMechanic(mechanic);
    setFormError(null);
    if (mechanic) {
      setFormData({
        name: mechanic.name,
        phone: mechanic.phone || '',
        commission_rate: (mechanic.commission_rate !== undefined && mechanic.commission_rate !== null) ? Number(mechanic.commission_rate) : 50,
      });
    } else {
      setFormData({ name: '', phone: '', commission_rate: 50 });
    }
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Nama mekanik wajib diisi');
      return;
    }

    try {
      if (editingMechanic) {
        await api.put(`/mechanics/${editingMechanic.id}`, formData);
      } else {
        await api.post('/mechanics', formData);
      }
      setShowModal(false);
      fetchMechanics();
      fetchRecap();
    } catch (err) {
      setFormError(err.response?.data?.message || 'Gagal menyimpan data mekanik');
    }
  };

  const handleDeleteMechanic = async (mechanic) => {
    if (!window.confirm(`Yakin ingin menghapus mekanik "${mechanic.name}" dari sistem bengkel? Tindakan ini akan menghapus data mekanik secara permanen.`)) {
      return;
    }

    try {
      await api.delete(`/mechanics/${mechanic.id}`);
      fetchMechanics();
      fetchRecap();
    } catch (e) {
      alert(e.response?.data?.message || 'Gagal menghapus data mekanik');
    }
  };

  const handleToggleActive = async (mechanic) => {
    const confirmText = mechanic.is_active
      ? `Nonaktifkan mekanik "${mechanic.name}"? (Mekanik tidak akan muncul di pilihan kasir)`
      : `Aktifkan kembali mekanik "${mechanic.name}"?`;

    if (!window.confirm(confirmText)) return;

    try {
      await api.put(`/mechanics/${mechanic.id}`, { is_active: !mechanic.is_active });
      fetchMechanics();
      fetchRecap();
    } catch (e) {
      alert('Gagal mengubah status mekanik');
    }
  };

  const handlePrintRecap = () => {
    window.print();
  };

  const handleOpenManualJobModal = (presetMechanicName = '') => {
    setManualJobError(null);
    const defaultMechObj = presetMechanicName 
      ? mechanics.find(m => m.name === presetMechanicName)
      : mechanics.find(m => m.is_active);
    const defaultMech = defaultMechObj?.name || presetMechanicName || '';
    const defaultRate = defaultMechObj ? resolveCommissionRate(defaultMechObj.commission_rate) : 50;
    setManualJobForm({
      mechanic_name: defaultMech,
      is_custom_mechanic: !defaultMech,
      service_name: '',
      vehicle_plate: '',
      vehicle_model: '',
      price: 0,
      commission_rate: defaultRate,
      date: getLocalDateStr(),
      notes: '',
    });
    setShowManualJobModal(true);
  };

  const handleSubmitManualJob = async (e) => {
    e.preventDefault();
    if (!manualJobForm.service_name.trim()) {
      setManualJobError('Nama pekerjaan / jasa servis wajib diisi');
      return;
    }
    const numPrice = Number(manualJobForm.price) || 0;
    if (numPrice <= 0) {
      setManualJobError('Tarif jasa harus lebih dari Rp 0');
      return;
    }
    if (!manualJobForm.mechanic_name.trim()) {
      setManualJobError('Nama mekanik wajib diisi atau dipilih');
      return;
    }

    try {
      setManualJobLoading(true);
      setManualJobError(null);
      await api.post('/mechanics/manual-job', {
        mechanic_name: manualJobForm.mechanic_name.trim(),
        service_name: manualJobForm.service_name.trim(),
        vehicle_plate: manualJobForm.vehicle_plate.trim().toUpperCase(),
        vehicle_model: manualJobForm.vehicle_model.trim(),
        price: numPrice,
        commission_rate: resolveCommissionRate(manualJobForm.commission_rate),
        date: manualJobForm.date,
        notes: manualJobForm.notes.trim(),
      });
      setShowManualJobModal(false);
      fetchRecap();
      fetchMechanics();
      alert('Pekerjaan jasa mekanik berhasil dicatat & disinkronkan ke Rekap Mekanik!');
    } catch (err) {
      setManualJobError(err.response?.data?.message || 'Gagal menyimpan pekerjaan jasa manual');
    } finally {
      setManualJobLoading(false);
    }
  };

  // Buka Modal Edit Mekanik Pengerjaan (Khusus Admin / Owner)
  const handleOpenEditJobMechanic = (job, currentMechanicName) => {
    if (!isSuperAdmin) return;
    setEditJobError(null);
    setEditingJob(job);
    setEditJobSourceMechanic(currentMechanicName || '');

    const isUnassigned = !currentMechanicName || currentMechanicName === 'Umum / Belum Dipilih';
    if (isUnassigned) {
      setEditJobMechName('');
      setEditJobIsCustom(false);
    } else {
      const matched = mechanics.find(
        (m) => m.name.toLowerCase().trim() === currentMechanicName.toLowerCase().trim()
      );
      if (matched) {
        setEditJobMechName(matched.name);
        setEditJobIsCustom(false);
      } else {
        setEditJobMechName(currentMechanicName);
        setEditJobIsCustom(true);
      }
    }
  };

  const handleSaveEditJobMechanic = async (e) => {
    e.preventDefault();
    if (!isSuperAdmin || !editingJob?.item_id) return;

    try {
      setEditJobLoading(true);
      setEditJobError(null);
      await api.put(`/mechanics/job-mechanic/${editingJob.item_id}`, {
        mechanic_name: editJobMechName.trim(),
      });

      const freshRecap = await fetchRecap();
      if (freshRecap?.mechanics && selectedMechanicJobs) {
        const refreshedGroup = freshRecap.mechanics.find(
          (m) => m.name === selectedMechanicJobs.name
        );
        if (refreshedGroup && refreshedGroup.jobs && refreshedGroup.jobs.length > 0) {
          setSelectedMechanicJobs(refreshedGroup);
        } else {
          setSelectedMechanicJobs(null);
        }
      }

      setEditingJob(null);
    } catch (err) {
      setEditJobError(
        err.response?.data?.message || 'Gagal memperbarui mekanik pengerjaan'
      );
    } finally {
      setEditJobLoading(false);
    }
  };

  const handleDeleteManualJob = async (jobId) => {
    if (!window.confirm('Yakin ingin menghapus entri pekerjaan manual ini? Data transaksi terkait juga akan dihapus.')) return;
    try {
      await api.delete(`/mechanics/manual-job/${jobId}`);
      if (selectedMechanicJobs) {
        setSelectedMechanicJobs(prev => ({
          ...prev,
          jobs: prev.jobs.filter(j => j.id !== jobId)
        }));
      }
      fetchRecap();
    } catch (e) {
      alert('Gagal menghapus entri jasa manual');
    }
  };

  // Cetak Slip Gaji Resmi Mekanik
  const handlePrintSlip = (m) => {
    const printWindow = window.open('', '_blank', 'width=750,height=850');
    if (!printWindow) {
      alert('Popup diblokir oleh browser. Izinkan popup untuk mencetak slip komisi mekanik.');
      return;
    }
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Slip Komisi Jasa Mekanik - ${m.name}</title>
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; padding: 30px; color: #1e293b; font-size: 13px; line-height: 1.5; }
          .header { text-align: center; border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 18px; }
          .header h2 { margin: 0; font-size: 20px; font-weight: 800; letter-spacing: 1px; color: #0f172a; }
          .header p { margin: 4px 0 0; font-size: 12px; color: #64748b; }
          .meta { display: flex; justify-content: space-between; margin-bottom: 18px; font-size: 12px; background: #f8fafc; padding: 12px 14px; border-radius: 6px; border: 1px solid #e2e8f0; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th { background: #f1f5f9; text-align: left; padding: 8px 10px; font-size: 11px; text-transform: uppercase; color: #475569; border-bottom: 2px solid #cbd5e1; }
          td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
          .total-box { margin-top: 15px; padding: 14px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; }
          .total-row { display: flex; justify-content: space-between; margin-bottom: 6px; font-size: 13px; }
          .total-highlight { font-size: 16px; font-weight: 800; color: #15803d; border-top: 2px dashed #cbd5e1; padding-top: 10px; margin-top: 8px; }
          .signatures { display: flex; justify-content: space-between; margin-top: 55px; text-align: center; }
          .sig-box { width: 200px; }
          .sig-line { border-bottom: 1px solid #0f172a; margin-top: 60px; margin-bottom: 5px; }
          @media print {
            body { padding: 15px; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <h2>SINAR RACING OFFICIAL</h2>
          <p>Bengkel Motor & Sparepart • Rekapitulasi Pembagian Hasil Jasa Mekanik</p>
        </div>
        <div class="meta">
          <div>
            <div><strong>Nama Mekanik:</strong> ${m.name}</div>
            <div><strong>No Kontak:</strong> ${m.phone || '-'}</div>
            <div><strong>Bagi Hasil Jasa:</strong> ${m.total_revenue > 0 ? Math.round((m.total_commission / m.total_revenue) * 100) : (m.commission_rate !== undefined ? m.commission_rate : 50)}%</div>
          </div>
          <div style="text-align: right;">
            <div><strong>Periode:</strong> ${recapData?.period_label || `Bulan ${recapData?.period || selectedMonth}`}</div>
            <div><strong>Tanggal Cetak:</strong> ${new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
            <div><strong>Total Pekerjaan:</strong> ${m.jobs?.length || 0} Unit / Jasa</div>
          </div>
        </div>
        <table>
          <thead>
            <tr>
              <th style="width: 30px;">No</th>
              <th>No Nota</th>
              <th>Tanggal</th>
              <th>Motor / Plat</th>
              <th>Pekerjaan Jasa</th>
              <th style="text-align: right;">Tarif Jasa (Rp)</th>
              <th style="text-align: right;">Hak Mekanik (Rp)</th>
            </tr>
          </thead>
          <tbody>
            ${(m.jobs || []).map((j, i) => `
              <tr>
                <td>${i + 1}</td>
                <td style="font-family: monospace; font-weight: 600;">${j.invoice_number}</td>
                <td>${new Date(j.date).toLocaleDateString('id-ID', { day: '2-digit', month: '2-digit' })}</td>
                <td>${j.vehicle_plate !== '-' ? j.vehicle_plate : ''} ${j.vehicle_model !== '-' ? `(${j.vehicle_model})` : ''}</td>
                <td style="font-weight: 600;">${j.service_name}</td>
                <td style="text-align: right; font-family: monospace;">Rp ${Number(j.subtotal || j.price).toLocaleString('id-ID')}</td>
                <td style="text-align: right; font-weight: bold; color: #15803d; font-family: monospace;">
                  Rp ${Number(j.commission).toLocaleString('id-ID')}
                  <span style="font-size: 11px; color: #b45309; font-weight: normal;"> (${j.subtotal > 0 ? Math.round((Number(j.commission) / Number(j.subtotal)) * 100) : 0}%)</span>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="total-box">
          <div class="total-row">
            <span>Total Nilai Jasa Pelanggan:</span>
            <span style="font-family: monospace; font-weight: 600;">Rp ${Number(m.total_revenue).toLocaleString('id-ID')}</span>
          </div>
          <div class="total-row">
            <span>Bagian Laba Bersih Bengkel:</span>
            <span style="font-family: monospace; font-weight: 600;">Rp ${Number(m.total_workshop_share || (m.total_revenue - m.total_commission)).toLocaleString('id-ID')}</span>
          </div>
          <div class="total-row">
            <span>Total Hak Komisi Jasa (Bruto):</span>
            <span style="font-family: monospace; font-weight: 700;">Rp ${Number(m.total_commission).toLocaleString('id-ID')}</span>
          </div>
          ${Number(m.outstanding_cashbon || 0) > 0 ? `
            <div class="total-row" style="color: #b91c1c;">
              <span>Potongan Sisa Cashbon (Utang ke Bos):</span>
              <span style="font-family: monospace; font-weight: 700;">- Rp ${Number(m.outstanding_cashbon).toLocaleString('id-ID')}</span>
            </div>
            <div class="total-row total-highlight">
              <span>TOTAL GAJI BERSIH DITERIMA MEKANIK:</span>
              <span style="font-family: monospace;">Rp ${Math.max(0, Number(m.total_commission) - Number(m.outstanding_cashbon)).toLocaleString('id-ID')}</span>
            </div>
            ${Number(m.outstanding_cashbon) > Number(m.total_commission) ? `
              <div class="total-row" style="color: #b45309; font-size: 12px; margin-top: 4px;">
                <span>Sisa Utang Cashbon Setelah Potong Komisi:</span>
                <span style="font-family: monospace; font-weight: 700;">Rp ${(Number(m.outstanding_cashbon) - Number(m.total_commission)).toLocaleString('id-ID')}</span>
              </div>
            ` : ''}
          ` : `
            <div class="total-row total-highlight">
              <span>TOTAL KOMISI BERSIH DIBAYARKAN KE MEKANIK:</span>
              <span style="font-family: monospace;">Rp ${Number(m.total_commission).toLocaleString('id-ID')}</span>
            </div>
          `}
        </div>
        <div class="signatures">
          <div class="sig-box">
            <span>Penerima (Mekanik)</span>
            <div class="sig-line"></div>
            <strong>(${m.name})</strong>
          </div>
          <div class="sig-box">
            <span>Kasir / Pemilik Bengkel</span>
            <div class="sig-line"></div>
            <strong>(Sinar Racing Official)</strong>
          </div>
        </div>
        <script>
          window.onload = function() {
            window.print();
          };
        </script>
      </body>
      </html>
    `;
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div style={{ padding: '1.25rem', maxWidth: '1200px', margin: '0 auto' }}>
      {/* Header Judul */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '1rem',
        marginBottom: '1.5rem',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #dc2626, #b91c1c)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
          }}>
            <IoBuildOutline size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
              Rekap Jasa & Staf Mekanik
            </h1>
            <p style={{ fontSize: '0.82rem', color: '#94a3b8', margin: 0 }}>
              Kelola nama mekanik bengkel & rekapitulasi komisi jasa otomatis per 2 minggu / bulanan
            </p>
          </div>
        </div>

        {/* Sub-tab Navigation */}
        <div style={{ display: 'flex', gap: '0.4rem', background: '#0f172a', padding: '4px', borderRadius: '10px', border: '1px solid #1e293b' }}>
          <button
            type="button"
            onClick={() => setActiveSubTab('recap')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeSubTab === 'recap' ? '#dc2626' : 'transparent',
              color: activeSubTab === 'recap' ? '#fff' : '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <IoDocumentTextOutline size={16} /> Rekap Jasa & Gaji
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('cashbon')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeSubTab === 'cashbon' ? '#dc2626' : 'transparent',
              color: activeSubTab === 'cashbon' ? '#fff' : '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <IoWalletOutline size={16} /> Cashbon Mekanik
            {Number(cashbonData?.total_outstanding || 0) > 0 && (
              <span style={{
                background: activeSubTab === 'cashbon' ? 'rgba(255,255,255,0.2)' : 'rgba(239, 68, 68, 0.2)',
                color: activeSubTab === 'cashbon' ? '#fff' : '#f87171',
                fontSize: '0.7rem',
                padding: '1px 6px',
                borderRadius: '999px',
                fontWeight: 800,
              }}>
                Rp {Number(cashbonData.total_outstanding).toLocaleString('id-ID')}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('manage')}
            style={{
              padding: '0.55rem 1rem',
              borderRadius: '8px',
              border: 'none',
              fontSize: '0.85rem',
              fontWeight: 700,
              cursor: 'pointer',
              background: activeSubTab === 'manage' ? '#dc2626' : 'transparent',
              color: activeSubTab === 'manage' ? '#fff' : '#94a3b8',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <IoPeopleOutline size={16} /> Data Mekanik ({mechanics.filter(m => m.is_active).length})
          </button>
        </div>
      </div>

      {/* ======================================================== */}
      {/* SUB-TAB 1: REKAP JASA BULANAN */}
      {/* ======================================================== */}
      {activeSubTab === 'recap' && (
        <div>
          {/* Bar Kontrol Filter Tanggal (Per 2 Minggu Sabtu) / Bulanan & Tombol Cetak */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '1.25rem',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              {/* Mode Toggle */}
              <div style={{
                display: 'inline-flex',
                gap: '4px',
                background: '#0f172a',
                padding: '4px',
                borderRadius: '8px',
                border: '1px solid #334155',
              }}>
                <button
                  type="button"
                  onClick={() => handleFilterModeChange('range')}
                  style={{
                    padding: '0.38rem 0.75rem',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: filterMode === 'range' ? '#0284c7' : 'transparent',
                    color: filterMode === 'range' ? '#fff' : '#94a3b8',
                  }}
                >
                  Per 2 Minggu (Sabtu)
                </button>
                <button
                  type="button"
                  onClick={() => handleFilterModeChange('monthly')}
                  style={{
                    padding: '0.38rem 0.75rem',
                    borderRadius: '6px',
                    border: 'none',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                    background: filterMode === 'monthly' ? '#0284c7' : 'transparent',
                    color: filterMode === 'monthly' ? '#fff' : '#94a3b8',
                  }}
                >
                  Bulanan (Data Lama)
                </button>
              </div>

              {filterMode === 'range' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                  <IoCalendarOutline size={18} style={{ color: '#facc15' }} />
                  <button
                    type="button"
                    onClick={() => handleShiftBiweekly(-14)}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      color: '#cbd5e1',
                      borderRadius: '7px',
                      padding: '0.42rem 0.55rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                    title="Mundur 2 Minggu (14 Hari)"
                  >
                    <IoChevronBackOutline size={15} />
                  </button>
                  <input
                    type="date"
                    value={dateRange.startDate}
                    onChange={(e) => handleDateChange('startDate', e.target.value)}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      padding: '0.4rem 0.65rem',
                      color: '#f8fafc',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  />
                  <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 700 }}>s/d</span>
                  <input
                    type="date"
                    value={dateRange.endDate}
                    onChange={(e) => handleDateChange('endDate', e.target.value)}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      padding: '0.4rem 0.65rem',
                      color: '#f8fafc',
                      fontSize: '0.82rem',
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleShiftBiweekly(14)}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      color: '#cbd5e1',
                      borderRadius: '7px',
                      padding: '0.42rem 0.55rem',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                    }}
                    title="Maju 2 Minggu (14 Hari)"
                  >
                    <IoChevronForwardOutline size={15} />
                  </button>
                  {(() => {
                    const active = getActiveBiweeklyRange();
                    const isDefault =
                      dateRange.startDate === active.startDate &&
                      dateRange.endDate === active.endDate;
                    if (isDefault) return null;
                    return (
                      <button
                        type="button"
                        onClick={handleResetActiveBiweekly}
                        style={{
                          background: 'rgba(250, 204, 21, 0.14)',
                          border: '1px solid rgba(250, 204, 21, 0.38)',
                          color: '#facc15',
                          borderRadius: '7px',
                          padding: '0.4rem 0.65rem',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        Periode Gajian Ini
                      </button>
                    );
                  })()}
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <IoCalendarOutline size={20} style={{ color: '#facc15' }} />
                  <label style={{ fontSize: '0.85rem', fontWeight: 700, color: '#e2e8f0' }}>Bulan:</label>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={handleMonthChange}
                    style={{
                      background: '#0f172a',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      padding: '0.45rem 0.75rem',
                      color: '#f8fafc',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                      outline: 'none',
                    }}
                  />
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => handleOpenManualJobModal()}
                style={{
                  background: 'linear-gradient(135deg, #9333ea, #7e22ce)',
                  color: '#fff',
                  border: 'none',
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  boxShadow: '0 2px 10px rgba(147, 51, 234, 0.35)',
                }}
              >
                <IoAddCircleOutline size={18} /> + Input Jasa Manual Mekanik
              </button>

              <button
                type="button"
                onClick={handlePrintRecap}
                style={{
                  background: '#1e293b',
                  color: '#f8fafc',
                  border: '1px solid #334155',
                  padding: '0.55rem 1rem',
                  borderRadius: '8px',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                }}
              >
                <IoPrintOutline size={18} /> Cetak Rekap Laporan
              </button>
            </div>
          </div>

          {/* Kartu Ringkasan Omset Jasa */}
          {recapData && (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              marginBottom: '1.5rem',
            }}>
              <div style={{
                background: 'linear-gradient(135deg, rgba(234, 179, 8, 0.12), rgba(15, 23, 42, 0.9))',
                border: '1px solid rgba(234, 179, 8, 0.35)',
                borderRadius: '12px',
                padding: '1.15rem',
              }}>
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600 }}>Total Omset Jasa Bengkel</span>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#facc15', margin: '0.35rem 0 0 0', fontFamily: 'var(--font-mono)' }}>
                  Rp {Number(recapData.total_workshop_service_omset || 0).toLocaleString('id-ID')}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#cbd5e1' }}>Total bruto dibayar pelanggan ({recapData.total_workshop_service_count || 0} pekerjaan)</span>
              </div>

              <div style={{
                background: 'linear-gradient(135deg, rgba(56, 189, 248, 0.12), rgba(15, 23, 42, 0.9))',
                border: '1px solid rgba(56, 189, 248, 0.35)',
                borderRadius: '12px',
                padding: '1.15rem',
              }}>
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600 }}>Total Hak Komisi Mekanik</span>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#38bdf8', margin: '0.35rem 0 0 0', fontFamily: 'var(--font-mono)' }}>
                  Rp {Number(recapData.total_mechanic_commission || recapData.mechanics?.reduce((acc, m) => acc + (m.total_commission || 0), 0) || 0).toLocaleString('id-ID')}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#38bdf8' }}>Hak bagi hasil yang dibayarkan ke staf mekanik</span>
              </div>

              <div style={{
                background: 'linear-gradient(135deg, rgba(34, 197, 94, 0.12), rgba(15, 23, 42, 0.9))',
                border: '1px solid rgba(34, 197, 94, 0.35)',
                borderRadius: '12px',
                padding: '1.15rem',
              }}>
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600 }}>Laba Bersih Bengkel dari Jasa</span>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#4ade80', margin: '0.35rem 0 0 0', fontFamily: 'var(--font-mono)' }}>
                  Rp {Number(recapData.total_workshop_service_profit !== undefined ? recapData.total_workshop_service_profit : ((recapData.total_workshop_service_omset || 0) - (recapData.total_mechanic_commission || 0))).toLocaleString('id-ID')}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#4ade80' }}>Keuntungan murni masuk ke kas bengkel</span>
              </div>

              <div
                onClick={() => setActiveSubTab('cashbon')}
                style={{
                  background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.12), rgba(15, 23, 42, 0.9))',
                  border: '1px solid rgba(239, 68, 68, 0.35)',
                  borderRadius: '12px',
                  padding: '1.15rem',
                  cursor: 'pointer',
                }}
                title="Klik untuk buka buku cashbon mekanik"
              >
                <span style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600 }}>Total Sisa Cashbon Mekanik</span>
                <div style={{ fontSize: '1.5rem', fontWeight: 900, color: '#f87171', margin: '0.35rem 0 0 0', fontFamily: 'var(--font-mono)' }}>
                  Rp {Number(recapData.total_outstanding_cashbon || cashbonData?.total_outstanding || 0).toLocaleString('id-ID')}
                </div>
                <span style={{ fontSize: '0.72rem', color: '#fca5a5' }}>Utang pinjaman aktif ke bos (klik untuk kelola)</span>
              </div>
            </div>
          )}

          {/* Tabel Rekapitulasi per Mekanik */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                  Rincian Perolehan Jasa per Mekanik
                </h3>
                {recapData?.period_label && (
                  <span style={{ fontSize: '0.78rem', color: '#38bdf8', fontWeight: 700 }}>
                    Menampilkan: {recapData.period_label}
                  </span>
                )}
              </div>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                Otomatis dihitung dari nota transaksi kasir & input manual
              </span>
            </div>

            {loadingRecap ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                Menghitung rekapitulasi jasa mekanik...
              </div>
            ) : (!recapData?.mechanics || recapData.mechanics.length === 0) ? (
              <div style={{ padding: '2.5rem', textAlign: 'center', color: '#64748b' }}>
                Belum ada transaksi jasa servis pada {recapData?.period_label || selectedMonth}.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ background: '#0b1120', borderBottom: '1px solid var(--border-color)', color: '#94a3b8', fontSize: '0.73rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                      <th style={{ padding: '0.85rem 0.9rem' }}>Mekanik</th>
                      <th style={{ padding: '0.85rem 0.65rem', textAlign: 'center' }}>Bagi Hasil</th>
                      <th style={{ padding: '0.85rem 0.65rem', textAlign: 'center' }}>Jml</th>
                      <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Total Jasa</th>
                      <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Hak Komisi</th>
                      <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Sisa Cashbon</th>
                      <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Gaji Bersih</th>
                      <th style={{ padding: '0.85rem 0.75rem', textAlign: 'right' }}>Laba Bengkel</th>
                      <th style={{ padding: '0.85rem 0.9rem', textAlign: 'center' }}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recapData.mechanics.map((m, idx) => {
                      const isUnassignedRow = m.name === 'Umum / Belum Dipilih';
                      const outstandingCb = Number(m.outstanding_cashbon || 0);
                      const netPay = m.net_salary !== undefined
                        ? Number(m.net_salary)
                        : Math.max(0, Number(m.total_commission || 0) - outstandingCb);
                      return (
                      <tr
                        key={idx}
                        style={{
                          borderBottom: '1px solid #1e293b',
                          background: isUnassignedRow ? 'rgba(245, 158, 11, 0.06)' : 'transparent',
                        }}
                      >
                        <td style={{ padding: '0.85rem 0.9rem', fontWeight: 700, color: isUnassignedRow ? '#fbbf24' : '#f8fafc' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                            <span>{m.name}</span>
                            {isUnassignedRow && (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                background: 'rgba(245, 158, 11, 0.16)',
                                border: '1px solid rgba(245, 158, 11, 0.4)',
                                color: '#fbbf24',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}>
                                <IoWarningOutline size={12} /> Belum Dipilih
                              </span>
                            )}
                          </div>
                          {m.phone && m.phone !== '-' && (
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8', fontWeight: 400, marginTop: '2px' }}>
                              {m.phone}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.85rem 0.65rem', textAlign: 'center' }}>
                          <span style={{
                            background: 'rgba(250, 204, 21, 0.15)',
                            color: '#facc15',
                            padding: '0.2rem 0.5rem',
                            borderRadius: '4px',
                            fontWeight: 700,
                            fontSize: '0.75rem',
                          }}>
                            {m.total_revenue > 0 ? Math.round((m.total_commission / m.total_revenue) * 100) : resolveCommissionRate(m.commission_rate)}%
                          </span>
                        </td>
                        <td style={{ padding: '0.85rem 0.65rem', textAlign: 'center', fontWeight: 700, color: '#facc15' }}>
                          {m.total_services}
                        </td>
                        <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#f8fafc', fontFamily: 'var(--font-mono)' }}>
                          Rp {Number(m.total_revenue).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#cbd5e1', fontFamily: 'var(--font-mono)' }}>
                          Rp {Number(m.total_commission).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontWeight: 700, color: outstandingCb > 0 ? '#f87171' : '#64748b', fontFamily: 'var(--font-mono)' }}>
                          Rp {outstandingCb.toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontWeight: 800, color: '#4ade80', fontFamily: 'var(--font-mono)' }}>
                          Rp {netPay.toLocaleString('id-ID')}
                          {outstandingCb > Number(m.total_commission || 0) && (
                            <div style={{ fontSize: '0.67rem', color: '#f87171', fontWeight: 600 }}>
                              Kurang Rp {(outstandingCb - Number(m.total_commission || 0)).toLocaleString('id-ID')}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '0.85rem 0.75rem', textAlign: 'right', fontWeight: 700, color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                          Rp {Number(m.total_workshop_share || (m.total_revenue - m.total_commission)).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.85rem 0.9rem', textAlign: 'center' }}>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.35rem', flexWrap: 'nowrap' }}>
                            {m.jobs && m.jobs.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => setSelectedMechanicJobs(m)}
                                style={{
                                  background: isUnassignedRow && isSuperAdmin ? 'rgba(245, 158, 11, 0.18)' : '#1e293b',
                                  border: isUnassignedRow && isSuperAdmin ? '1px solid rgba(245, 158, 11, 0.45)' : '1px solid #334155',
                                  color: isUnassignedRow && isSuperAdmin ? '#fbbf24' : '#f8fafc',
                                  padding: '0.35rem 0.6rem',
                                  borderRadius: '6px',
                                  fontSize: '0.73rem',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <IoEyeOutline size={14} /> {isUnassignedRow && isSuperAdmin ? `Atur (${m.jobs.length})` : `Detail (${m.jobs.length})`}
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenManualJobModal(m.name)}
                                style={{
                                  background: '#1e293b',
                                  border: '1px solid #334155',
                                  color: '#9333ea',
                                  padding: '0.35rem 0.6rem',
                                  borderRadius: '6px',
                                  fontSize: '0.73rem',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                + Input Jasa
                              </button>
                            )}
                            {isSuperAdmin && !isUnassignedRow && (
                              <button
                                type="button"
                                onClick={() => handleOpenCashbonModal(m.name, outstandingCb > 0 ? 'BAYAR' : 'PINJAM', outstandingCb > 0 ? Math.min(outstandingCb, Number(m.total_commission || 0)) || outstandingCb : 0, outstandingCb > 0 ? `Potong gaji (${recapData?.period_label || ''})` : '')}
                                style={{
                                  background: outstandingCb > 0 ? 'rgba(239, 68, 68, 0.14)' : 'rgba(250, 204, 21, 0.12)',
                                  border: outstandingCb > 0 ? '1px solid rgba(239, 68, 68, 0.35)' : '1px solid rgba(250, 204, 21, 0.3)',
                                  color: outstandingCb > 0 ? '#f87171' : '#facc15',
                                  padding: '0.35rem 0.55rem',
                                  borderRadius: '6px',
                                  fontSize: '0.73rem',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                }}
                                title={outstandingCb > 0 ? 'Bayar / potong cashbon mekanik' : 'Catat cashbon baru untuk mekanik ini'}
                              >
                                <IoWalletOutline size={14} /> Cashbon
                              </button>
                            )}
                            {m.jobs && m.jobs.length > 0 && !isUnassignedRow && (
                              <button
                                type="button"
                                onClick={() => handlePrintSlip(m)}
                                style={{
                                  background: 'rgba(56, 189, 248, 0.15)',
                                  border: '1px solid rgba(56, 189, 248, 0.35)',
                                  color: '#38bdf8',
                                  padding: '0.35rem 0.6rem',
                                  borderRadius: '6px',
                                  fontSize: '0.73rem',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '0.28rem',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap',
                                }}
                                title="Cetak Slip Gaji & Rekap Komisi Mekanik"
                              >
                                <IoPrintOutline size={14} /> Slip Gaji
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 2: CASHBON MEKANIK (UTANG KE BOS) */}
      {/* ======================================================== */}
      {activeSubTab === 'cashbon' && (
        <div>
          {/* Header Action Cashbon */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '1.25rem',
          }}>
            <div>
              <div style={{ fontSize: '0.78rem', color: '#94a3b8', fontWeight: 600 }}>
                Total Sisa Utang Cashbon Seluruh Mekanik
              </div>
              <div style={{ fontSize: '1.6rem', fontWeight: 900, color: Number(cashbonData?.total_outstanding || 0) > 0 ? '#f87171' : '#4ade80', fontFamily: 'var(--font-mono)' }}>
                Rp {Number(cashbonData?.total_outstanding || 0).toLocaleString('id-ID')}
              </div>
            </div>

            {isSuperAdmin ? (
              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => handleOpenCashbonModal('', 'PINJAM', 0, '')}
                  style={{
                    background: 'linear-gradient(135deg, #dc2626, #b91c1c)',
                    color: '#fff',
                    border: 'none',
                    padding: '0.6rem 1.1rem',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
                  }}
                >
                  <IoAddCircleOutline size={18} /> + Catat Pinjam Cashbon
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenCashbonModal('', 'BAYAR', 0, 'Cicil / potong gaji cashbon')}
                  style={{
                    background: 'rgba(34, 197, 94, 0.16)',
                    border: '1px solid rgba(34, 197, 94, 0.4)',
                    color: '#4ade80',
                    padding: '0.6rem 1.1rem',
                    borderRadius: '8px',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.45rem',
                    cursor: 'pointer',
                  }}
                >
                  <IoCheckmarkDoneCircleOutline size={18} /> + Catat Bayar / Potong Gaji
                </button>
              </div>
            ) : (
              <span style={{ fontSize: '0.78rem', color: '#94a3b8' }}>
                Pencatatan & pelunasan cashbon khusus akun Owner / Admin
              </span>
            )}
          </div>

          {/* Ringkasan Saldo Cashbon per Mekanik */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            overflow: 'hidden',
            marginBottom: '1.5rem',
          }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                Saldo Cashbon per Mekanik
              </h3>
              <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                Otomatis memotong gaji bersih di Slip Gaji
              </span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ background: '#0b1120', borderBottom: '1px solid var(--border-color)', color: '#94a3b8', fontSize: '0.74rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '0.8rem 1rem' }}>Mekanik</th>
                    <th style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>Total Pinjam (Rp)</th>
                    <th style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>Total Dibayar / Potong (Rp)</th>
                    <th style={{ padding: '0.8rem 1rem', textAlign: 'right' }}>Sisa Utang Cashbon (Rp)</th>
                    <th style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>Status</th>
                    <th style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(cashbonData?.summary || []).map((s, idx) => {
                    const hasDebt = Number(s.outstanding_cashbon || 0) > 0;
                    const recapMech = recapData?.mechanics?.find(
                      (rm) => rm.name.toLowerCase().trim() === s.mechanic_name.toLowerCase().trim()
                    );
                    const currentComm = Number(recapMech?.total_commission || 0);
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid #1e293b' }}>
                        <td style={{ padding: '0.8rem 1rem', fontWeight: 700, color: '#f8fafc' }}>
                          {s.mechanic_name}
                        </td>
                        <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                          Rp {Number(s.total_borrowed || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#38bdf8' }}>
                          Rp {Number(s.total_paid || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.8rem 1rem', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 800, color: hasDebt ? '#f87171' : '#4ade80' }}>
                          Rp {Number(s.outstanding_cashbon || 0).toLocaleString('id-ID')}
                        </td>
                        <td style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>
                          <span style={{
                            padding: '0.2rem 0.6rem',
                            borderRadius: '999px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            background: hasDebt ? 'rgba(239, 68, 68, 0.16)' : 'rgba(74, 222, 128, 0.15)',
                            color: hasDebt ? '#f87171' : '#4ade80',
                          }}>
                            {hasDebt ? 'Punya Utang' : 'Lunas / Bersih'}
                          </span>
                        </td>
                        <td style={{ padding: '0.8rem 1rem', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                            {isSuperAdmin && (
                              <button
                                type="button"
                                onClick={() => handleOpenCashbonModal(s.mechanic_name, 'PINJAM', 0, '')}
                                style={{
                                  background: 'rgba(250, 204, 21, 0.12)',
                                  border: '1px solid rgba(250, 204, 21, 0.35)',
                                  color: '#facc15',
                                  padding: '0.3rem 0.55rem',
                                  borderRadius: '6px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                + Pinjam
                              </button>
                            )}
                            {isSuperAdmin && hasDebt && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleOpenCashbonModal(
                                    s.mechanic_name,
                                    'BAYAR',
                                    currentComm > 0 ? Math.min(s.outstanding_cashbon, currentComm) : s.outstanding_cashbon,
                                    currentComm > 0
                                      ? `Potong gaji (${recapData?.period_label || 'gajian'})`
                                      : 'Pelunasan cashbon tunai'
                                  )
                                }
                                style={{
                                  background: 'rgba(34, 197, 94, 0.15)',
                                  border: '1px solid rgba(34, 197, 94, 0.35)',
                                  color: '#4ade80',
                                  padding: '0.3rem 0.55rem',
                                  borderRadius: '6px',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Bayar / Potong
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setCashbonFilterMechanic(s.mechanic_name)}
                              style={{
                                background: '#1e293b',
                                border: '1px solid #334155',
                                color: '#cbd5e1',
                                padding: '0.3rem 0.55rem',
                                borderRadius: '6px',
                                fontSize: '0.72rem',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              Riwayat
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Riwayat Transaksi Cashbon */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            overflow: 'hidden',
          }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: '#f8fafc' }}>
                Riwayat Pinjam & Pembayaran Cashbon
              </h3>
              <select
                value={cashbonFilterMechanic}
                onChange={(e) => setCashbonFilterMechanic(e.target.value)}
                style={{
                  background: '#0f172a',
                  border: '1px solid #334155',
                  borderRadius: '8px',
                  padding: '0.4rem 0.75rem',
                  color: '#f8fafc',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                }}
              >
                <option value="ALL">Semua Mekanik</option>
                {mechanics.map((m) => (
                  <option key={m.id} value={m.name}>{m.name}</option>
                ))}
              </select>
            </div>

            {loadingCashbons ? (
              <div style={{ padding: '2rem', textAlign: 'center', color: '#94a3b8' }}>
                Memuat riwayat cashbon...
              </div>
            ) : (() => {
              const filteredRecords = (cashbonData?.records || []).filter((r) =>
                cashbonFilterMechanic === 'ALL'
                  ? true
                  : String(r.mechanic_name || '').toLowerCase() === cashbonFilterMechanic.toLowerCase()
              );
              if (filteredRecords.length === 0) {
                return (
                  <div style={{ padding: '2.25rem', textAlign: 'center', color: '#64748b' }}>
                    Belum ada catatan cashbon {cashbonFilterMechanic !== 'ALL' ? `untuk ${cashbonFilterMechanic}` : ''}.
                  </div>
                );
              }
              return (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.83rem' }}>
                    <thead>
                      <tr style={{ background: '#0b1120', borderBottom: '1px solid var(--border-color)', color: '#94a3b8', fontSize: '0.73rem', textTransform: 'uppercase' }}>
                        <th style={{ padding: '0.75rem 1rem' }}>Tanggal</th>
                        <th style={{ padding: '0.75rem 1rem' }}>Mekanik</th>
                        <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Jenis</th>
                        <th style={{ padding: '0.75rem 1rem', textAlign: 'right' }}>Nominal (Rp)</th>
                        <th style={{ padding: '0.75rem 1rem' }}>Keterangan</th>
                        <th style={{ padding: '0.75rem 1rem' }}>Dicatat Oleh</th>
                        {isSuperAdmin && <th style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {filteredRecords.map((rec) => {
                        const isPay = rec.type === 'BAYAR';
                        return (
                          <tr key={rec.id} style={{ borderBottom: '1px solid #1e293b' }}>
                            <td style={{ padding: '0.75rem 1rem', fontFamily: 'var(--font-mono)', color: '#cbd5e1' }}>
                              {rec.date}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', fontWeight: 700, color: '#f8fafc' }}>
                              {rec.mechanic_name}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                              <span style={{
                                padding: '0.2rem 0.55rem',
                                borderRadius: '4px',
                                fontSize: '0.7rem',
                                fontWeight: 800,
                                background: isPay ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.16)',
                                color: isPay ? '#4ade80' : '#f87171',
                              }}>
                                {isPay ? 'BAYAR / POTONG' : 'PINJAM'}
                              </span>
                            </td>
                            <td style={{ padding: '0.75rem 1rem', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 800, color: isPay ? '#4ade80' : '#f87171' }}>
                              {isPay ? '-' : '+'} Rp {Number(rec.amount || 0).toLocaleString('id-ID')}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', color: '#cbd5e1' }}>
                              {rec.notes || '-'}
                            </td>
                            <td style={{ padding: '0.75rem 1rem', color: '#94a3b8', fontSize: '0.78rem' }}>
                              {rec.created_by || 'Owner'}
                            </td>
                            {isSuperAdmin && (
                              <td style={{ padding: '0.75rem 1rem', textAlign: 'center' }}>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteCashbon(rec)}
                                  style={{
                                    background: 'rgba(239, 68, 68, 0.12)',
                                    border: '1px solid rgba(239, 68, 68, 0.3)',
                                    color: '#f87171',
                                    borderRadius: '6px',
                                    padding: '4px 7px',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                  }}
                                  title="Hapus catatan cashbon ini"
                                >
                                  <IoTrashOutline size={13} />
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* SUB-TAB 2: KELOLA DATA MEKANIK */}
      {/* ======================================================== */}
      {activeSubTab === 'manage' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1rem' }}>
            <button
              type="button"
              onClick={() => handleOpenModal()}
              style={{
                background: 'linear-gradient(135deg, #dc2626, #b91c1c)',
                color: '#fff',
                border: 'none',
                padding: '0.65rem 1.15rem',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.85rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem',
                cursor: 'pointer',
                boxShadow: '0 4px 12px rgba(220, 38, 38, 0.35)',
              }}
            >
              <IoPersonAddOutline size={18} /> + Tambah Mekanik Baru
            </button>
          </div>

          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            overflow: 'hidden',
          }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ background: '#0b1120', borderBottom: '1px solid var(--border-color)', color: '#94a3b8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Nama Mekanik</th>
                  <th style={{ padding: '0.85rem 1rem' }}>No WhatsApp / Telepon</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Bagi Hasil Jasa</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {mechanics.map((m) => (
                  <tr key={m.id} style={{ borderBottom: '1px solid #1e293b', opacity: m.is_active ? 1 : 0.6 }}>
                    <td style={{ padding: '0.85rem 1rem', fontWeight: 700, color: '#f8fafc' }}>
                      {m.name}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: '#94a3b8' }}>
                      {m.phone || '-'}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                      <span style={{
                        background: 'rgba(250, 204, 21, 0.15)',
                        color: '#facc15',
                        padding: '0.2rem 0.5rem',
                        borderRadius: '4px',
                        fontWeight: 700,
                        fontSize: '0.75rem',
                      }}>
                        {m.commission_rate !== undefined ? m.commission_rate : 50}%
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(m)}
                        style={{
                          cursor: 'pointer',
                          border: 'none',
                          padding: '0.25rem 0.65rem',
                          borderRadius: '999px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          background: m.is_active ? 'rgba(74, 222, 128, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                          color: m.is_active ? '#4ade80' : '#f87171',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                        }}
                        title={m.is_active ? 'Klik untuk menonaktifkan status kerja' : 'Klik untuk mengaktifkan kembali'}
                      >
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: m.is_active ? '#4ade80' : '#f87171' }} />
                        {m.is_active ? 'Aktif' : 'Nonaktif'}
                      </button>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem' }}>
                        <button
                          type="button"
                          onClick={() => handleOpenModal(m)}
                          style={{
                            background: '#1e293b',
                            border: '1px solid #334155',
                            color: '#38bdf8',
                            borderRadius: '6px',
                            width: '28px',
                            height: '28px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          title="Edit Data Mekanik"
                        >
                          <IoPencilOutline size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMechanic(m)}
                          style={{
                            background: 'rgba(239, 68, 68, 0.12)',
                            border: '1px solid rgba(239, 68, 68, 0.3)',
                            color: '#f87171',
                            borderRadius: '6px',
                            width: '28px',
                            height: '28px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                          title="Hapus Mekanik Permanen"
                        >
                          <IoTrashOutline size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL TAMBAH / EDIT MEKANIK */}
      {showModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(5, 8, 15, 0.85)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}>
          <div style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '14px',
            width: '100%',
            maxWidth: '420px',
            padding: '1.5rem',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                {editingMechanic ? 'Edit Data Mekanik' : 'Tambah Mekanik Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <IoCloseOutline size={22} />
              </button>
            </div>

            {formError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid #ef4444',
                color: '#f87171',
                padding: '0.65rem',
                borderRadius: '6px',
                fontSize: '0.8rem',
                marginBottom: '1rem',
              }}>
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit}>
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Nama Mekanik</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: Agus Pratama"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">No WhatsApp / Telepon (Opsional)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: 08123456789"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                />
              </div>

              <div className="form-group" style={{ marginBottom: '1.5rem' }}>
                <label className="form-label">Persentase Bagi Hasil Jasa (%)</label>
                <input
                  type="number"
                  className="form-input"
                  min="0"
                  max="100"
                  value={formData.commission_rate}
                  onChange={(e) => setFormData({ ...formData, commission_rate: Number(e.target.value) })}
                  required
                />
                <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                  Persentase acuan awal. Pada saat transaksi di kasir POS atau input jasa, komisi dapat langsung diisi nominal Rupiah (Rp) secara bebas tanpa terikat persen.
                </span>
              </div>

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="submit"
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    background: '#dc2626',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: 'pointer',
                  }}
                >
                  Simpan Mekanik
                </button>
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  style={{
                    padding: '0.75rem 1rem',
                    background: '#1e293b',
                    color: '#94a3b8',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL RINCIAN PEKERJAAN MEKANIK */}
      {selectedMechanicJobs && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(5, 8, 15, 0.85)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}>
          <div style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '720px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
          }}>
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                  Rincian Servis: {selectedMechanicJobs.name}
                </h3>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                  {recapData?.period_label || `Periode ${recapData?.period}`} • Total {selectedMechanicJobs.jobs?.length || 0} Pekerjaan
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMechanicJobs(null)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <IoCloseOutline size={22} />
              </button>
            </div>

            <div style={{ padding: '1rem 1.25rem', overflowY: 'auto', flex: 1 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #1e293b', color: '#94a3b8', textAlign: 'left' }}>
                    <th style={{ padding: '0.5rem' }}>No Nota</th>
                    <th style={{ padding: '0.5rem' }}>Motor / Plat</th>
                    <th style={{ padding: '0.5rem' }}>Jasa Servis</th>
                    <th style={{ padding: '0.5rem', textAlign: 'right' }}>Tarif</th>
                    <th style={{ padding: '0.5rem', textAlign: 'right' }}>Hak Mekanik</th>
                    <th style={{ padding: '0.5rem', textAlign: 'center' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedMechanicJobs.jobs?.map((j, idx) => (
                    <tr key={idx} style={{ borderBottom: '1px solid rgba(255, 255, 255, 0.05)' }}>
                      <td style={{ padding: '0.5rem', color: '#facc15', fontFamily: 'var(--font-mono)' }}>
                        {j.invoice_number}
                      </td>
                      <td style={{ padding: '0.5rem', color: '#cbd5e1' }}>
                        {j.vehicle_plate !== '-' ? j.vehicle_plate : ''} {j.vehicle_model !== '-' ? `(${j.vehicle_model})` : ''}
                      </td>
                      <td style={{ padding: '0.5rem', fontWeight: 600, color: '#f8fafc' }}>
                        {j.service_name}
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#f8fafc' }}>
                        Rp {Number(j.subtotal).toLocaleString('id-ID')}
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'right', fontFamily: 'var(--font-mono)', color: '#4ade80', fontWeight: 700 }}>
                        Rp {Number(j.commission).toLocaleString('id-ID')}{' '}
                        <span style={{ fontSize: '0.72rem', color: '#facc15', fontWeight: 600 }}>
                          ({j.subtotal > 0 ? Math.round((Number(j.commission) / Number(j.subtotal)) * 100) : 0}%)
                        </span>
                      </td>
                      <td style={{ padding: '0.5rem', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                          {isSuperAdmin && j.item_id && (
                            <button
                              type="button"
                              onClick={() => handleOpenEditJobMechanic(j, selectedMechanicJobs.name)}
                              style={{
                                background: 'rgba(56, 189, 248, 0.12)',
                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                color: '#38bdf8',
                                borderRadius: '4px',
                                padding: '3px 7px',
                                fontSize: '0.7rem',
                                fontWeight: 600,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                cursor: 'pointer'
                              }}
                              title="Ubah / pilih mekanik pengerjaan (Khusus Admin / Owner)"
                            >
                              <IoPencilOutline size={12} /> Edit
                            </button>
                          )}
                          {j.invoice_number?.startsWith('MAN-') && (
                            <button
                              type="button"
                              onClick={() => handleDeleteManualJob(j.id)}
                              style={{
                                background: 'transparent',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                                color: '#f87171',
                                borderRadius: '4px',
                                padding: '3px 5px',
                                fontSize: '0.7rem',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                              }}
                              title="Hapus entri jasa manual ini"
                            >
                              <IoTrashOutline size={12} />
                            </button>
                          )}
                          {!isSuperAdmin && !j.invoice_number?.startsWith('MAN-') && (
                            <span style={{ fontSize: '0.68rem', color: '#64748b' }}>-</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ padding: '1rem 1.25rem', borderTop: '1px solid #1e293b', background: '#0b1120', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>Total Hak Komisi:</span>
                <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#4ade80', fontFamily: 'var(--font-mono)' }}>
                  Rp {Number(selectedMechanicJobs.total_commission).toLocaleString('id-ID')}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                {!isSuperAdmin && (
                  <span style={{ fontSize: '0.7rem', color: '#94a3b8', marginRight: '0.35rem' }}>
                    Perubahan mekanik hanya dapat dilakukan oleh Admin / Owner
                  </span>
                )}
                {selectedMechanicJobs.name !== 'Umum / Belum Dipilih' && (
                  <button
                    type="button"
                    onClick={() => handlePrintSlip(selectedMechanicJobs)}
                    style={{
                      background: '#0284c7',
                      color: '#fff',
                      border: 'none',
                      padding: '0.5rem 1rem',
                      borderRadius: '6px',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem'
                    }}
                  >
                    <IoPrintOutline size={15} /> Cetak Slip
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSelectedMechanicJobs(null)}
                  style={{
                    background: '#1e293b',
                    color: '#f8fafc',
                    border: '1px solid #334155',
                    padding: '0.5rem 1rem',
                    borderRadius: '6px',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT MEKANIK PENGERJAAN (KHUSUS ADMIN / OWNER) */}
      {editingJob && isSuperAdmin && (() => {
        const cleanSelected = editJobMechName.trim();
        const targetMechObj = cleanSelected
          ? mechanics.find((m) => m.name.toLowerCase().trim() === cleanSelected.toLowerCase())
          : null;
        const previewRate = !cleanSelected
          ? 0
          : targetMechObj
            ? resolveCommissionRate(targetMechObj.commission_rate)
            : 50;
        const jobPrice = Number(editingJob.subtotal || editingJob.price || 0);
        const previewComm = Math.round((jobPrice * previewRate) / 100);
        const previewWorkshop = jobPrice - previewComm;

        return (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(5, 8, 15, 0.88)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}>
            <div style={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '460px',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.6)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '8px',
                    background: 'rgba(56, 189, 248, 0.15)',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                    color: '#38bdf8',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <IoPersonOutline size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                      Ubah Mekanik Pengerjaan
                    </h3>
                    <span style={{ fontSize: '0.72rem', color: '#38bdf8', fontWeight: 600 }}>
                      Akses Khusus Admin / Owner
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                >
                  <IoCloseOutline size={22} />
                </button>
              </div>

              {/* Ringkasan Item Nota (Read-only agar hitungan tarif tidak berubah) */}
              <div style={{
                background: '#0b1120',
                border: '1px solid #1e293b',
                borderRadius: '10px',
                padding: '0.75rem 0.9rem',
                marginBottom: '1rem',
                fontSize: '0.78rem',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#94a3b8' }}>No Nota:</span>
                  <span style={{ color: '#facc15', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>{editingJob.invoice_number}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#94a3b8' }}>Pekerjaan Jasa:</span>
                  <span style={{ color: '#f8fafc', fontWeight: 700, textAlign: 'right' }}>{editingJob.service_name}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                  <span style={{ color: '#94a3b8' }}>Tarif Jasa:</span>
                  <span style={{ color: '#f8fafc', fontFamily: 'var(--font-mono)', fontWeight: 700 }}>
                    Rp {jobPrice.toLocaleString('id-ID')}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#94a3b8' }}>Mekanik Sebelumnya:</span>
                  <span style={{ color: '#cbd5e1', fontWeight: 600 }}>{editJobSourceMechanic || '-'}</span>
                </div>
              </div>

              {editJobError && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid #ef4444',
                  color: '#f87171',
                  padding: '0.65rem',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  marginBottom: '1rem',
                }}>
                  {editJobError}
                </div>
              )}

              <form onSubmit={handleSaveEditJobMechanic}>
                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                    <label className="form-label" style={{ margin: 0 }}>Pilih Mekanik Baru</label>
                    <button
                      type="button"
                      onClick={() => setEditJobIsCustom((prev) => !prev)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#38bdf8',
                        fontSize: '0.72rem',
                        cursor: 'pointer',
                        fontWeight: 600,
                        textDecoration: 'underline',
                      }}
                    >
                      {editJobIsCustom ? '← Pilih dari Daftar' : '+ Ketik Nama Manual'}
                    </button>
                  </div>

                  {editJobIsCustom ? (
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Ketik nama mekanik..."
                      value={editJobMechName}
                      onChange={(e) => setEditJobMechName(e.target.value)}
                    />
                  ) : (
                    <select
                      className="form-input"
                      value={editJobMechName}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setEditJobIsCustom(true);
                          setEditJobMechName('');
                        } else {
                          setEditJobMechName(val);
                        }
                      }}
                    >
                      <option value="">-- Umum / Belum Dipilih (Tanpa Mekanik) --</option>
                      {mechanics.map((m) => (
                        <option key={m.id} value={m.name}>
                          {m.name} (Bagi Hasil {resolveCommissionRate(m.commission_rate)}%{!m.is_active ? ' - Nonaktif' : ''})
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Ketik Nama Manual...</option>
                    </select>
                  )}
                </div>

                {/* Preview Hitungan Baru */}
                <div style={{
                  marginBottom: '1rem',
                  padding: '0.75rem',
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#94a3b8' }}>Hak Komisi Mekanik ({previewRate}%):</span>
                    <strong style={{ color: '#4ade80', fontFamily: 'var(--font-mono)' }}>
                      Rp {previewComm.toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: '#94a3b8' }}>Laba Bersih Bengkel ({100 - previewRate}%):</span>
                    <strong style={{ color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                      Rp {previewWorkshop.toLocaleString('id-ID')}
                    </strong>
                  </div>
                </div>

                <p style={{ fontSize: '0.72rem', color: '#94a3b8', margin: '0 0 1rem 0', lineHeight: 1.4 }}>
                  Riwayat nota, harga tarif, dan data transaksi lainnya tetap tersimpan utuh dan tidak akan hilang.
                </p>

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="submit"
                    disabled={editJobLoading}
                    style={{
                      flex: 1,
                      padding: '0.7rem',
                      background: '#0284c7',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: editJobLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {editJobLoading ? 'Menyimpan...' : 'Simpan Perubahan Mekanik'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingJob(null)}
                    style={{
                      padding: '0.7rem 1rem',
                      background: '#1e293b',
                      color: '#94a3b8',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* MODAL INPUT JASA MANUAL MEKANIK */}
      {showManualJobModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(5, 8, 15, 0.85)',
          zIndex: 9999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}>
          <div style={{
            background: '#0f172a',
            border: '1px solid #334155',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '1.5rem',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.5)',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ width: '34px', height: '34px', borderRadius: '8px', background: 'linear-gradient(135deg, #9333ea, #7e22ce)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                  <IoConstructOutline size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                    Input Jasa Manual Mekanik
                  </h3>
                  <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                    Catat pekerjaan jasa langsung ke rekapitulasi mekanik
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowManualJobModal(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
              >
                <IoCloseOutline size={22} />
              </button>
            </div>

            {manualJobError && (
              <div style={{
                background: 'rgba(239, 68, 68, 0.15)',
                border: '1px solid #ef4444',
                color: '#f87171',
                padding: '0.65rem',
                borderRadius: '6px',
                fontSize: '0.8rem',
                marginBottom: '1rem',
              }}>
                {manualJobError}
              </div>
            )}

            <form onSubmit={handleSubmitManualJob}>
              {/* Mekanik */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label className="form-label" style={{ margin: 0 }}>Mekanik yang Mengerjakan <span style={{ color: '#ef4444' }}>*</span></label>
                  <button
                    type="button"
                    onClick={() => setManualJobForm(prev => ({ ...prev, is_custom_mechanic: !prev.is_custom_mechanic }))}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#38bdf8',
                      fontSize: '0.72rem',
                      cursor: 'pointer',
                      fontWeight: 600,
                      textDecoration: 'underline'
                    }}
                  >
                    {manualJobForm.is_custom_mechanic ? '← Pilih dari Daftar' : '+ Ketik Nama Manual'}
                  </button>
                </div>

                {manualJobForm.is_custom_mechanic ? (
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Contoh: Budi (Freelance)"
                    value={manualJobForm.mechanic_name}
                    onChange={(e) => setManualJobForm(prev => ({ ...prev, mechanic_name: e.target.value }))}
                    required
                  />
                ) : (
                  <select
                    className="form-input"
                    value={manualJobForm.mechanic_name}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__CUSTOM__') {
                        setManualJobForm(prev => ({ ...prev, is_custom_mechanic: true, mechanic_name: '', commission_rate: 50 }));
                      } else {
                        const found = mechanics.find(m => m.name === val);
                        setManualJobForm(prev => ({
                          ...prev,
                          mechanic_name: val,
                          commission_rate: found ? resolveCommissionRate(found.commission_rate) : 50
                        }));
                      }
                    }}
                    required
                  >
                    <option value="">-- Pilih Mekanik --</option>
                    {mechanics.filter(m => m.is_active).map(m => (
                      <option key={m.id} value={m.name}>{m.name}</option>
                    ))}
                    <option value="__CUSTOM__">+ Ketik Nama Manual...</option>
                  </select>
                )}
              </div>

              {/* Nama Jasa */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Nama Pekerjaan Jasa <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Contoh: Bubut Tromol / Baut Slek / Las Knalpot"
                  value={manualJobForm.service_name}
                  onChange={(e) => setManualJobForm(prev => ({ ...prev, service_name: e.target.value }))}
                  required
                />
              </div>

              {/* Tarif Jasa */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Tarif Jasa (Rp) <span style={{ color: '#ef4444' }}>*</span></label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="form-input"
                    style={{ paddingLeft: '28px', fontFamily: 'var(--font-mono)' }}
                    placeholder="0"
                    value={manualJobForm.price ? formatRupiahInput(manualJobForm.price) : ''}
                    onChange={(e) => setManualJobForm(prev => ({ ...prev, price: parseRupiahInput(e.target.value) }))}
                    required
                  />
                  <span style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: '#60a5fa', fontWeight: 700, pointerEvents: 'none' }}>
                    Rp
                  </span>
                </div>
              </div>

              {/* Tanggal */}
              <div className="form-group" style={{ marginBottom: '1rem' }}>
                <label className="form-label">Tanggal Pengerjaan</label>
                <input
                  type="date"
                  className="form-input"
                  value={manualJobForm.date}
                  onChange={(e) => setManualJobForm(prev => ({ ...prev, date: e.target.value }))}
                  required
                />
              </div>

              {/* Motor & Plat */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Plat Nomor (Opsional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="B 1234 ABC"
                    value={manualJobForm.vehicle_plate}
                    onChange={(e) => setManualJobForm(prev => ({ ...prev, vehicle_plate: e.target.value.toUpperCase() }))}
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Tipe Motor (Opsional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Vario / Beat / NMAX"
                    value={manualJobForm.vehicle_model}
                    onChange={(e) => setManualJobForm(prev => ({ ...prev, vehicle_model: e.target.value }))}
                  />
                </div>
              </div>

              {/* Preview Perhitungan */}
              {Number(manualJobForm.price) > 0 && (() => {
                const previewRate = resolveCommissionRate(manualJobForm.commission_rate);
                const commAmt = Math.round((Number(manualJobForm.price) * previewRate) / 100);
                return (
                <div style={{
                  marginBottom: '1.25rem',
                  padding: '0.75rem',
                  background: 'rgba(56, 189, 248, 0.08)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  borderRadius: '8px',
                  fontSize: '0.78rem',
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#94a3b8' }}>Tarif Jasa:</span>
                    <strong style={{ color: '#facc15', fontFamily: 'var(--font-mono)' }}>
                      Rp {Number(manualJobForm.price).toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: '#94a3b8' }}>Hak Komisi Mekanik ({previewRate}%):</span>
                    <strong style={{ color: '#4ade80', fontFamily: 'var(--font-mono)' }}>
                      Rp {commAmt.toLocaleString('id-ID')}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255, 255, 255, 0.1)', paddingTop: '4px', marginTop: '4px' }}>
                    <span style={{ color: '#94a3b8' }}>Bagian Kas Bengkel ({100 - previewRate}%):</span>
                    <strong style={{ color: '#38bdf8', fontFamily: 'var(--font-mono)' }}>
                      Rp {(Number(manualJobForm.price) - commAmt).toLocaleString('id-ID')}
                    </strong>
                  </div>
                </div>
                );
              })()}

              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="submit"
                  disabled={manualJobLoading}
                  style={{
                    flex: 1,
                    padding: '0.75rem',
                    background: 'linear-gradient(135deg, #9333ea, #7e22ce)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                    cursor: manualJobLoading ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 12px rgba(147, 51, 234, 0.35)',
                  }}
                >
                  {manualJobLoading ? 'Menyimpan...' : '+ Catat ke Rekap Jasa'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowManualJobModal(false)}
                  style={{
                    padding: '0.75rem 1rem',
                    background: '#1e293b',
                    color: '#94a3b8',
                    border: '1px solid #334155',
                    borderRadius: '8px',
                    fontSize: '0.82rem',
                    cursor: 'pointer',
                  }}
                >
                  Batal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL CATAT / BAYAR CASHBON MEKANIK (KHUSUS ADMIN / OWNER) */}
      {showCashbonModal && isSuperAdmin && (() => {
        const selectedSummary = (cashbonData?.summary || []).find(
          (s) => s.mechanic_name.toLowerCase().trim() === cashbonForm.mechanic_name.toLowerCase().trim()
        );
        const currentDebt = Number(selectedSummary?.outstanding_cashbon || 0);
        const recapMech = recapData?.mechanics?.find(
          (rm) => rm.name.toLowerCase().trim() === cashbonForm.mechanic_name.toLowerCase().trim()
        );
        const activeComm = Number(recapMech?.total_commission || 0);
        const isPay = cashbonForm.type === 'BAYAR';
        const amt = Number(cashbonForm.amount) || 0;
        const projectedDebt = isPay ? Math.max(0, currentDebt - amt) : currentDebt + amt;

        return (
          <div style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(5, 8, 15, 0.88)',
            zIndex: 10000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}>
            <div style={{
              background: '#0f172a',
              border: '1px solid #334155',
              borderRadius: '16px',
              width: '100%',
              maxWidth: '470px',
              padding: '1.5rem',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.6)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  <div style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '8px',
                    background: isPay ? 'rgba(34, 197, 94, 0.16)' : 'rgba(239, 68, 68, 0.16)',
                    border: isPay ? '1px solid rgba(34, 197, 94, 0.35)' : '1px solid rgba(239, 68, 68, 0.35)',
                    color: isPay ? '#4ade80' : '#f87171',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <IoWalletOutline size={18} />
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.02rem', fontWeight: 800, color: '#f8fafc', margin: 0 }}>
                      {isPay ? 'Bayar / Potong Gaji Cashbon' : 'Catat Cashbon (Pinjam Uang)'}
                    </h3>
                    <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                      Buku utang pinjaman mekanik ke bos
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCashbonModal(false)}
                  style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                >
                  <IoCloseOutline size={22} />
                </button>
              </div>

              {/* Pilihan Jenis Transaksi */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '0.5rem',
                marginBottom: '1rem',
              }}>
                <button
                  type="button"
                  onClick={() => setCashbonForm((prev) => ({ ...prev, type: 'PINJAM' }))}
                  style={{
                    padding: '0.55rem',
                    borderRadius: '8px',
                    border: !isPay ? '1px solid #ef4444' : '1px solid #334155',
                    background: !isPay ? 'rgba(239, 68, 68, 0.18)' : '#0b1120',
                    color: !isPay ? '#fca5a5' : '#94a3b8',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Pinjam Uang (Cashbon)
                </button>
                <button
                  type="button"
                  onClick={() => setCashbonForm((prev) => ({ ...prev, type: 'BAYAR' }))}
                  style={{
                    padding: '0.55rem',
                    borderRadius: '8px',
                    border: isPay ? '1px solid #22c55e' : '1px solid #334155',
                    background: isPay ? 'rgba(34, 197, 94, 0.18)' : '#0b1120',
                    color: isPay ? '#86efac' : '#94a3b8',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Bayar / Potong Gaji
                </button>
              </div>

              {cashbonError && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid #ef4444',
                  color: '#f87171',
                  padding: '0.65rem',
                  borderRadius: '6px',
                  fontSize: '0.8rem',
                  marginBottom: '1rem',
                }}>
                  {cashbonError}
                </div>
              )}

              <form onSubmit={handleSubmitCashbon}>
                <div className="form-group" style={{ marginBottom: '0.9rem' }}>
                  <label className="form-label">Pilih Mekanik <span style={{ color: '#ef4444' }}>*</span></label>
                  <select
                    className="form-input"
                    value={cashbonForm.mechanic_name}
                    onChange={(e) => setCashbonForm((prev) => ({ ...prev, mechanic_name: e.target.value }))}
                    required
                  >
                    <option value="">-- Pilih Mekanik --</option>
                    {mechanics.map((m) => {
                      const s = (cashbonData?.summary || []).find(
                        (item) => item.mechanic_name.toLowerCase().trim() === m.name.toLowerCase().trim()
                      );
                      const debt = Number(s?.outstanding_cashbon || 0);
                      return (
                        <option key={m.id} value={m.name}>
                          {m.name}{debt > 0 ? ` (Utang: Rp ${debt.toLocaleString('id-ID')})` : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>

                {/* Info Sisa Utang & Tombol Cepat */}
                {cashbonForm.mechanic_name && (
                  <div style={{
                    background: '#0b1120',
                    border: '1px solid #1e293b',
                    borderRadius: '8px',
                    padding: '0.65rem 0.85rem',
                    marginBottom: '0.9rem',
                    fontSize: '0.78rem',
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: isPay && currentDebt > 0 ? '0.5rem' : 0 }}>
                      <span style={{ color: '#94a3b8' }}>Sisa Utang Saat Ini:</span>
                      <strong style={{ color: currentDebt > 0 ? '#f87171' : '#4ade80', fontFamily: 'var(--font-mono)' }}>
                        Rp {currentDebt.toLocaleString('id-ID')}
                      </strong>
                    </div>
                    {isPay && currentDebt > 0 && (
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() =>
                            setCashbonForm((prev) => ({
                              ...prev,
                              amount: currentDebt,
                              notes: prev.notes || 'Pelunasan cashbon',
                            }))
                          }
                          style={{
                            background: 'rgba(34, 197, 94, 0.14)',
                            border: '1px solid rgba(34, 197, 94, 0.35)',
                            color: '#4ade80',
                            borderRadius: '6px',
                            padding: '3px 8px',
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                          }}
                        >
                          Lunasi Semua (Rp {currentDebt.toLocaleString('id-ID')})
                        </button>
                        {activeComm > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setCashbonForm((prev) => ({
                                ...prev,
                                amount: Math.min(currentDebt, activeComm),
                                notes: `Potong gaji (${recapData?.period_label || 'gajian'})`,
                              }))
                            }
                            style={{
                              background: 'rgba(56, 189, 248, 0.14)',
                              border: '1px solid rgba(56, 189, 248, 0.35)',
                              color: '#38bdf8',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                          >
                            Potong Gaji (Rp {Math.min(currentDebt, activeComm).toLocaleString('id-ID')})
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '0.9rem' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Nominal (Rp) <span style={{ color: '#ef4444' }}>*</span></label>
                    <div style={{ position: 'relative' }}>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="form-input"
                        style={{ paddingLeft: '28px', fontFamily: 'var(--font-mono)' }}
                        placeholder="0"
                        value={cashbonForm.amount ? formatRupiahInput(cashbonForm.amount) : ''}
                        onChange={(e) => setCashbonForm((prev) => ({ ...prev, amount: parseRupiahInput(e.target.value) }))}
                        required
                      />
                      <span style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', fontSize: '0.75rem', color: '#60a5fa', fontWeight: 700, pointerEvents: 'none' }}>
                        Rp
                      </span>
                    </div>
                  </div>

                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Tanggal</label>
                    <input
                      type="date"
                      className="form-input"
                      value={cashbonForm.date}
                      onChange={(e) => setCashbonForm((prev) => ({ ...prev, date: e.target.value }))}
                      required
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '1rem' }}>
                  <label className="form-label">Keterangan (Opsional)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder={isPay ? 'Contoh: Potong gaji Sabtu 26 Des / Cicil tunai' : 'Contoh: Pinjam uang keperluan keluarga'}
                    value={cashbonForm.notes}
                    onChange={(e) => setCashbonForm((prev) => ({ ...prev, notes: e.target.value }))}
                  />
                </div>

                {amt > 0 && cashbonForm.mechanic_name && (
                  <div style={{
                    marginBottom: '1rem',
                    padding: '0.65rem 0.85rem',
                    background: 'rgba(56, 189, 248, 0.08)',
                    border: '1px solid rgba(56, 189, 248, 0.25)',
                    borderRadius: '8px',
                    fontSize: '0.78rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                  }}>
                    <span style={{ color: '#94a3b8' }}>Sisa Utang Setelah Disimpan:</span>
                    <strong style={{ color: projectedDebt > 0 ? '#f87171' : '#4ade80', fontFamily: 'var(--font-mono)' }}>
                      Rp {projectedDebt.toLocaleString('id-ID')}
                    </strong>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="submit"
                    disabled={cashbonLoading}
                    style={{
                      flex: 1,
                      padding: '0.72rem',
                      background: isPay ? '#16a34a' : '#dc2626',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '0.85rem',
                      cursor: cashbonLoading ? 'not-allowed' : 'pointer',
                    }}
                  >
                    {cashbonLoading ? 'Menyimpan...' : isPay ? 'Simpan Pembayaran Cashbon' : 'Simpan Pinjaman Cashbon'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCashbonModal(false)}
                    style={{
                      padding: '0.72rem 1rem',
                      background: '#1e293b',
                      color: '#94a3b8',
                      border: '1px solid #334155',
                      borderRadius: '8px',
                      fontSize: '0.82rem',
                      cursor: 'pointer',
                    }}
                  >
                    Batal
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
