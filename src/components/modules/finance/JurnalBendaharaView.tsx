import React, { useState, useMemo } from 'react';
import { GTKItem } from '../../../data/modulesData';
import { SchoolInfo } from '../../../types';
import {
  TransaksiKwitansi,
  HonorTarifSettings,
  HonorTeacherOverride,
  DEFAULT_HONOR_TARIF,
  JurnalKasEntry,
  JurnalKerjaBendaharaEntry,
  KATEGORI_JURNAL_KAS_MASUK,
  KATEGORI_JURNAL_KAS_KELUAR,
  KATEGORI_KERJA_BENDAHARA,
  computeSingleHonorTotals,
  resolveBendaharaIdentity
} from '../../../types/finance';
import { KopSuratSlip, formatRupiah } from './SlipHonorGuruView';

interface JurnalBendaharaViewProps {
  schoolInfo?: SchoolInfo;
  gtkList?: GTKItem[];
  transaksiList?: TransaksiKwitansi[];
  honorSettings?: HonorTarifSettings;
  honorOverrides?: Record<string, Partial<HonorTeacherOverride>>;
  jurnalKasList?: JurnalKasEntry[];
  jurnalKerjaBendahara?: JurnalKerjaBendaharaEntry[];
  onUpdateHonorSettings?: (settings: HonorTarifSettings) => void;
  onUpdateJurnalKas?: (items: JurnalKasEntry[]) => void;
  onUpdateJurnalKerja?: (items: JurnalKerjaBendaharaEntry[]) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
  activeRole?: 'OPS' | 'Kurikulum' | 'Kepsek' | 'Bendahara' | 'Wali Kelas';
}

interface UnifiedCashRow {
  id: string;
  tanggal: string;
  nomorBukti: string;
  sumber: 'Auto • Kasir SPP' | 'Auto • Slip Honor' | 'Input Manual';
  jenis: 'Pemasukan' | 'Pengeluaran';
  kategori: string;
  uraian: string;
  debit: number;
  kredit: number;
  saldoBerjalan: number;
  metode: string;
  rawManual?: JurnalKasEntry;
}

const MONTH_NAME_MAP: Record<string, string> = {
  Januari: '01', Februari: '02', Maret: '03', April: '04', Mei: '05', Juni: '06',
  Juli: '07', Agustus: '08', September: '09', Oktober: '10', November: '11', Desember: '12'
};

function periodToIsoDate(periode: string): string {
  const [bln, thn] = periode.split(' ');
  const m = MONTH_NAME_MAP[bln] || '12';
  const y = thn || '2026';
  return `${y}-${m}-28`;
}

const PRESET_KEGIATAN_BENDAHARA: Omit<JurnalKerjaBendaharaEntry, 'id' | 'tanggal'>[] = [
  {
    startTime: '08:00',
    endTime: '09:30',
    durationMinutes: 90,
    kategori: 'Penerimaan SPP & Syahriyah',
    judulKegiatan: 'Layanan Kasir & Pencatatan Pembayaran Syahriyah Siswa',
    uraian: 'Menerima setoran SPP/Syahriyah dan daftar ulang dari peserta didik, menerbitkan kwitansi resmi, serta memperbarui buku ledger tunggakan kelas.',
    hasilOutput: 'Kwitansi pembayaran terbit dan status ledger siswa tersinkron otomatis.',
    status: 'Selesai'
  },
  {
    startTime: '09:45',
    endTime: '11:30',
    durationMinutes: 105,
    kategori: 'Penggajian & Slip Honor GTK',
    judulKegiatan: 'Verifikasi Beban JTM & Penerbitan Slip Honorarium Guru',
    uraian: 'Mencocokkan daftar kehadiran harian guru dan beban JTM dengan Master GTK untuk menyiapkan slip honor bulanan pendidik dan tendik.',
    hasilOutput: 'Daftar penerima dan slip honorarium guru siap disahkan Kepala Sekolah.',
    status: 'Selesai'
  },
  {
    startTime: '12:30',
    endTime: '14:00',
    durationMinutes: 90,
    kategori: 'Pembukuan BKU & Pajak',
    judulKegiatan: 'Pembukuan Buku Kas Umum (BKU) & Arsip Bukti Transaksi',
    uraian: 'Mencocokkan saldo kas tunai dan rekening Bank BNI dengan catatan penerimaan/pengeluaran operasional sekolah pada Jurnal Kas Bendahara.',
    hasilOutput: 'Saldo kas akhir seimbang dan bukti transaksi terarsip tertib.',
    status: 'Selesai'
  },
  {
    startTime: '14:15',
    endTime: '15:15',
    durationMinutes: 60,
    kategori: 'Koordinasi Komite & Wali Kelas',
    judulKegiatan: 'Rekap Tunggakan 2 Mingguan & Koordinasi Wali Kelas',
    uraian: 'Menyiapkan rekapitulasi tunggakan siswa per rombel dan mendistribusikan informasi berkala dua mingguan kepada Bapak/Ibu Wali Kelas.',
    hasilOutput: 'Laporan perkembangan tunggakan per kelas diterima Wali Kelas.',
    status: 'Selesai'
  }
];

export const JurnalBendaharaView: React.FC<JurnalBendaharaViewProps> = ({
  schoolInfo,
  gtkList = [],
  transaksiList = [],
  honorSettings,
  honorOverrides = {},
  jurnalKasList = [],
  jurnalKerjaBendahara = [],
  onUpdateHonorSettings,
  onUpdateJurnalKas,
  onUpdateJurnalKerja,
  onShowToast,
  onAddActivity,
  activeRole = 'OPS'
}) => {
  const isWaliKelas = activeRole === 'Wali Kelas';
  const tarif = honorSettings || DEFAULT_HONOR_TARIF;
  const bendaharaIdentity = resolveBendaharaIdentity(honorSettings, schoolInfo);

  const [activeTab, setActiveTab] = useState<'kas' | 'harian'>('kas');
  const [filterBulan, setFilterBulan] = useState<string>('ALL');
  const [filterJenis, setFilterJenis] = useState<'ALL' | 'Pemasukan' | 'Pengeluaran'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isPrintPreview, setIsPrintPreview] = useState<boolean>(false);

  // Modal State: Atur Nama & NIP Bendahara Sekolah
  const [isBendaharaModalOpen, setIsBendaharaModalOpen] = useState<boolean>(false);
  const [bendaharaNameDraft, setBendaharaNameDraft] = useState<string>('');
  const [bendaharaNipDraft, setBendaharaNipDraft] = useState<string>('-');

  // Modal State: Input / Edit Jurnal Kas
  const [isKasModalOpen, setIsKasModalOpen] = useState<boolean>(false);
  const [editingKas, setEditingKas] = useState<JurnalKasEntry | null>(null);
  const [kasForm, setKasForm] = useState<Omit<JurnalKasEntry, 'id'>>({
    tanggal: new Date().toISOString().slice(0, 10),
    nomorBukti: '',
    jenis: 'Pengeluaran',
    kategori: KATEGORI_JURNAL_KAS_KELUAR[1],
    uraian: '',
    nominal: 100000,
    metode: 'Tunai Kas',
    penanggungJawab: bendaharaIdentity.name,
    catatan: ''
  });

  // Modal State: Input / Edit Jurnal Kerja Harian Bendahara
  const [isKerjaModalOpen, setIsKerjaModalOpen] = useState<boolean>(false);
  const [editingKerja, setEditingKerja] = useState<JurnalKerjaBendaharaEntry | null>(null);
  const [kerjaForm, setKerjaForm] = useState<Omit<JurnalKerjaBendaharaEntry, 'id'>>({
    tanggal: new Date().toISOString().slice(0, 10),
    startTime: '08:00',
    endTime: '09:30',
    durationMinutes: 90,
    kategori: KATEGORI_KERJA_BENDAHARA[0],
    judulKegiatan: '',
    uraian: '',
    hasilOutput: '',
    kendala: '',
    status: 'Selesai'
  });

  // Auto-generate Honor paid records per period & teacher from honorOverrides
  const paidHonorKasRows: Omit<UnifiedCashRow, 'saldoBerjalan'>[] = useMemo(() => {
    const rows: Omit<UnifiedCashRow, 'saldoBerjalan'>[] = [];
    Object.entries(honorOverrides).forEach(([key, ov]) => {
      if (!ov || ov.statusBayar !== 'Sudah Dibayar') return;
      const [periode, gtkId] = key.split('::');
      const gtk = gtkList.find(g => g.id === gtkId);
      if (!gtk) return;

      const calc = computeSingleHonorTotals(gtk, tarif, ov);
      const tgl = ov.tanggalBayar && ov.tanggalBayar !== '-' ? ov.tanggalBayar : periodToIsoDate(periode || 'Desember 2026');
      rows.push({
        id: `auto-honor-${key}`,
        tanggal: tgl,
        nomorBukti: `BKK/HNR/${gtk.id.slice(-4).toUpperCase()}`,
        sumber: 'Auto • Slip Honor',
        jenis: 'Pengeluaran',
        kategori: 'Honorarium Guru & Tendik',
        uraian: `Pembayaran Honorarium ${periode || ''} - ${gtk.nama} (${calc.jtmDibayar} JP, ${calc.jumlahHadir} hr hadir)`,
        debit: 0,
        kredit: calc.honorBersih,
        metode: ov.metodeBayar || 'Tunai Kas Sekolah'
      });
    });
    return rows;
  }, [honorOverrides, gtkList, tarif]);

  // Unified Cash Journal (SPP Inflows + Paid Honor Outflows + Manual Cash Entries) sorted chronologically
  const unifiedCashRows: UnifiedCashRow[] = useMemo(() => {
    const rawRows: Omit<UnifiedCashRow, 'saldoBerjalan'>[] = [];

    // 1. From Student Kasir Transactions
    transaksiList.forEach((tx) => {
      rawRows.push({
        id: `auto-spp-${tx.id}`,
        tanggal: (tx.tanggal || '').slice(0, 10) || '2026-12-01',
        nomorBukti: tx.nomorKwitansi,
        sumber: 'Auto • Kasir SPP',
        jenis: 'Pemasukan',
        kategori: tx.kategori || 'Syahriyah / SPP & Daftar Ulang',
        uraian: `Pembayaran ${tx.kategori} - ${tx.namaSiswa} (${tx.rombel})${tx.bulanDibayar?.length ? ` [${tx.bulanDibayar.join(', ')}]` : ''}`,
        debit: Number(tx.jumlah) || 0,
        kredit: 0,
        metode: tx.metode
      });
    });

    // 2. From Paid Honorarium Slips
    paidHonorKasRows.forEach(r => rawRows.push(r));

    // 3. From Manual Jurnal Kas Entries
    jurnalKasList.forEach((entry) => {
      rawRows.push({
        id: entry.id,
        tanggal: entry.tanggal,
        nomorBukti: entry.nomorBukti,
        sumber: 'Input Manual',
        jenis: entry.jenis,
        kategori: entry.kategori,
        uraian: entry.uraian + (entry.catatan ? ` (${entry.catatan})` : ''),
        debit: entry.jenis === 'Pemasukan' ? entry.nominal : 0,
        kredit: entry.jenis === 'Pengeluaran' ? entry.nominal : 0,
        metode: entry.metode,
        rawManual: entry
      });
    });

    // Sort chronological ascending for running balance
    rawRows.sort((a, b) => a.tanggal.localeCompare(b.tanggal) || a.nomorBukti.localeCompare(b.nomorBukti));

    let runningSaldo = 0;
    return rawRows.map((row) => {
      runningSaldo += row.debit - row.kredit;
      return { ...row, saldoBerjalan: runningSaldo };
    });
  }, [transaksiList, paidHonorKasRows, jurnalKasList]);

  // Available months filter options
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    unifiedCashRows.forEach(r => { if (r.tanggal.length >= 7) set.add(r.tanggal.slice(0, 7)); });
    jurnalKerjaBendahara.forEach(k => { if (k.tanggal.length >= 7) set.add(k.tanggal.slice(0, 7)); });
    return Array.from(set).sort().reverse();
  }, [unifiedCashRows, jurnalKerjaBendahara]);

  // Filtered Cash Rows
  const filteredCashRows = useMemo(() => {
    return unifiedCashRows.filter((row) => {
      const matchBulan = filterBulan === 'ALL' || row.tanggal.startsWith(filterBulan);
      const matchJenis = filterJenis === 'ALL' || row.jenis === filterJenis;
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        row.uraian.toLowerCase().includes(q) ||
        row.nomorBukti.toLowerCase().includes(q) ||
        row.kategori.toLowerCase().includes(q);
      return matchBulan && matchJenis && matchSearch;
    });
  }, [unifiedCashRows, filterBulan, filterJenis, searchQuery]);

  // Filtered Work Activity Rows
  const filteredKerjaRows = useMemo(() => {
    return [...jurnalKerjaBendahara]
      .filter((row) => {
        const matchBulan = filterBulan === 'ALL' || row.tanggal.startsWith(filterBulan);
        const q = searchQuery.toLowerCase().trim();
        const matchSearch =
          !q ||
          row.judulKegiatan.toLowerCase().includes(q) ||
          row.uraian.toLowerCase().includes(q) ||
          row.kategori.toLowerCase().includes(q);
        return matchBulan && matchSearch;
      })
      .sort((a, b) => b.tanggal.localeCompare(a.tanggal) || a.startTime.localeCompare(b.startTime));
  }, [jurnalKerjaBendahara, filterBulan, searchQuery]);

  // Summary Metrics
  const kasMetrics = useMemo(() => {
    const totalMasuk = filteredCashRows.reduce((acc, r) => acc + r.debit, 0);
    const totalKeluar = filteredCashRows.reduce((acc, r) => acc + r.kredit, 0);
    const saldoAkhir = totalMasuk - totalKeluar;
    return {
      totalMasuk,
      totalKeluar,
      saldoAkhir,
      totalTransaksi: filteredCashRows.length
    };
  }, [filteredCashRows]);

  const kerjaMetrics = useMemo(() => {
    const totalMinutes = filteredKerjaRows.reduce((acc, k) => acc + (k.durationMinutes || 0), 0);
    return {
      totalActivities: filteredKerjaRows.length,
      totalHours: (totalMinutes / 60).toFixed(1),
      completedCount: filteredKerjaRows.filter(k => k.status === 'Selesai').length
    };
  }, [filteredKerjaRows]);

  if (isWaliKelas) {
    return (
      <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 flex items-center gap-4 text-amber-900 dark:text-amber-200">
        <span className="material-symbols-outlined text-3xl text-amber-600">lock</span>
        <div>
          <h4 className="font-bold text-sm">Akses Terbatas untuk Wali Kelas</h4>
          <p className="text-xs mt-1 text-amber-800 dark:text-amber-300">
            Modul Jurnal Bendahara (Buku Kas Umum &amp; Jurnal Kerja Bendahara) khusus untuk Bendahara Sekolah, Koordinator Operator (OPS), dan Kepala Sekolah.
          </p>
        </div>
      </div>
    );
  }

  // Modal Handlers: Jurnal Kas
  const openNewKasModal = (defaultJenis: 'Pemasukan' | 'Pengeluaran' = 'Pengeluaran') => {
    const todayStr = new Date().toISOString().slice(0, 10);
    const prefix = defaultJenis === 'Pemasukan' ? 'BKM' : 'BKK';
    const seq = String(jurnalKasList.length + 1).padStart(3, '0');
    setEditingKas(null);
    setKasForm({
      tanggal: todayStr,
      nomorBukti: `${prefix}/${todayStr.slice(2, 4)}${todayStr.slice(5, 7)}/${seq}`,
      jenis: defaultJenis,
      kategori: defaultJenis === 'Pemasukan' ? KATEGORI_JURNAL_KAS_MASUK[1] : KATEGORI_JURNAL_KAS_KELUAR[1],
      uraian: '',
      nominal: 100000,
      metode: 'Tunai Kas',
      penanggungJawab: bendaharaIdentity.name,
      catatan: ''
    });
    setIsKasModalOpen(true);
  };

  const openBendaharaModal = () => {
    setBendaharaNameDraft(bendaharaIdentity.isDefaultPlaceholder ? '' : bendaharaIdentity.name);
    setBendaharaNipDraft(bendaharaIdentity.nip || '-');
    setIsBendaharaModalOpen(true);
  };

  const handleSaveBendahara = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateHonorSettings) return;
    const cleanName = bendaharaNameDraft.trim() || 'Bendahara SMA NU Kaplongan';
    const cleanNip = bendaharaNipDraft.trim() || '-';
    onUpdateHonorSettings({
      ...tarif,
      namaBendahara: cleanName,
      nipBendahara: cleanNip
    });
    setIsBendaharaModalOpen(false);
    onShowToast(`Identitas Bendahara "${cleanName}" disimpan dan otomatis muncul di semua dokumen cetak.`);
  };

  const bendaharaModalNode = isBendaharaModalOpen ? (
    <div className="no-print print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <span className="material-symbols-outlined text-base text-primary">badge</span>
              <span>Atur Identitas Bendahara Sekolah</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Tampil pada tanda tangan Jurnal BKU, Slip Honor Guru, dan Surat Keuangan.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsBendaharaModalOpen(false)}
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <form onSubmit={handleSaveBendahara} className="p-4 space-y-3 text-xs">
          {gtkList.length > 0 && (
            <div>
              <label className="font-bold block mb-1 text-slate-600 dark:text-slate-300">
                Pilih Cepat dari Master GTK (Opsional)
              </label>
              <select
                value=""
                onChange={(e) => {
                  const selected = gtkList.find(g => g.id === e.target.value);
                  if (selected) {
                    setBendaharaNameDraft(selected.nama);
                    setBendaharaNipDraft(selected.nipNuptk || '-');
                  }
                }}
                className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
              >
                <option value="">-- Pilih PTK / Staf dari Dapodik Sekolah --</option>
                {gtkList.map(g => (
                  <option key={g.id} value={g.id}>
                    {g.nama} ({g.jenisPtk || g.statusKepegawaian})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="font-bold block mb-1">Nama Lengkap &amp; Gelar Bendahara</label>
            <input
              type="text"
              required
              autoFocus
              value={bendaharaNameDraft}
              onChange={(e) => setBendaharaNameDraft(e.target.value)}
              placeholder="Contoh: Siti Fatimah, S.E"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
            />
          </div>

          <div>
            <label className="font-bold block mb-1">NIP / NUPTK Bendahara</label>
            <input
              type="text"
              value={bendaharaNipDraft}
              onChange={(e) => setBendaharaNipDraft(e.target.value)}
              placeholder="Isi '-' jika belum memiliki NIP/NUPTK"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>

          <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setIsBendaharaModalOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white font-bold shadow-sm cursor-pointer flex items-center gap-1.5"
            >
              <span className="material-symbols-outlined text-base">save</span>
              <span>Simpan Bendahara</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  const openEditKasModal = (entry: JurnalKasEntry) => {
    setEditingKas(entry);
    setKasForm({
      tanggal: entry.tanggal,
      nomorBukti: entry.nomorBukti,
      jenis: entry.jenis,
      kategori: entry.kategori,
      uraian: entry.uraian,
      nominal: entry.nominal,
      metode: entry.metode,
      penanggungJawab: entry.penanggungJawab,
      catatan: entry.catatan || ''
    });
    setIsKasModalOpen(true);
  };

  const handleSaveKas = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateJurnalKas) return;

    if (editingKas) {
      const updated = jurnalKasList.map(item =>
        item.id === editingKas.id ? { ...kasForm, id: editingKas.id } : item
      );
      onUpdateJurnalKas(updated);
      onShowToast(`Entri jurnal kas "${kasForm.nomorBukti}" berhasil diperbarui!`);
    } else {
      const newEntry: JurnalKasEntry = {
        ...kasForm,
        id: `jkas-${Date.now()}`
      };
      onUpdateJurnalKas([newEntry, ...jurnalKasList]);
      onAddActivity?.(
        `Jurnal Kas ${kasForm.jenis}`,
        `${kasForm.uraian} (${formatRupiah(kasForm.nominal)})`
      );
      onShowToast(`Transaksi ${kasForm.jenis} (${formatRupiah(kasForm.nominal)}) dicatat ke Jurnal Bendahara!`);
    }
    setIsKasModalOpen(false);
  };

  const handleDeleteKas = (entry: JurnalKasEntry) => {
    if (!onUpdateJurnalKas) return;
    if (window.confirm(`Hapus transaksi "${entry.uraian}" (${entry.nomorBukti})?`)) {
      onUpdateJurnalKas(jurnalKasList.filter(i => i.id !== entry.id));
      onShowToast(`Entri "${entry.nomorBukti}" berhasil dihapus dari Jurnal Kas.`);
    }
  };

  // Modal Handlers: Jurnal Kerja Harian Bendahara
  const computeMinutes = (start: string, end: string) => {
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    const diff = (eh * 60 + em) - (sh * 60 + sm);
    return diff > 0 ? diff : 0;
  };

  const openNewKerjaModal = () => {
    setEditingKerja(null);
    setKerjaForm({
      tanggal: new Date().toISOString().slice(0, 10),
      startTime: '08:00',
      endTime: '09:30',
      durationMinutes: 90,
      kategori: KATEGORI_KERJA_BENDAHARA[0],
      judulKegiatan: '',
      uraian: '',
      hasilOutput: '',
      kendala: '',
      status: 'Selesai'
    });
    setIsKerjaModalOpen(true);
  };

  const openEditKerjaModal = (entry: JurnalKerjaBendaharaEntry) => {
    setEditingKerja(entry);
    setKerjaForm({
      tanggal: entry.tanggal,
      startTime: entry.startTime,
      endTime: entry.endTime,
      durationMinutes: entry.durationMinutes,
      kategori: entry.kategori,
      judulKegiatan: entry.judulKegiatan,
      uraian: entry.uraian,
      hasilOutput: entry.hasilOutput,
      kendala: entry.kendala || '',
      status: entry.status
    });
    setIsKerjaModalOpen(true);
  };

  const handleSaveKerja = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateJurnalKerja) return;
    const duration = computeMinutes(kerjaForm.startTime, kerjaForm.endTime) || kerjaForm.durationMinutes || 60;

    if (editingKerja) {
      const updated = jurnalKerjaBendahara.map(k =>
        k.id === editingKerja.id ? { ...kerjaForm, durationMinutes: duration, id: editingKerja.id } : k
      );
      onUpdateJurnalKerja(updated);
      onShowToast(`Kegiatan "${kerjaForm.judulKegiatan}" berhasil diperbarui!`);
    } else {
      const newEntry: JurnalKerjaBendaharaEntry = {
        ...kerjaForm,
        durationMinutes: duration,
        id: `jbend-${Date.now()}`
      };
      onUpdateJurnalKerja([newEntry, ...jurnalKerjaBendahara]);
      onShowToast(`Kegiatan kerja Bendahara berhasil ditambahkan ke Jurnal Harian!`);
    }
    setIsKerjaModalOpen(false);
  };

  const handleDeleteKerja = (entry: JurnalKerjaBendaharaEntry) => {
    if (!onUpdateJurnalKerja) return;
    if (window.confirm(`Hapus catatan kegiatan "${entry.judulKegiatan}"?`)) {
      onUpdateJurnalKerja(jurnalKerjaBendahara.filter(k => k.id !== entry.id));
      onShowToast('Kegiatan harian Bendahara dihapus.');
    }
  };

  const handleGenerateRoutineBendahara = () => {
    if (!onUpdateJurnalKerja) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const ts = Date.now();
    const generated: JurnalKerjaBendaharaEntry[] = PRESET_KEGIATAN_BENDAHARA.map((p, idx) => ({
      ...p,
      id: `jbend-auto-${ts}-${idx}`,
      tanggal: todayStr
    }));
    onUpdateJurnalKerja([...generated, ...jurnalKerjaBendahara]);
    onShowToast(`Berhasil generate ${generated.length} agenda rutinitas kerja Bendahara hari ini (${todayStr})!`);
  };

  // CSV Export
  const handleExportCsv = () => {
    if (activeTab === 'kas') {
      if (filteredCashRows.length === 0) {
        onShowToast('Belum ada data transaksi kas untuk diekspor.');
        return;
      }
      const headers = ['No', 'Tanggal', 'No Bukti', 'Sumber', 'Pos Kategori', 'Uraian', 'Pemasukan (Debit)', 'Pengeluaran (Kredit)', 'Saldo Kas', 'Metode'];
      const rows = filteredCashRows.map((r, i) => [
        i + 1,
        r.tanggal,
        `"${r.nomorBukti}"`,
        `"${r.sumber}"`,
        `"${r.kategori}"`,
        `"${r.uraian.replace(/"/g, '""')}"`,
        r.debit,
        r.kredit,
        r.saldoBerjalan,
        `"${r.metode}"`
      ]);
      const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const link = document.createElement('a');
      link.href = encodeURI(csv);
      link.download = `Jurnal_Kas_BKU_Bendahara_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onShowToast('Jurnal Kas & BKU Bendahara berhasil diunduh (.csv)!');
    } else {
      if (filteredKerjaRows.length === 0) {
        onShowToast('Belum ada catatan kegiatan harian Bendahara.');
        return;
      }
      const headers = ['No', 'Tanggal', 'Mulai', 'Selesai', 'Durasi (Menit)', 'Kategori', 'Judul Kegiatan', 'Uraian', 'Hasil / Output', 'Status'];
      const rows = filteredKerjaRows.map((k, i) => [
        i + 1,
        k.tanggal,
        k.startTime,
        k.endTime,
        k.durationMinutes,
        `"${k.kategori}"`,
        `"${k.judulKegiatan}"`,
        `"${k.uraian.replace(/"/g, '""')}"`,
        `"${k.hasilOutput.replace(/"/g, '""')}"`,
        k.status
      ]);
      const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n');
      const link = document.createElement('a');
      link.href = encodeURI(csv);
      link.download = `Jurnal_Kerja_Harian_Bendahara_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      onShowToast('Jurnal Kerja Harian Bendahara berhasil diunduh (.csv)!');
    }
  };

  // ==================== RENDER PRINT PREVIEW A4 ====================
  if (isPrintPreview) {
    const tanggalCetak =
      tarif.tanggalCetakDefault?.trim() ||
      new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });

    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsPrintPreview(false)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">arrow_back</span>
              <span>Kembali ke Jurnal</span>
            </button>

            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('kas')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  activeTab === 'kas' ? 'bg-primary text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Cetak BKU &amp; Jurnal Kas
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('harian')}
                className={`px-3 py-1.5 rounded-lg font-bold cursor-pointer ${
                  activeTab === 'harian' ? 'bg-primary text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Cetak Jurnal Harian Bendahara
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {onUpdateHonorSettings && (
              <button
                type="button"
                onClick={openBendaharaModal}
                className="px-3.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 dark:hover:bg-amber-900/60 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                title="Ubah nama & NIP Bendahara pada tanda tangan"
              >
                <span className="material-symbols-outlined text-base">edit</span>
                <span>
                  {bendaharaIdentity.isDefaultPlaceholder
                    ? 'Isi Nama Bendahara'
                    : `Bendahara: ${bendaharaIdentity.name}`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.print()}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-2 shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">print</span>
              <span>Cetak / Simpan PDF (A4)</span>
            </button>
          </div>
        </div>

        {bendaharaModalNode}

        <div id="printable-jurnal-bendahara" className="bg-white text-slate-900 rounded-2xl border border-surface-container shadow-md p-6 print:shadow-none print:border-none print:p-0 text-xs">
          <KopSuratSlip schoolInfo={schoolInfo} />

          {activeTab === 'kas' ? (
            <div className="space-y-3">
              <div className="text-center space-y-0.5 mb-2">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-950 underline">
                  JURNAL KAS &amp; BUKU KAS UMUM (BKU) BENDAHARA SEKOLAH
                </h3>
                <p className="text-[11px] font-bold text-slate-700">
                  Periode: {filterBulan === 'ALL' ? 'Semua Periode Tercatat' : filterBulan} • Tahun Pelajaran {schoolInfo?.academicYear || '2026/2027'}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-3 p-2.5 bg-slate-50 border border-slate-400 rounded-lg text-[11px]">
                <div>
                  <span className="text-slate-600 block">Total Pemasukan (Debit):</span>
                  <span className="font-black text-emerald-700 text-xs">{formatRupiah(kasMetrics.totalMasuk)}</span>
                </div>
                <div>
                  <span className="text-slate-600 block">Total Pengeluaran (Kredit):</span>
                  <span className="font-black text-rose-700 text-xs">{formatRupiah(kasMetrics.totalKeluar)}</span>
                </div>
                <div>
                  <span className="text-slate-600 block">Saldo Kas Akhir:</span>
                  <span className="font-black text-slate-950 text-xs">{formatRupiah(kasMetrics.saldoAkhir)}</span>
                </div>
              </div>

              <table className="w-full text-left border-collapse border border-slate-800 text-[10.5px] print:text-[7.5pt]">
                <thead>
                  <tr className="bg-slate-100 font-bold text-slate-900 border-b-2 border-slate-800">
                    <th className="border border-slate-700 py-2 px-1.5 text-center w-8">No</th>
                    <th className="border border-slate-700 py-2 px-2">Tanggal</th>
                    <th className="border border-slate-700 py-2 px-2">No. Bukti</th>
                    <th className="border border-slate-700 py-2 px-2">Pos / Kategori</th>
                    <th className="border border-slate-700 py-2 px-2">Uraian Transaksi</th>
                    <th className="border border-slate-700 py-2 px-2 text-right">Pemasukan (Debit)</th>
                    <th className="border border-slate-700 py-2 px-2 text-right">Pengeluaran (Kredit)</th>
                    <th className="border border-slate-700 py-2 px-2 text-right">Saldo Kas</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredCashRows.map((row, idx) => (
                    <tr key={row.id} className="border-b border-slate-400">
                      <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-700 py-1.5 px-2 font-mono whitespace-nowrap">{row.tanggal}</td>
                      <td className="border border-slate-700 py-1.5 px-2 font-mono font-semibold">{row.nomorBukti}</td>
                      <td className="border border-slate-700 py-1.5 px-2">{row.kategori}</td>
                      <td className="border border-slate-700 py-1.5 px-2">{row.uraian}</td>
                      <td className="border border-slate-700 py-1.5 px-2 text-right font-mono font-semibold">
                        {row.debit > 0 ? row.debit.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2 text-right font-mono font-semibold text-rose-700">
                        {row.kredit > 0 ? row.kredit.toLocaleString('id-ID') : '-'}
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2 text-right font-mono font-black">
                        {row.saldoBerjalan.toLocaleString('id-ID')}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-200 font-black border-t-2 border-slate-900">
                    <td colSpan={5} className="border border-slate-700 py-2 px-2 text-right uppercase">
                      JUMLAH TOTAL MUTASI KAS
                    </td>
                    <td className="border border-slate-700 py-2 px-2 text-right font-mono">
                      {formatRupiah(kasMetrics.totalMasuk)}
                    </td>
                    <td className="border border-slate-700 py-2 px-2 text-right font-mono text-rose-700">
                      {formatRupiah(kasMetrics.totalKeluar)}
                    </td>
                    <td className="border border-slate-700 py-2 px-2 text-right font-mono">
                      {formatRupiah(kasMetrics.saldoAkhir)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-center space-y-0.5 mb-2">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-950 underline">
                  LAPORAN KINERJA &amp; JURNAL KEGIATAN HARIAN BENDAHARA SEKOLAH
                </h3>
                <p className="text-[11px] font-bold text-slate-700">
                  Nama Petugas: {tarif.namaBendahara || 'Bendahara Sekolah'} • Total {kerjaMetrics.totalHours} Jam Kerja Efektif
                </p>
              </div>

              <table className="w-full text-left border-collapse border border-slate-800 text-[10.5px] print:text-[7.5pt]">
                <thead>
                  <tr className="bg-slate-100 font-bold text-slate-900 border-b-2 border-slate-800">
                    <th className="border border-slate-700 py-2 px-1.5 text-center w-8">No</th>
                    <th className="border border-slate-700 py-2 px-2">Tanggal &amp; Waktu</th>
                    <th className="border border-slate-700 py-2 px-2">Kategori &amp; Kegiatan</th>
                    <th className="border border-slate-700 py-2 px-2">Uraian Pelaksanaan</th>
                    <th className="border border-slate-700 py-2 px-2">Hasil / Output</th>
                    <th className="border border-slate-700 py-2 px-1.5 text-center">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredKerjaRows.map((k, idx) => (
                    <tr key={k.id} className="border-b border-slate-400">
                      <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-700 py-1.5 px-2 font-mono whitespace-nowrap">
                        <div className="font-bold">{k.tanggal}</div>
                        <div className="text-[9.5px] text-slate-600">{k.startTime} - {k.endTime} ({k.durationMinutes}m)</div>
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2">
                        <div className="font-bold text-slate-900">{k.judulKegiatan}</div>
                        <div className="text-[9.5px] text-slate-600">{k.kategori}</div>
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2">{k.uraian}</td>
                      <td className="border border-slate-700 py-1.5 px-2">{k.hasilOutput}</td>
                      <td className="border border-slate-700 py-1.5 px-1.5 text-center font-semibold">{k.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Dual Pengesahan Signature Block */}
          <div className="slip-signatures grid grid-cols-2 gap-8 pt-6 mt-4 border-t border-slate-400 text-center text-xs">
            <div>
              <div>Mengetahui &amp; Mengesahkan,</div>
              <div className="font-bold">Kepala SMA NU Kaplongan</div>
              <div className="h-16"></div>
              <div className="font-black underline uppercase">{schoolInfo?.principalName || 'Drs. H. Toufik Zaenal Mustofa, M.Pd.I'}</div>
              <div className="text-[10px]">NIP. {schoolInfo?.principalNip || '-'}</div>
            </div>
            <div>
              <div>Kaplongan, {tanggalCetak}</div>
              <div className="font-bold">Bendahara Sekolah</div>
              <div className="h-16"></div>
              <div className="font-black underline uppercase">{bendaharaIdentity.name}</div>
              <div className="text-[10px]">NIP. {bendaharaIdentity.nip}</div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==================== MAIN VIEW ====================
  return (
    <div className="flex flex-col gap-5">
      {/* 1. SUB-TAB SWITCHER (JURNAL KAS BKU vs JURNAL KERJA HARIAN BENDAHARA) */}
      <div className="p-2 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setActiveTab('kas')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'kas'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-base">account_balance</span>
            <span>Jurnal Kas &amp; Buku Kas Umum (BKU)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('harian')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
              activeTab === 'harian'
                ? 'bg-primary text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <span className="material-symbols-outlined text-base">edit_calendar</span>
            <span>Jurnal Kerja Harian Bendahara</span>
          </button>
        </div>

        <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold px-2 flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
          <span>Terhubung otomatis ke Kasir SPP &amp; Slip Honor Guru</span>
        </div>
      </div>

      {/* 2. SUMMARY CARDS */}
      {activeTab === 'kas' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Kas Masuk (Debit)</span>
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1.5">
              {formatRupiah(kasMetrics.totalMasuk)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Termasuk {transaksiList.length} kwitansi SPP &amp; BOS
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Kas Keluar (Kredit)</span>
            <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-1.5">
              {formatRupiah(kasMetrics.totalKeluar)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Termasuk {paidHonorKasRows.length} pembayaran honor guru
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Saldo Kas Berjalan</span>
            <div className={`text-2xl font-black mt-1.5 ${kasMetrics.saldoAkhir >= 0 ? 'text-primary dark:text-sky-400' : 'text-rose-600'}`}>
              {formatRupiah(kasMetrics.saldoAkhir)}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Selisih bersih mutasi kas sekolah
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Baris Jurnal</span>
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5">
              {kasMetrics.totalTransaksi} Entri
            </div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
              Siap cetak BKU format A4 resmi
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Jam Kerja Bendahara</span>
            <div className="text-2xl font-black text-primary dark:text-sky-400 mt-1.5">{kerjaMetrics.totalHours} Jam</div>
            <div className="text-xs text-slate-500 mt-1">Akumulasi log tugas keuangan</div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Jumlah Aktivitas Tercatat</span>
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100 mt-1.5">{kerjaMetrics.totalActivities} Kegiatan</div>
            <div className="text-xs text-slate-500 mt-1">{kerjaMetrics.completedCount} berstatus Selesai</div>
          </div>

          <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Bendahara Pelaksana</span>
              {onUpdateHonorSettings && (
                <button
                  type="button"
                  onClick={openBendaharaModal}
                  className="text-[11px] font-bold text-primary hover:underline cursor-pointer"
                >
                  Ubah Nama
                </button>
              )}
            </div>
            <div className="text-base font-black text-emerald-700 dark:text-emerald-400 mt-2 truncate">
              {bendaharaIdentity.name}
            </div>
            <div className="text-xs text-slate-500 mt-1">NIP. {bendaharaIdentity.nip} • Disahkan Kepala Sekolah</div>
          </div>
        </div>
      )}

      {/* 3. MAIN CONTENT CARD */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs space-y-4">
        {/* Top Action Toolbar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex-1 flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={activeTab === 'kas' ? 'Cari uraian transaksi, no bukti, atau kategori...' : 'Cari judul kegiatan atau uraian kerja...'}
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <select
              value={filterBulan}
              onChange={(e) => setFilterBulan(e.target.value)}
              className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <option value="ALL">Semua Bulan</option>
              {availableMonths.map(m => (
                <option key={m} value={m}>Bulan {m}</option>
              ))}
            </select>

            {activeTab === 'kas' && (
              <select
                value={filterJenis}
                onChange={(e) => setFilterJenis(e.target.value as any)}
                className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                <option value="ALL">Semua Mutasi</option>
                <option value="Pemasukan">Pemasukan (Debit)</option>
                <option value="Pengeluaran">Pengeluaran (Kredit)</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            {onUpdateHonorSettings && (
              <button
                type="button"
                onClick={openBendaharaModal}
                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  bendaharaIdentity.isDefaultPlaceholder
                    ? 'bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                    : 'bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
                title="Atur Nama & NIP Bendahara Sekolah"
              >
                <span className="material-symbols-outlined text-sm text-primary">badge</span>
                <span>
                  {bendaharaIdentity.isDefaultPlaceholder
                    ? 'Atur Nama Bendahara'
                    : `Bendahara: ${bendaharaIdentity.name}`}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>Ekspor CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPrintPreview(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>{activeTab === 'kas' ? 'Cetak BKU A4' : 'Cetak Jurnal A4'}</span>
            </button>

            {activeTab === 'kas' ? (
              <button
                type="button"
                onClick={() => openNewKasModal('Pengeluaran')}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">add_card</span>
                <span>+ Catat Transaksi Kas</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleGenerateRoutineBendahara}
                  className="px-3 py-2 rounded-xl bg-surface-container-low dark:bg-slate-800 hover:bg-surface-container text-primary dark:text-sky-400 border border-slate-200 dark:border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  title="Buat 4 agenda kerja rutin Bendahara hari ini secara otomatis"
                >
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  <span>Generate Rutin</span>
                </button>
                <button
                  type="button"
                  onClick={openNewKerjaModal}
                  className="px-3.5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">post_add</span>
                  <span>+ Tambah Kegiatan</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Tab 1 Table: Jurnal Kas & BKU */}
        {activeTab === 'kas' ? (
          filteredCashRows.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
              <span className="material-symbols-outlined text-4xl text-slate-400">menu_book</span>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Jurnal Kas Belum Memiliki Catatan Mutasi</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Pembayaran SPP siswa &amp; honor guru yang sudah dibayar akan otomatis masuk ke sini. Anda juga dapat mencatat Dana BOS, Belanja ATK, atau transaksi kas sekolah secara manual.
              </p>
              <button
                type="button"
                onClick={() => openNewKasModal('Pemasukan')}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">add</span>
                <span>Catat Saldo / Pemasukan Pertama</span>
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
                    <th className="py-3 px-2.5 text-center w-10">No</th>
                    <th className="py-3 px-3">Tanggal</th>
                    <th className="py-3 px-3">No. Bukti &amp; Sumber</th>
                    <th className="py-3 px-3">Pos Anggaran</th>
                    <th className="py-3 px-3">Uraian Transaksi</th>
                    <th className="py-3 px-3 text-right text-emerald-700 dark:text-emerald-400">Masuk (Debit)</th>
                    <th className="py-3 px-3 text-right text-rose-700 dark:text-rose-400">Keluar (Kredit)</th>
                    <th className="py-3 px-3 text-right">Saldo Kas</th>
                    <th className="py-3 px-2.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredCashRows.map((row, idx) => (
                    <tr key={row.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-mono whitespace-nowrap">{row.tanggal}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-mono font-bold text-slate-800 dark:text-slate-200">{row.nomorBukti}</div>
                        <span className={`inline-block mt-0.5 px-1.5 py-0.2 rounded text-[10px] font-bold ${
                          row.sumber === 'Auto • Kasir SPP'
                            ? 'bg-emerald-100 text-emerald-800'
                            : row.sumber === 'Auto • Slip Honor'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-sky-100 text-sky-800'
                        }`}>
                          {row.sumber}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-300">{row.kategori}</td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-900 dark:text-slate-100 font-medium">{row.uraian}</div>
                        <div className="text-[10px] text-slate-500">{row.metode}</div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                        {row.debit > 0 ? formatRupiah(row.debit) : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-rose-600 dark:text-rose-400 whitespace-nowrap">
                        {row.kredit > 0 ? formatRupiah(row.kredit) : '-'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-black text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {formatRupiah(row.saldoBerjalan)}
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        {row.rawManual ? (
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditKasModal(row.rawManual!)}
                              className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-primary dark:text-sky-400 cursor-pointer"
                              title="Edit Transaksi"
                            >
                              <span className="material-symbols-outlined text-sm">edit</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteKas(row.rawManual!)}
                              className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 cursor-pointer"
                              title="Hapus Transaksi"
                            >
                              <span className="material-symbols-outlined text-sm">delete</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[10px] text-slate-400 italic">Sinkron</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          /* Tab 2 Table: Jurnal Kerja Harian Bendahara */
          filteredKerjaRows.length === 0 ? (
            <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2.5">
              <span className="material-symbols-outlined text-4xl text-slate-400">edit_calendar</span>
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Jurnal Kerja Harian Bendahara Masih Kosong</h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                Catat aktivitas administrasi keuangan harian Anda atau gunakan tombol <b>Generate Rutin</b> untuk mengisi paket tugas Bendahara Sekolah hari ini.
              </p>
              <div className="flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={handleGenerateRoutineBendahara}
                  className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary border border-slate-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">auto_awesome</span>
                  <span>Generate Rutin Hari Ini</span>
                </button>
                <button
                  type="button"
                  onClick={openNewKerjaModal}
                  className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">post_add</span>
                  <span>+ Tambah Kegiatan</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
                    <th className="py-3 px-2.5 text-center w-10">No</th>
                    <th className="py-3 px-3">Tanggal &amp; Jam</th>
                    <th className="py-3 px-3">Kategori &amp; Kegiatan</th>
                    <th className="py-3 px-3">Uraian Pelaksanaan</th>
                    <th className="py-3 px-3">Hasil / Output</th>
                    <th className="py-3 px-3 text-center">Status</th>
                    <th className="py-3 px-2.5 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {filteredKerjaRows.map((k, idx) => (
                    <tr key={k.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-500">{idx + 1}</td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-bold text-slate-900 dark:text-slate-100">{k.tanggal}</div>
                        <div className="text-[11px] text-slate-500">{k.startTime} - {k.endTime} ({k.durationMinutes}m)</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span className="inline-block px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-sky-300 font-bold text-[10px] mb-1">
                          {k.kategori}
                        </span>
                        <div className="font-bold text-slate-900 dark:text-slate-100">{k.judulKegiatan}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 max-w-xs">{k.uraian}</td>
                      <td className="py-2.5 px-3 text-emerald-700 dark:text-emerald-400 font-medium max-w-xs">{k.hasilOutput}</td>
                      <td className="py-2.5 px-3 text-center">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          k.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {k.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditKerjaModal(k)}
                            className="p-1 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-primary dark:text-sky-400 cursor-pointer"
                            title="Edit Kegiatan"
                          >
                            <span className="material-symbols-outlined text-sm">edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteKerja(k)}
                            className="p-1 rounded hover:bg-rose-100 dark:hover:bg-rose-950/60 text-rose-700 cursor-pointer"
                            title="Hapus Kegiatan"
                          >
                            <span className="material-symbols-outlined text-sm">delete</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* 4. MODAL: INPUT / EDIT TRANSAKSI JURNAL KAS */}
      {isKasModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsKasModalOpen(false)}
        >
          <div
            className="bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                {editingKas ? 'Edit Transaksi Jurnal Kas' : 'Catat Transaksi Jurnal Kas Bendahara'}
              </h3>
              <button
                type="button"
                onClick={() => setIsKasModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveKas} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                {(['Pemasukan', 'Pengeluaran'] as const).map(j => (
                  <button
                    key={j}
                    type="button"
                    onClick={() =>
                      setKasForm({
                        ...kasForm,
                        jenis: j,
                        kategori: j === 'Pemasukan' ? KATEGORI_JURNAL_KAS_MASUK[1] : KATEGORI_JURNAL_KAS_KELUAR[1],
                        nomorBukti: kasForm.nomorBukti.replace(/^(BKM|BKK)/, j === 'Pemasukan' ? 'BKM' : 'BKK')
                      })
                    }
                    className={`p-2.5 rounded-xl font-bold border transition-all cursor-pointer ${
                      kasForm.jenis === j
                        ? j === 'Pemasukan'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : 'bg-rose-600 text-white border-rose-700'
                        : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {j} ({j === 'Pemasukan' ? 'Debit' : 'Kredit'})
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={kasForm.tanggal}
                    onChange={(e) => setKasForm({ ...kasForm, tanggal: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">No. Bukti</label>
                  <input
                    type="text"
                    required
                    value={kasForm.nomorBukti}
                    onChange={(e) => setKasForm({ ...kasForm, nomorBukti: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Pos / Kategori Anggaran</label>
                <select
                  value={kasForm.kategori}
                  onChange={(e) => setKasForm({ ...kasForm, kategori: e.target.value })}
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  {(kasForm.jenis === 'Pemasukan' ? KATEGORI_JURNAL_KAS_MASUK : KATEGORI_JURNAL_KAS_KELUAR).map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold block mb-1">Uraian Transaksi</label>
                <input
                  type="text"
                  required
                  value={kasForm.uraian}
                  onChange={(e) => setKasForm({ ...kasForm, uraian: e.target.value })}
                  placeholder="Contoh: Pencairan Dana BOS Tahap II / Belanja Kertas A4 & Tinta Printer"
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Nominal (Rp)</label>
                  <input
                    type="number"
                    required
                    min={1000}
                    step={500}
                    value={kasForm.nominal}
                    onChange={(e) => setKasForm({ ...kasForm, nominal: Number(e.target.value) })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Sumber / Rekening</label>
                  <select
                    value={kasForm.metode}
                    onChange={(e) => setKasForm({ ...kasForm, metode: e.target.value as any })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Tunai Kas">Tunai Kas</option>
                    <option value="Rekening Bank BNI">Rekening Bank BNI</option>
                    <option value="Rekening BOS">Rekening BOS</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsKasModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Transaksi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: INPUT / EDIT JURNAL KERJA HARIAN BENDAHARA */}
      {isKerjaModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsKerjaModalOpen(false)}
        >
          <div
            className="bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 rounded-3xl shadow-2xl max-w-lg w-full p-6 space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                {editingKerja ? 'Edit Kegiatan Harian Bendahara' : 'Tambah Kegiatan Kerja Bendahara'}
              </h3>
              <button
                type="button"
                onClick={() => setIsKerjaModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveKerja} className="space-y-3 text-xs">
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold block mb-1">Tanggal</label>
                  <input
                    type="date"
                    required
                    value={kerjaForm.tanggal}
                    onChange={(e) => setKerjaForm({ ...kerjaForm, tanggal: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Mulai</label>
                  <input
                    type="time"
                    required
                    value={kerjaForm.startTime}
                    onChange={(e) => setKerjaForm({ ...kerjaForm, startTime: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Selesai</label>
                  <input
                    type="time"
                    required
                    value={kerjaForm.endTime}
                    onChange={(e) => setKerjaForm({ ...kerjaForm, endTime: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Kategori Tugas Bendahara</label>
                <select
                  value={kerjaForm.kategori}
                  onChange={(e) => setKerjaForm({ ...kerjaForm, kategori: e.target.value })}
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                >
                  {KATEGORI_KERJA_BENDAHARA.map(c => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-bold block mb-1">Judul Kegiatan</label>
                <input
                  type="text"
                  required
                  value={kerjaForm.judulKegiatan}
                  onChange={(e) => setKerjaForm({ ...kerjaForm, judulKegiatan: e.target.value })}
                  placeholder="Contoh: Penyusunan SPJ BOS & Verifikasi Slip Honor Guru"
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">Uraian Pelaksanaan</label>
                <textarea
                  rows={2}
                  required
                  value={kerjaForm.uraian}
                  onChange={(e) => setKerjaForm({ ...kerjaForm, uraian: e.target.value })}
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="font-bold block mb-1">Hasil / Output</label>
                  <input
                    type="text"
                    required
                    value={kerjaForm.hasilOutput}
                    onChange={(e) => setKerjaForm({ ...kerjaForm, hasilOutput: e.target.value })}
                    placeholder="Contoh: Berkas SPJ lengkap dan terverifikasi"
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Status</label>
                  <select
                    value={kerjaForm.status}
                    onChange={(e) => setKerjaForm({ ...kerjaForm, status: e.target.value as any })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  >
                    <option value="Selesai">Selesai</option>
                    <option value="Dalam Proses">Dalam Proses</option>
                  </select>
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsKerjaModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Kegiatan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {bendaharaModalNode}
    </div>
  );
};
