import React, { useState, useMemo, useEffect } from 'react';
import {
  MOCK_GTK_LIST,
  MOCK_SISWA_LIST,
  MOCK_ROMBEL_LIST,
  DEFAULT_MAPEL_LIST,
  STANDARD_MAPEL_OPTIONS,
  buildStandardMapelList,
  isDateLikeText,
  isFooterRowName,
  isReligionText,
  normalizeStatusKepegawaian,
  isValidRombelName,
  isBogusWaliKelas,
  GTKItem,
  SiswaItem,
  RombelItem,
  MapelItem
} from '../../data/modulesData';
import { SchoolInfo } from '../../types';
import { GtkFormModal } from './master/GtkFormModal';
import { SiswaFormModal } from './master/SiswaFormModal';
import { BulkImportModal } from './master/BulkImportModal';
import { DetailViewModal } from './master/DetailViewModal';
import { RombelFormModal } from './master/RombelFormModal';
import { RombelSiswaModal } from './master/RombelSiswaModal';
import { RombelJadwalModal } from './master/RombelJadwalModal';
import { MapelFormModal } from './master/MapelFormModal';
import { MapelJpAdjustModal } from './master/MapelJpAdjustModal';
import { reconcileSiswaAndRombel } from '../../utils/dataSyncEngine';
import { sanitizeCsvCell } from '../../utils/security';

export interface MasterDataViewProps {
  subType: 'data-gtk' | 'data-peserta-didik' | 'data-rombel' | 'mata-pelajaran-dan-kurikulum';
  schoolInfo?: SchoolInfo;
  onShowToast: (msg: string) => void;
  onNavigateToJurnal?: () => void;
  onNavigateToAiSimulator?: () => void;
  onSyncAllData?: () => Promise<void> | void;
  isCloudSyncing?: boolean;
  gtkList?: GTKItem[];
  setGtkList?: React.Dispatch<React.SetStateAction<GTKItem[]>>;
  siswaList?: SiswaItem[];
  setSiswaList?: React.Dispatch<React.SetStateAction<SiswaItem[]>>;
  rombelList?: RombelItem[];
  setRombelList?: React.Dispatch<React.SetStateAction<RombelItem[]>>;
  mapelList?: MapelItem[];
  setMapelList?: React.Dispatch<React.SetStateAction<MapelItem[]>>;
}

export const MasterDataView: React.FC<MasterDataViewProps> = ({
  subType,
  onShowToast,
  onNavigateToAiSimulator,
  onSyncAllData,
  isCloudSyncing = false,
  gtkList: propGtkList,
  setGtkList: propSetGtkList,
  siswaList: propSiswaList,
  setSiswaList: propSetSiswaList,
  rombelList: propRombelList,
  setRombelList: propSetRombelList,
  mapelList: propMapelList,
  setMapelList: propSetMapelList
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('ALL');

  // Master data in state with localStorage persistence (fallback if props not passed)
  const [internalGtkList, setInternalGtkList] = useState<GTKItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_gtk');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return MOCK_GTK_LIST;
  });
  const gtkList = propGtkList ?? internalGtkList;
  const setGtkList = propSetGtkList ?? setInternalGtkList;

  const [internalSiswaList, setInternalSiswaList] = useState<SiswaItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_siswa');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) {
      console.error(e);
    }
    return MOCK_SISWA_LIST;
  });
  const siswaList = propSiswaList ?? internalSiswaList;
  const setSiswaList = propSetSiswaList ?? setInternalSiswaList;

  const [internalRombelList, setInternalRombelList] = useState<RombelItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_rombel');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return MOCK_ROMBEL_LIST;
  });
  const rombelList = propRombelList ?? internalRombelList;
  const setRombelList = propSetRombelList ?? setInternalRombelList;

  const [internalMapelList, setInternalMapelList] = useState<MapelItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_mapel');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_MAPEL_LIST;
  });
  const mapelList = propMapelList ?? internalMapelList;
  const setMapelList = propSetMapelList ?? setInternalMapelList;

  // Modals state
  const [isGtkModalOpen, setIsGtkModalOpen] = useState(false);
  const [editingGtk, setEditingGtk] = useState<GTKItem | null>(null);

  const [isSiswaModalOpen, setIsSiswaModalOpen] = useState(false);
  const [editingSiswa, setEditingSiswa] = useState<SiswaItem | null>(null);
  const [isDeleteAllSiswaModalOpen, setIsDeleteAllSiswaModalOpen] = useState(false);

  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [importType, setImportType] = useState<'gtk' | 'siswa'>('gtk');

  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [detailType, setDetailType] = useState<'gtk' | 'siswa'>('gtk');
  const [detailData, setDetailData] = useState<any>(null);

  // Rombel Modals state
  const [isRombelModalOpen, setIsRombelModalOpen] = useState(false);
  const [editingRombel, setEditingRombel] = useState<RombelItem | null>(null);
  const [isRombelSiswaModalOpen, setIsRombelSiswaModalOpen] = useState(false);
  const [activeRombelForSiswa, setActiveRombelForSiswa] = useState<RombelItem | null>(null);
  const [isRombelJadwalModalOpen, setIsRombelJadwalModalOpen] = useState(false);
  const [activeRombelForJadwal, setActiveRombelForJadwal] = useState<RombelItem | null>(null);

  // Mapel Modals state
  const [isMapelModalOpen, setIsMapelModalOpen] = useState(false);
  const [editingMapel, setEditingMapel] = useState<MapelItem | null>(null);
  const [isMapelJpAdjustModalOpen, setIsMapelJpAdjustModalOpen] = useState(false);

  // Synchronize state changes to localStorage
  useEffect(() => {
    localStorage.setItem('sim_ops_master_gtk', JSON.stringify(gtkList));
  }, [gtkList]);

  useEffect(() => {
    localStorage.setItem('sim_ops_master_siswa', JSON.stringify(siswaList));
  }, [siswaList]);

  useEffect(() => {
    localStorage.setItem('sim_ops_master_rombel', JSON.stringify(rombelList));
  }, [rombelList]);

  useEffect(() => {
    localStorage.setItem('sim_ops_master_mapel', JSON.stringify(mapelList));
  }, [mapelList]);

  const renderSyncAllButton = (tooltip: string) =>
    onSyncAllData ? (
      <button
        type="button"
        onClick={() => onSyncAllData()}
        disabled={isCloudSyncing}
        className="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5 border border-emerald-200 dark:border-emerald-800/60 transition-colors disabled:opacity-60"
        title={tooltip}
      >
        <span className={`material-symbols-outlined text-base ${isCloudSyncing ? 'animate-spin' : ''}`}>sync</span>
        <span>{isCloudSyncing ? 'Menyinkronkan...' : 'Sinkronkan Semua Data'}</span>
      </button>
    ) : null;

  // Export to CSV helper (dengan proteksi formula injection)
  const exportToCSV = (headers: string[], rows: (string | number)[][], filename: string) => {
    const csvContent = "\uFEFF" + [
      headers.map(h => `"${sanitizeCsvCell(h)}"`).join(","),
      ...rows.map(row => row.map(val => `"${sanitizeCsvCell(val)}"`).join(","))
    ].join("\r\n");

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Rekonsiliasi Siswa <-> Rombel agar populasi & wali kelas selalu serasi
  const applyReconciledSiswaRombel = (nextSiswa: SiswaItem[], nextRombel: RombelItem[]) => {
    const reconciled = reconcileSiswaAndRombel(nextSiswa, nextRombel);
    setSiswaList(reconciled.siswaList);
    setRombelList(reconciled.rombelList);
  };

  // GTK Handlers
  const handleSaveGtk = (newGtk: GTKItem) => {
    const tm = Number(newGtk.jtmTatapMuka) || 0;
    const tt = Number(newGtk.jtmTugasTambahan) || 0;
    const normalizedGtk: GTKItem = {
      ...newGtk,
      jtmTatapMuka: tm,
      jtmTugasTambahan: tt,
      totalJtm: tm + tt,
      statusInfoGtk: newGtk.jenisPtk === 'Tenaga Kependidikan' || tm + tt >= 24 ? 'Valid' : 'Belum Valid'
    };
    setGtkList(prev => {
      const exists = prev.some(g => g.id === normalizedGtk.id);
      if (exists) {
        return prev.map(g => g.id === normalizedGtk.id ? normalizedGtk : g);
      }
      return [normalizedGtk, ...prev];
    });
    onShowToast(`Data GTK "${normalizedGtk.nama}" berhasil disimpan & diselaraskan!`);
  };

  const handleDeleteGtk = (id: string) => {
    setGtkList(prev => prev.filter(g => g.id !== id));
    onShowToast('Data GTK berhasil dihapus.');
  };

  const handleImportGtk = (items: GTKItem[], replace: boolean) => {
    const normalized = items.map(g => {
      const tm = Number(g.jtmTatapMuka) || 0;
      const tt = Number(g.jtmTugasTambahan) || 0;
      return {
        ...g,
        jtmTatapMuka: tm,
        jtmTugasTambahan: tt,
        totalJtm: tm + tt,
        statusInfoGtk: (g.jenisPtk === 'Tenaga Kependidikan' || tm + tt >= 24 ? 'Valid' : 'Belum Valid') as GTKItem['statusInfoGtk']
      };
    });
    if (replace) {
      setGtkList(normalized);
      onShowToast(`Berhasil mengganti data master dengan ${normalized.length} GTK baru.`);
    } else {
      setGtkList(prev => [...normalized, ...prev]);
      onShowToast(`Berhasil menambahkan ${normalized.length} GTK ke data master.`);
    }
  };

  const handleExportGtk = () => {
    const headers = ['Nama Lengkap', 'NIP/NUPTK', 'Jenis PTK', 'Status Kepegawaian', 'Mata Pelajaran', 'JTM Tatap Muka', 'JTM Tugas Tambahan', 'Total JTM', 'Status Info GTK', 'Sertifikasi', 'No Telepon'];
    const rows = gtkList.map(g => [
      g.nama,
      g.nipNuptk,
      g.jenisPtk,
      g.statusKepegawaian,
      g.mapelUtama,
      g.jtmTatapMuka,
      g.jtmTugasTambahan,
      g.totalJtm,
      g.statusInfoGtk,
      g.sertifikasi,
      g.telepon || '-'
    ]);
    exportToCSV(headers, rows, `Data_Master_GTK_SMA_NU_Kaplongan_${new Date().toISOString().slice(0, 10)}.csv`);
    onShowToast(`Berhasil mengekspor ${gtkList.length} data GTK ke file CSV Excel!`);
  };

  // Siswa Handlers (otomatis memperbarui jumlah siswa L/P/Total & Wali Kelas di Master Rombel)
  const handleSaveSiswa = (newSiswa: SiswaItem) => {
    const exists = siswaList.some(s => s.id === newSiswa.id);
    const nextSiswa = exists
      ? siswaList.map(s => s.id === newSiswa.id ? newSiswa : s)
      : [newSiswa, ...siswaList];
    applyReconciledSiswaRombel(nextSiswa, rombelList);
    onShowToast(`Data siswa "${newSiswa.nama}" berhasil disimpan & disinkronkan ke Rombel!`);
  };

  const handleDeleteSiswa = (id: string) => {
    const nextSiswa = siswaList.filter(s => s.id !== id);
    applyReconciledSiswaRombel(nextSiswa, rombelList);
    onShowToast('Data siswa dihapus & populasi Rombel diperbarui.');
  };

  const handleDeleteAllSiswa = () => {
    const count = siswaList.length;
    applyReconciledSiswaRombel([], rombelList);
    localStorage.setItem('sim_ops_master_siswa', '[]');
    setIsDeleteAllSiswaModalOpen(false);
    onShowToast(`Seluruh ${count} data peserta didik dihapus & populasi Rombel dinolkan!`);
  };

  const handleImportSiswa = (items: SiswaItem[], replace: boolean) => {
    const nextSiswa = replace ? items : [...items, ...siswaList];
    applyReconciledSiswaRombel(nextSiswa, rombelList);
    onShowToast(
      replace
        ? `Berhasil mengganti data master dengan ${items.length} siswa baru & menyelaraskan Rombel.`
        : `Berhasil menambahkan ${items.length} siswa & menyelaraskan populasi Rombel.`
    );
  };

  const handleExportSiswa = () => {
    const headers = ['Nama Siswa', 'NISN', 'NIPD', 'Rombel', 'Jenis Kelamin', 'Status Dukcapil (NIK)', 'Status Bantuan PIP', 'Nominal PIP', 'Wali Kelas'];
    const rows = siswaList.map(s => [
      s.nama,
      s.nisn,
      s.nipd,
      s.rombel,
      s.jenisKelamin,
      s.nikStatus,
      s.pipStatus,
      s.nominalPip || 0,
      s.waliKelas
    ]);
    exportToCSV(headers, rows, `Data_Master_Siswa_SMA_NU_Kaplongan_${new Date().toISOString().slice(0, 10)}.csv`);
    onShowToast(`Berhasil mengekspor ${siswaList.length} data Siswa ke file CSV Excel!`);
  };

  // Rombel Handlers (otomatis menyelaraskan Wali Kelas ke data Siswa & menghitung populasi)
  const handleSaveRombel = (newRombel: RombelItem) => {
    const exists = rombelList.some(r => r.id === newRombel.id);
    const nextRombel = exists
      ? rombelList.map(r => r.id === newRombel.id ? newRombel : r)
      : [newRombel, ...rombelList];
    applyReconciledSiswaRombel(siswaList, nextRombel);
    onShowToast(`Rombel "${newRombel.namaRombel}" berhasil disimpan & disinkronkan!`);
  };

  const handleDeleteRombel = (id: string) => {
    const nextRombel = rombelList.filter(r => r.id !== id);
    applyReconciledSiswaRombel(siswaList, nextRombel);
    onShowToast('Rombongan belajar berhasil dihapus.');
  };

  const rombelIssueStats = useMemo(() => {
    const invalidRombels = rombelList.filter((r) => !isValidRombelName(r.namaRombel));
    const bogusWaliRombels = rombelList.filter(
      (r) => isValidRombelName(r.namaRombel) && isBogusWaliKelas(r.waliKelas) && (r.waliKelas || '').trim() !== 'Belum Diatur'
    );
    const affectedSiswaCount = siswaList.filter((s) => !isValidRombelName(s.rombel)).length;
    return {
      invalidRombels,
      bogusWaliRombels,
      affectedSiswaCount,
      totalIssues: invalidRombels.length + bogusWaliRombels.length
    };
  }, [rombelList, siswaList]);

  const handleCleanupInvalidRombels = () => {
    const { invalidRombels, bogusWaliRombels, affectedSiswaCount } = rombelIssueStats;
    if (invalidRombels.length === 0 && bogusWaliRombels.length === 0) return;
    const ok = window.confirm(
      `Rapikan Data Rombel?\n` +
      `- Hapus ${invalidRombels.length} rombel tidak valid (${invalidRombels.map((r) => r.namaRombel).join(', ') || '-'}).\n` +
      `- Bersihkan ${bogusWaliRombels.length} nama Wali Kelas tidak valid (mis. "Agama"/"Islam") menjadi "Belum Diatur".\n\n` +
      `Data ${siswaList.length} siswa TIDAK akan dihapus.` +
      (affectedSiswaCount > 0 ? ` Catatan: ${affectedSiswaCount} siswa saat ini masih memiliki kolom rombel bernilai "L"/"P" dari import lama sehingga perlu disesuaikan di menu Data Peserta Didik.` : '')
    );
    if (!ok) return;

    const cleanedRombels = rombelList
      .filter((r) => isValidRombelName(r.namaRombel))
      .map((r) => ({
        ...r,
        waliKelas: isBogusWaliKelas(r.waliKelas) ? 'Belum Diatur' : r.waliKelas
      }));
    applyReconciledSiswaRombel(siswaList, cleanedRombels);
    onShowToast(
      `Berhasil menghapus ${invalidRombels.length} rombel invalid & merapikan ${bogusWaliRombels.length} wali kelas!`
    );
  };

  const handleExportRombel = () => {
    const headers = ['Nama Rombel', 'Tingkat', 'Kurikulum', 'Ruangan', 'Wali Kelas', 'Siswa Laki-laki', 'Siswa Perempuan', 'Total Siswa'];
    const rows = rombelList.map(r => [
      r.namaRombel,
      r.tingkat,
      r.kurikulum,
      r.ruang,
      r.waliKelas,
      r.jumlahSiswaL,
      r.jumlahSiswaP,
      r.totalSiswa
    ]);
    exportToCSV(headers, rows, `Data_Rombel_SMA_NU_Kaplongan_${new Date().toISOString().slice(0, 10)}.csv`);
    onShowToast(`Berhasil mengekspor ${rombelList.length} data Rombel ke file CSV Excel!`);
  };

  // Mapel Handlers
  const handleSaveMapel = (newMapel: MapelItem) => {
    setMapelList(prev => {
      const exists = prev.some(m => m.id === newMapel.id);
      if (exists) {
        return prev.map(m => m.id === newMapel.id ? newMapel : m);
      }
      return [newMapel, ...prev];
    });
    onShowToast(`Mata pelajaran "${newMapel.namaMapel}" berhasil disimpan!`);
  };

  const handleDeleteMapel = (id: string) => {
    setMapelList(prev => prev.filter(m => m.id !== id));
    onShowToast('Mata pelajaran berhasil dihapus.');
  };

  const handleSaveAllMapel = (updated: MapelItem[]) => {
    setMapelList(updated);
    onShowToast('Alokasi beban JP kurikulum berhasil diperbarui!');
  };

  const mapelSelectOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    [...mapelList.map((m) => m.namaMapel), ...STANDARD_MAPEL_OPTIONS].forEach((raw) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push(clean);
      }
    });
    return options;
  }, [mapelList]);

  const importedGtkIssueStats = useMemo(() => {
    let footerRows = 0;
    let shiftedRows = 0;
    const flaggedNames: string[] = [];
    gtkList.forEach((g) => {
      if (isFooterRowName(g.nama)) {
        footerRows++;
        flaggedNames.push(`${g.nama} (baris total)`);
        return;
      }
      const issues: string[] = [];
      if (/^[LP]$/i.test((g.jenisPtk || '').trim())) issues.push('JK di Jenis PTK');
      if (isDateLikeText(g.mapelUtama)) issues.push('tanggal di Mapel');
      if ((Number(g.jtmTatapMuka) || 0) > 100) issues.push('NIP di JTM');
      if ((Number(g.jumlahRombel) || 0) > 100) issues.push('jumlah rombel tidak valid');
      if (normalizeStatusKepegawaian(g.tugasTambahan)) issues.push('status di Tugas Tambahan');
      if (isReligionText(g.telepon)) issues.push('agama di HP');
      if (issues.length > 0) {
        shiftedRows++;
        flaggedNames.push(`${g.nama} (${issues.join(', ')})`);
      }
    });
    return { footerRows, shiftedRows, totalIssues: footerRows + shiftedRows, flaggedNames };
  }, [gtkList]);

  const handleInlineMapelChange = (gtkId: string, nextMapel: string) => {
    const target = gtkList.find((g) => g.id === gtkId);
    setGtkList((prev) =>
      prev.map((g) => (g.id === gtkId ? { ...g, mapelUtama: nextMapel || 'Belum Diatur' } : g))
    );
    if (target) {
      onShowToast(`Mapel "${target.nama}" diperbarui ke ${nextMapel || 'Belum Diatur'}.`);
    }
  };

  const handleCleanupImportedGtk = () => {
    const { footerRows, shiftedRows } = importedGtkIssueStats;
    if (footerRows === 0 && shiftedRows === 0) return;

    const ok = window.confirm(
      `Rapikan hasil import GTK?\n` +
      `- Hapus ${footerRows} baris footer (TOTAL/JUMLAH).\n` +
      `- Rapikan ${shiftedRows} baris kolom bergeser (L/P → Guru Mapel, tanggal di Mapel → Belum Diatur, status di Tugas Tambahan → Status Kepegawaian, agama di HP → '-', NIP di JTM → 0).\n\n` +
      `Mata pelajaran guru tidak akan ditebak otomatis — silakan pilih sendiri setelah dirapikan.`
    );
    if (!ok) return;

    let invalidNipCount = 0;
    const cleaned = gtkList
      .filter((g) => !isFooterRowName(g.nama))
      .map((g) => {
        const nextJenis = /^[LP]$/i.test((g.jenisPtk || '').trim()) ? 'Guru Mapel' : g.jenisPtk;
        const shiftedStatus = normalizeStatusKepegawaian(g.tugasTambahan);
        const nextStatus = shiftedStatus || g.statusKepegawaian;
        const nextTugas = shiftedStatus ? 'Tidak Ada' : g.tugasTambahan;
        const nextTugasId = shiftedStatus ? 'none' : g.tugasTambahanId;
        const nextJtmTugas = shiftedStatus ? 0 : (Number(g.jtmTugasTambahan) || 0);
        const nextMapel = isDateLikeText(g.mapelUtama) ? 'Belum Diatur' : g.mapelUtama;
        const nextTelepon = isReligionText(g.telepon) ? '-' : g.telepon;

        let nextJtmTm = Number(g.jtmTatapMuka) || 0;
        let nextNip = g.nipNuptk;
        let nextJumlahRombel = Number(g.jumlahRombel) || 0;
        if (nextJtmTm > 100) {
          invalidNipCount++;
          nextJtmTm = 0;
          if (!nextNip || nextNip === '-') {
            nextNip = 'Perlu Input Ulang NIP';
          }
        }
        if (nextJumlahRombel > 100 || (Number(g.jtmTatapMuka) || 0) > 100) {
          nextJumlahRombel = nextJtmTm > 0 ? Math.ceil(nextJtmTm / (Number(g.jpPerRombel) || 3)) : 0;
        }
        const total = nextJtmTm + nextJtmTugas;
        return {
          ...g,
          nipNuptk: nextNip,
          jenisPtk: nextJenis,
          statusKepegawaian: nextStatus,
          mapelUtama: nextMapel,
          tugasTambahan: nextTugas,
          tugasTambahanId: nextTugasId,
          jtmTatapMuka: nextJtmTm,
          jumlahRombel: nextJumlahRombel,
          jtmTugasTambahan: nextJtmTugas,
          totalJtm: total,
          telepon: nextTelepon,
          statusInfoGtk: (nextJenis === 'Tenaga Kependidikan' || total >= 24 ? 'Valid' : 'Belum Valid') as GTKItem['statusInfoGtk']
        };
      });

    setGtkList(cleaned);
    onShowToast(
      `Berhasil merapikan data GTK: ${footerRows} baris TOTAL dihapus, ${shiftedRows} baris dirapikan` +
      (invalidNipCount > 0 ? ` (${invalidNipCount} guru perlu cek ulang NIP/NUPTK & JTM).` : '.')
    );
  };

  const handleLoadStandardMapel = () => {
    const standard = buildStandardMapelList();
    setMapelList((prev) => {
      if (prev.length === 0) return standard;
      const existingNames = new Set(prev.map((m) => m.namaMapel.trim().toLowerCase()));
      const additions = standard.filter((m) => !existingNames.has(m.namaMapel.trim().toLowerCase()));
      if (additions.length === 0) return prev;
      return [...prev, ...additions];
    });
    const existingNames = new Set(mapelList.map((m) => m.namaMapel.trim().toLowerCase()));
    const addedCount = mapelList.length === 0
      ? standard.length
      : standard.filter((m) => !existingNames.has(m.namaMapel.trim().toLowerCase())).length;
    if (addedCount === 0) {
      onShowToast('Seluruh daftar mata pelajaran standar sudah tersedia.');
    } else {
      onShowToast(`Berhasil memuat ${addedCount} mata pelajaran standar Kurikulum Merdeka SMA NU Kaplongan.`);
    }
  };

  const handleExportMapel = () => {
    const headers = ['Kode Mapel', 'Nama Mata Pelajaran', 'Kategori', 'Tingkat / Fase', 'Alokasi JP/Minggu', 'Guru Pengampu'];
    const rows = mapelList.map(m => [
      m.kodeMapel,
      m.namaMapel,
      m.kategori,
      m.fase,
      m.alokasiJp,
      m.guruPengampu
    ]);
    exportToCSV(headers, rows, `Struktur_Kurikulum_Mapel_SMA_NU_Kaplongan_${new Date().toISOString().slice(0, 10)}.csv`);
    onShowToast(`Berhasil mengekspor struktur mata pelajaran ke Excel!`);
  };

  // GTK Filtering
  const filteredGTK = useMemo(() => {
    return gtkList.filter((g) => {
      const matchSearch =
        g.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.mapelUtama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        g.nipNuptk.includes(searchQuery);
      const matchFilter =
        filterStatus === 'ALL' ||
        (filterStatus === 'VALID' && g.statusInfoGtk === 'Valid') ||
        (filterStatus === 'RESIDU' && g.statusInfoGtk !== 'Valid') ||
        (filterStatus === 'SERTIFIKASI' && g.sertifikasi === 'Sudah Sertifikasi');
      return matchSearch && matchFilter;
    });
  }, [gtkList, searchQuery, filterStatus]);

  // Siswa Filtering
  const filteredSiswa = useMemo(() => {
    return siswaList.filter((s) => {
      const matchSearch =
        s.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.nisn.includes(searchQuery) ||
        s.rombel.toLowerCase().includes(searchQuery.toLowerCase());
      const matchFilter =
        filterStatus === 'ALL' ||
        (filterStatus === 'VALID' && s.nikStatus === 'Valid') ||
        (filterStatus === 'RESIDU' && s.nikStatus !== 'Valid') ||
        (filterStatus === 'PIP' && s.pipStatus !== 'Bukan Penerima');
      return matchSearch && matchFilter;
    });
  }, [siswaList, searchQuery, filterStatus]);

  // Rombel Filtering & Natural Sorting (X-1..X-10, XI-1..XI-10, XII-1..XII-10)
  const filteredRombel = useMemo(() => {
    const parseRombel = (name: string) => {
      const m = name.trim().match(/^(XII|XI|X)[-\s]?(\d+)?/i);
      if (!m) return { g: 99, n: 99 };
      const gs = m[1].toUpperCase();
      return { g: gs === 'X' ? 1 : gs === 'XI' ? 2 : 3, n: m[2] ? parseInt(m[2], 10) : 0 };
    };
    return rombelList
      .filter((r) => {
        const matchSearch =
          r.namaRombel.toLowerCase().includes(searchQuery.toLowerCase()) ||
          r.ruang.toLowerCase().includes(searchQuery.toLowerCase()) ||
          r.waliKelas.toLowerCase().includes(searchQuery.toLowerCase());
        const matchFilter =
          filterStatus === 'ALL' ||
          (filterStatus === 'X' && r.tingkat === 'X') ||
          (filterStatus === 'XI' && r.tingkat === 'XI') ||
          (filterStatus === 'XII' && r.tingkat === 'XII');
        return matchSearch && matchFilter;
      })
      .sort((a, b) => {
        const pa = parseRombel(a.namaRombel);
        const pb = parseRombel(b.namaRombel);
        if (pa.g !== pb.g) return pa.g - pb.g;
        if (pa.n !== pb.n) return pa.n - pb.n;
        return a.namaRombel.localeCompare(b.namaRombel);
      });
  }, [rombelList, searchQuery, filterStatus]);

  // Mapel Filtering
  const filteredMapel = useMemo(() => {
    return mapelList.filter((m) => {
      const matchSearch =
        m.namaMapel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.kodeMapel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.guruPengampu.toLowerCase().includes(searchQuery.toLowerCase());
      const matchFilter =
        filterStatus === 'ALL' ||
        (filterStatus === 'WAJIB' && m.kategori.includes('Wajib')) ||
        (filterStatus === 'PILIHAN' && m.kategori.includes('Pilihan')) ||
        (filterStatus === 'MULOK' && m.kategori.includes('Muatan Lokal'));
      return matchSearch && matchFilter;
    });
  }, [mapelList, searchQuery, filterStatus]);

  return (
    <div className="flex flex-col gap-space-lg">
      {/* 1. DATA GTK VIEW */}
      {subType === 'data-gtk' && (
        <>
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Total Pendidik &amp; Tenaga Kependidikan</span>
              <div className="text-2xl font-bold text-primary mt-1">{gtkList.length} Orang</div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">100% Terdaftar di Dapodik</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Sudah Bersertifikasi Pendidik</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {gtkList.filter((g) => g.sertifikasi === 'Sudah Sertifikasi').length} Guru
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Tunjangan Profesi (SKTP) Aktif</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Info GTK Valid (24+ JTM)</span>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {gtkList.filter((g) => g.statusInfoGtk === 'Valid').length} Guru
              </div>
              <span className="text-[11px] text-on-surface-variant mt-1 block">Beban Mengajar Terpenuhi</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Perlu Penyesuaian Beban JTM</span>
              <div className="text-2xl font-bold text-amber-700 mt-1">
                {gtkList.filter((g) => g.statusInfoGtk !== 'Valid').length} Guru
              </div>
              <span className="text-[11px] text-amber-700 font-semibold mt-1 block">Kurang Jam Tatap Muka</span>
            </div>
          </div>

          {/* Action & Filter Toolbar */}
          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <div className="relative flex-1 min-w-[220px]">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-sm text-outline">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama guru, NIP/NUPTK, atau mata pelajaran..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low text-xs border border-surface-container focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>

              <div className="flex rounded-xl bg-surface-container-low p-1 text-xs border border-surface-container shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setFilterStatus('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                    filterStatus === 'ALL' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Semua ({gtkList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('VALID')}
                  className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                    filterStatus === 'VALID' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Valid
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('RESIDU')}
                  className={`px-3 py-1.5 rounded-lg transition-all whitespace-nowrap ${
                    filterStatus === 'RESIDU' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Kurang JTM
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-surface-container/60">
              {onNavigateToAiSimulator && (
                <button
                  type="button"
                  onClick={onNavigateToAiSimulator}
                  className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm whitespace-nowrap"
                  title="Simulasikan jam & tugas tambahan guru sertifikasi secara AI sebelum diinput ke GTK"
                >
                  <span className="material-symbols-outlined text-base">auto_awesome</span>
                  <span>Simulasi AI Sertifikasi</span>
                </button>
              )}

              {renderSyncAllButton('Sinkronkan GTK, Siswa, Rombel, Mapel, dan Cloud Database sekarang')}

              <button
                type="button"
                onClick={handleExportGtk}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base text-emerald-700">table_view</span>
                <span>Ekspor GTK</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportType('gtk');
                  setIsImportModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base text-primary">upload_file</span>
                <span>Import Banyak</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingGtk(null);
                  setIsGtkModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <span className="material-symbols-outlined text-base">person_add</span>
                <span>Tambah GTK</span>
              </button>
            </div>
          </div>

          {/* Warning Banner for Shifted / Footer Imported GTK Rows */}
          {importedGtkIssueStats.totalIssues > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <span className="material-symbols-outlined text-xl text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">warning</span>
                <div className="space-y-0.5">
                  <div className="font-bold">
                    Terdeteksi format kolom hasil import GTK belum rapi ({importedGtkIssueStats.shiftedRows} baris bergeser
                    {importedGtkIssueStats.footerRows > 0 ? `, ${importedGtkIssueStats.footerRows} baris TOTAL` : ''})
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
                    Baris terdeteksi: <strong>{importedGtkIssueStats.flaggedNames.slice(0, 4).join('; ')}{importedGtkIssueStats.flaggedNames.length > 4 ? ` (+${importedGtkIssueStats.flaggedNames.length - 4} lainnya)` : ''}</strong>. Klik tombol di samping untuk merapikannya otomatis (mata pelajaran tidak ditebak).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCleanupImportedGtk}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">cleaning_services</span>
                <span>Bersihkan Baris TOTAL &amp; Rapikan Kolom</span>
              </button>
            </div>
          )}

          {/* Table GTK */}
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-primary font-bold border-b border-surface-container">
                  <th className="py-3 px-4">Nama Lengkap &amp; NIP/NUPTK</th>
                  <th className="py-3 px-3">Jenis PTK &amp; Status</th>
                  <th className="py-3 px-3">Mata Pelajaran Utama</th>
                  <th className="py-3 px-3 text-center">Tatap Muka</th>
                  <th className="py-3 px-3 text-center">Tugas Tambahan</th>
                  <th className="py-3 px-3 text-center">Total JTM</th>
                  <th className="py-3 px-3 text-center">Info GTK</th>
                  <th className="py-3 px-3 text-center">Sertifikasi</th>
                  <th className="py-3 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container/60">
                {filteredGTK.map((g) => (
                  <tr key={g.id} className="hover:bg-surface-container-low/40">
                    <td className="py-3 px-4">
                      <div className="font-bold text-primary">{g.nama}</div>
                      <div className="text-[11px] text-on-surface-variant font-mono mt-0.5">NIP: {g.nipNuptk}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className="font-semibold text-on-surface block">{g.jenisPtk}</span>
                      <span className="px-2 py-0.5 rounded-full bg-surface-container text-[10px] font-bold text-outline inline-block mt-0.5">
                        {g.statusKepegawaian}
                      </span>
                    </td>
                    <td className="py-3 px-3 min-w-[200px]">
                      {(() => {
                        const rawMapel = (g.mapelUtama || '').trim();
                        const dateLike = isDateLikeText(rawMapel);
                        const isUnset = !rawMapel || rawMapel === 'Belum Diatur' || rawMapel === 'Umum' || dateLike;
                        const matched = mapelSelectOptions.find((opt) => opt.toLowerCase() === rawMapel.toLowerCase());
                        const selectVal = isUnset ? '' : (matched || rawMapel);
                        const isCustom = !isUnset && !matched;
                        return (
                          <div className="space-y-1">
                            <select
                              aria-label={`Mata pelajaran untuk ${g.nama}`}
                              value={selectVal}
                              onChange={(e) => handleInlineMapelChange(g.id, e.target.value)}
                              className={`w-full max-w-[220px] px-2 py-1 rounded-lg border text-[11px] font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer ${
                                isUnset
                                  ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300'
                                  : 'bg-surface-container-low border-surface-container text-on-surface'
                              }`}
                            >
                              <option value="">+ Atur Mapel...</option>
                              {isCustom && <option value={rawMapel}>{rawMapel}</option>}
                              {mapelSelectOptions.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                            {dateLike && (
                              <span className="text-[10px] text-amber-700 dark:text-amber-400 block">
                                Ex-import: {rawMapel}
                              </span>
                            )}
                          </div>
                        );
                      })()}
                      {g.tugasTambahan && g.tugasTambahan !== 'Tidak Ada' && (
                        <span className="text-[10.5px] text-primary block mt-1 font-semibold">
                          + {g.tugasTambahan}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center font-semibold text-on-surface">{g.jtmTatapMuka} Jam</td>
                    <td className="py-3 px-3 text-center font-semibold text-on-surface-variant">{g.jtmTugasTambahan} Jam</td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`px-2.5 py-1 rounded-full font-bold text-xs ${
                          g.totalJtm >= 24 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        {g.totalJtm} Jam
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          g.statusInfoGtk === 'Valid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        <span className="material-symbols-outlined text-xs">
                          {g.statusInfoGtk === 'Valid' ? 'check_circle' : 'warning'}
                        </span>
                        <span>{g.statusInfoGtk}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="text-[11px] text-on-surface-variant font-medium">{g.sertifikasi}</span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailType('gtk');
                            setDetailData(g);
                            setIsDetailModalOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-semibold text-[11px]"
                        >
                          Detail
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingGtk(g);
                            setIsGtkModalOpen(true);
                          }}
                          title="Edit GTK"
                          className="w-7 h-7 rounded-lg hover:bg-surface-container flex items-center justify-center text-primary"
                        >
                          <span className="material-symbols-outlined text-sm">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus GTK ${g.nama}?`)) {
                              handleDeleteGtk(g.id);
                            }
                          }}
                          title="Hapus GTK"
                          className="w-7 h-7 rounded-lg hover:bg-rose-50 flex items-center justify-center text-rose-700"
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
        </>
      )}

      {/* 2. DATA PESERTA DIDIK VIEW */}
      {subType === 'data-peserta-didik' && (
        <>
          {/* Summary Metric Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Total Peserta Didik Aktif</span>
              <div className="text-2xl font-bold text-primary mt-1">{siswaList.length} Siswa</div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Tercatat di Dapodik 2026</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Verval PD &amp; Dukcapil Valid</span>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {siswaList.filter(s => s.nikStatus === 'Valid').length} Siswa
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">NIK &amp; NISN Padan Nasional</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Residu NIK / KK Perlu Tindak Lanjut</span>
              <div className="text-2xl font-bold text-amber-700 mt-1">
                {siswaList.filter(s => s.nikStatus !== 'Valid').length} Siswa
              </div>
              <span className="text-[11px] text-amber-700 font-semibold mt-1 block">Dokumen KK belum sinkron</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Penerima Bantuan PIP SimPel</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {siswaList.filter(s => s.pipStatus !== 'Bukan Penerima').length} Siswa
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 block">SK Nominasi &amp; Pemberian</span>
            </div>
          </div>

          {/* Action & Filter Toolbar */}
          {rombelIssueStats.totalIssues > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <span className="material-symbols-outlined text-xl text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">warning</span>
                <div className="space-y-0.5">
                  <div className="font-bold">
                    Terdeteksi data rombel tidak valid ({rombelIssueStats.invalidRombels.length} rombel L/P
                    {rombelIssueStats.bogusWaliRombels.length > 0 ? `, ${rombelIssueStats.bogusWaliRombels.length} wali kelas salah kolom` : ''})
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
                    {rombelIssueStats.invalidRombels.length > 0 && (
                      <>Rombel invalid: <strong>{rombelIssueStats.invalidRombels.map((r) => r.namaRombel).join(', ')}</strong>. </>
                    )}
                    {rombelIssueStats.bogusWaliRombels.length > 0 && (
                      <>Wali kelas salah kolom: <strong>{rombelIssueStats.bogusWaliRombels.map((r) => `${r.namaRombel} (${r.waliKelas})`).join(', ')}</strong>. </>
                    )}
                    {rombelIssueStats.affectedSiswaCount > 0 && (
                      <>Sebanyak <strong>{rombelIssueStats.affectedSiswaCount} siswa</strong> masih menyimpan nilai <code className="font-mono">L/P</code> di kolom rombel (dari import siswa lama) sehingga populasi rombel riil tampil 0 sampai data siswa diimpor ulang dengan format benar.</>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCleanupInvalidRombels}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">cleaning_services</span>
                <span>Bersihkan Rombel Invalid (L/P)</span>
              </button>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-sm text-outline">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama siswa, NISN, atau rombel..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low text-xs border border-surface-container focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-surface-container-low p-1 text-xs border border-surface-container">
                <button
                  type="button"
                  onClick={() => setFilterStatus('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'ALL' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Semua ({siswaList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('VALID')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'VALID' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  NIK Valid
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('RESIDU')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'RESIDU' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Residu
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('PIP')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'PIP' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  PIP SimPel
                </button>
              </div>

              {renderSyncAllButton('Sinkronkan Siswa, Rombel, Wali Kelas, Keuangan & Cloud Database sekarang')}

              <button
                type="button"
                onClick={handleExportSiswa}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
              >
                <span className="material-symbols-outlined text-base text-emerald-700">table_view</span>
                <span>Ekspor Siswa</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportType('siswa');
                  setIsImportModalOpen(true);
                }}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
              >
                <span className="material-symbols-outlined text-base text-primary">upload_file</span>
                <span>Import Banyak</span>
              </button>

              {siswaList.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsDeleteAllSiswaModalOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/40 dark:hover:bg-rose-950/70 dark:text-rose-300 text-xs font-semibold flex items-center gap-1.5 border border-rose-200 dark:border-rose-800/60 transition-colors cursor-pointer"
                  title="Kosongkan seluruh data peserta didik"
                >
                  <span className="material-symbols-outlined text-base">delete_sweep</span>
                  <span>Hapus Semua</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setEditingSiswa(null);
                  setIsSiswaModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm"
              >
                <span className="material-symbols-outlined text-base">person_add</span>
                <span>Tambah Siswa</span>
              </button>
            </div>
          </div>

          {/* Table Siswa */}
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-primary font-bold border-b border-surface-container">
                  <th className="py-3 px-4">Nama Siswa &amp; NISN</th>
                  <th className="py-3 px-3">Rombel &amp; Tingkat</th>
                  <th className="py-3 px-3 text-center">L/P</th>
                  <th className="py-3 px-3">Wali Kelas</th>
                  <th className="py-3 px-3 text-center">Verval Dukcapil</th>
                  <th className="py-3 px-3 text-center">Status Bantuan PIP</th>
                  <th className="py-3 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container/60">
                {filteredSiswa.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-12 px-4 text-center">
                      <div className="flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                        <span className="material-symbols-outlined text-4xl text-outline/60">group_off</span>
                        <div className="font-bold text-sm text-primary">
                          {siswaList.length === 0 ? 'Data Peserta Didik Kosong (0 Siswa)' : 'Tidak ada siswa yang sesuai pencarian'}
                        </div>
                        <p className="text-xs max-w-md text-on-surface-variant">
                          {siswaList.length === 0
                            ? 'Belum ada data siswa tersimpan. Klik "Tambah Siswa" atau "Import Banyak" untuk mengunggah data peserta didik dari Excel / Dapodik.'
                            : 'Ubah kata kunci pencarian atau pilih filter status lain.'}
                        </p>
                        {siswaList.length === 0 && (
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              type="button"
                              onClick={() => {
                                setImportType('siswa');
                                setIsImportModalOpen(true);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
                            >
                              <span className="material-symbols-outlined text-base">upload_file</span>
                              <span>Import Banyak (CSV/Excel)</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSiswa(null);
                                setIsSiswaModalOpen(true);
                              }}
                              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm"
                            >
                              <span className="material-symbols-outlined text-base">person_add</span>
                              <span>Tambah Siswa</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  filteredSiswa.map((s) => (
                  <tr key={s.id} className="hover:bg-surface-container-low/40">
                    <td className="py-3 px-4">
                      <div className="font-bold text-primary">{s.nama}</div>
                      <div className="text-[11px] text-on-surface-variant font-mono mt-0.5">
                        NISN: {s.nisn} • NIPD: {s.nipd}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-semibold text-on-surface">{s.rombel}</td>
                    <td className="py-3 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                        s.jenisKelamin === 'L' ? 'bg-blue-100 text-blue-800' : 'bg-pink-100 text-pink-800'
                      }`}>
                        {s.jenisKelamin}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-on-surface">{s.waliKelas}</td>
                    <td className="py-3 px-3 text-center">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                          s.nikStatus === 'Valid'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800'
                        }`}
                      >
                        <span className="material-symbols-outlined text-xs">
                          {s.nikStatus === 'Valid' ? 'verified' : 'error'}
                        </span>
                        <span>{s.nikStatus}</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center">
                      {s.pipStatus !== 'Bukan Penerima' ? (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                          PIP Rp {(s.nominalPip || 0).toLocaleString('id-ID')}
                        </span>
                      ) : (
                        <span className="text-outline text-[11px] font-medium">-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setDetailType('siswa');
                            setDetailData(s);
                            setIsDetailModalOpen(true);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-semibold text-[11px]"
                        >
                          Profil
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSiswa(s);
                            setIsSiswaModalOpen(true);
                          }}
                          title="Edit Siswa"
                          className="w-7 h-7 rounded-lg hover:bg-surface-container flex items-center justify-center text-primary"
                        >
                          <span className="material-symbols-outlined text-sm">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus Siswa ${s.nama}?`)) {
                              handleDeleteSiswa(s.id);
                            }
                          }}
                          title="Hapus Siswa"
                          className="w-7 h-7 rounded-lg hover:bg-rose-50 flex items-center justify-center text-rose-700"
                        >
                          <span className="material-symbols-outlined text-sm">delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* 3. DATA ROMBEL VIEW */}
      {subType === 'data-rombel' && (
        <>
          {/* Summary Metric Cards for Rombel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Total Rombongan Belajar</span>
              <div className="text-2xl font-bold text-primary mt-1">{rombelList.length} Rombel</div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Tercatat Aktif di Dapodik</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Kelas X (Fase E)</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {rombelList.filter(r => r.tingkat === 'X').length} Rombel
              </div>
              <span className="text-[11px] text-on-surface-variant mt-1 block">Kurikulum Merdeka Mandiri Berbagi</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Kelas XI &amp; XII (Fase F)</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {rombelList.filter(r => r.tingkat !== 'X').length} Rombel
              </div>
              <span className="text-[11px] text-on-surface-variant mt-1 block">Peminatan Saintek &amp; Soshum</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Rata-rata Siswa per Kelas</span>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {rombelList.length > 0 ? Math.round(rombelList.reduce((acc, r) => acc + r.totalSiswa, 0) / rombelList.length) : 0} Siswa
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Sesuai Standar SPM Kemendikbud</span>
            </div>
          </div>

          {/* Action & Filter Toolbar */}
          {rombelIssueStats.totalIssues > 0 && (
            <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
                <span className="material-symbols-outlined text-xl text-amber-600 dark:text-amber-400 shrink-0 mt-0.5">warning</span>
                <div className="space-y-0.5">
                  <div className="font-bold">
                    Terdeteksi data rombel tidak valid ({rombelIssueStats.invalidRombels.length} rombel L/P
                    {rombelIssueStats.bogusWaliRombels.length > 0 ? `, ${rombelIssueStats.bogusWaliRombels.length} wali kelas salah kolom` : ''})
                  </div>
                  <p className="text-[11px] text-amber-800/90 dark:text-amber-200/80 leading-relaxed">
                    {rombelIssueStats.invalidRombels.length > 0 && (
                      <>Rombel invalid: <strong>{rombelIssueStats.invalidRombels.map((r) => r.namaRombel).join(', ')}</strong>. </>
                    )}
                    {rombelIssueStats.bogusWaliRombels.length > 0 && (
                      <>Wali kelas salah kolom: <strong>{rombelIssueStats.bogusWaliRombels.map((r) => `${r.namaRombel} (${r.waliKelas})`).join(', ')}</strong>. </>
                    )}
                    {rombelIssueStats.affectedSiswaCount > 0 && (
                      <>Sebanyak <strong>{rombelIssueStats.affectedSiswaCount} siswa</strong> masih menyimpan nilai <code className="font-mono">L/P</code> di kolom rombel (dari import siswa lama) sehingga populasi rombel riil tampil 0 sampai data siswa diimpor ulang dengan format benar.</>
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleCleanupInvalidRombels}
                className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0 whitespace-nowrap cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">cleaning_services</span>
                <span>Bersihkan Rombel Invalid (L/P)</span>
              </button>
            </div>
          )}

          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-sm text-outline">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama rombel, ruangan, atau wali kelas..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low text-xs border border-surface-container focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-surface-container-low p-1 text-xs border border-surface-container">
                <button
                  type="button"
                  onClick={() => setFilterStatus('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'ALL' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Semua ({rombelList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('X')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'X' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Tingkat X
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('XI')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'XI' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Tingkat XI
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('XII')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'XII' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Tingkat XII
                </button>
              </div>

              {renderSyncAllButton('Sinkronkan jumlah siswa Rombel & Wali Kelas dengan seluruh modul')}

              <button
                type="button"
                onClick={handleExportRombel}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
              >
                <span className="material-symbols-outlined text-base text-emerald-700">table_view</span>
                <span>Ekspor Rombel</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingRombel(null);
                  setIsRombelModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm"
              >
                <span className="material-symbols-outlined text-base">add</span>
                <span>Tambah Rombel</span>
              </button>
            </div>
          </div>

          {/* Grid of Rombel cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredRombel.map((rom) => (
              <div
                key={rom.id}
                className="p-5 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs hover:border-primary/40 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-lg font-bold text-primary">{rom.namaRombel}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary font-bold text-[11px]">
                        Tingkat {rom.tingkat}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRombel(rom);
                          setIsRombelModalOpen(true);
                        }}
                        title="Edit Rombel"
                        className="w-7 h-7 rounded-lg hover:bg-surface-container flex items-center justify-center text-primary"
                      >
                        <span className="material-symbols-outlined text-sm">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Yakin ingin menghapus rombel ${rom.namaRombel}?`)) {
                            handleDeleteRombel(rom.id);
                          }
                        }}
                        title="Hapus Rombel"
                        className="w-7 h-7 rounded-lg hover:bg-rose-50 flex items-center justify-center text-rose-700"
                      >
                        <span className="material-symbols-outlined text-sm">delete</span>
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-on-surface-variant font-medium flex items-center gap-1.5 mb-3">
                    <span className="material-symbols-outlined text-sm text-outline">meeting_room</span>
                    <span>Ruangan: {rom.ruang}</span>
                  </p>

                  <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container/60 space-y-1.5 mb-4 text-xs">
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Wali Kelas:</span>
                      <span className="font-bold text-primary">{rom.waliKelas}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-on-surface-variant">Kurikulum:</span>
                      <span className="font-semibold text-on-surface">{rom.kurikulum}</span>
                    </div>
                    <div className="flex justify-between pt-1 border-t border-surface-container">
                      <span className="text-on-surface-variant">Total Siswa:</span>
                      <span className="font-bold text-emerald-700">
                        {rom.totalSiswa} Siswa ({rom.jumlahSiswaL} L / {rom.jumlahSiswaP} P)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-surface-container/60">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRombelForSiswa(rom);
                      setIsRombelSiswaModalOpen(true);
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-semibold text-xs text-center flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-sm">group</span>
                    <span>Daftar Siswa</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveRombelForJadwal(rom);
                      setIsRombelJadwalModalOpen(true);
                    }}
                    className="py-1.5 px-3 rounded-lg bg-surface-container hover:bg-surface-container-high text-on-surface font-semibold text-xs text-center flex items-center justify-center gap-1"
                  >
                    <span className="material-symbols-outlined text-sm">calendar_month</span>
                    <span>Jadwal</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      {/* 4. MATA PELAJARAN & KURIKULUM */}
      {subType === 'mata-pelajaran-dan-kurikulum' && (
        <>
          {/* Summary Metric Cards for Mapel */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Total Mata Pelajaran</span>
              <div className="text-2xl font-bold text-primary mt-1">{mapelList.length} Mapel</div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Kurikulum Merdeka 2026/2027</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Mata Pelajaran Wajib (Umum)</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {mapelList.filter(m => m.kategori.includes('Wajib')).length} Mapel
              </div>
              <span className="text-[11px] text-on-surface-variant mt-1 block">Fase E &amp; Fase F Reguler</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Mapel Pilihan Peminatan</span>
              <div className="text-2xl font-bold text-emerald-700 mt-1">
                {mapelList.filter(m => m.kategori.includes('Pilihan')).length} Mapel
              </div>
              <span className="text-[11px] text-emerald-700 font-semibold mt-1 block">Saintek &amp; Soshum (Fase F)</span>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
              <span className="text-xs text-on-surface-variant font-medium">Total Alokasi Beban JP</span>
              <div className="text-2xl font-bold text-primary mt-1">
                {mapelList.reduce((acc, m) => acc + m.alokasiJp, 0)} JP
              </div>
              <span className="text-[11px] text-primary font-semibold mt-1 block">Beban Mingguan Terpenuhi</span>
            </div>
          </div>

          {/* Action & Filter Toolbar for Mapel */}
          <div className="p-4 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <div className="relative w-full">
                <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-sm text-outline">
                  search
                </span>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari mata pelajaran, kode, atau guru pengampu..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-surface-container-low text-xs border border-surface-container focus:outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex rounded-xl bg-surface-container-low p-1 text-xs border border-surface-container">
                <button
                  type="button"
                  onClick={() => setFilterStatus('ALL')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'ALL' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Semua ({mapelList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('WAJIB')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'WAJIB' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Wajib
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('PILIHAN')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'PILIHAN' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Pilihan
                </button>
                <button
                  type="button"
                  onClick={() => setFilterStatus('MULOK')}
                  className={`px-3 py-1.5 rounded-lg transition-all ${
                    filterStatus === 'MULOK' ? 'bg-primary text-white font-bold' : 'text-on-surface-variant'
                  }`}
                >
                  Mulok &amp; P5
                </button>
              </div>

              {renderSyncAllButton('Tautkan pengampu Mapel dengan GTK & sinkronkan ke Cloud Database')}

              <button
                type="button"
                onClick={handleExportMapel}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
              >
                <span className="material-symbols-outlined text-base text-emerald-700">table_view</span>
                <span>Ekspor Kurikulum</span>
              </button>

              <button
                type="button"
                onClick={handleLoadStandardMapel}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
                title="Muat daftar mata pelajaran standar Kurikulum Merdeka SMA NU Kaplongan tanpa menimpa data yang sudah ada"
              >
                <span className="material-symbols-outlined text-base text-indigo-600">library_add</span>
                <span>Muat Mapel Standar</span>
              </button>

              <button
                type="button"
                onClick={() => setIsMapelJpAdjustModalOpen(true)}
                className="px-3.5 py-2 rounded-xl bg-surface-container-low text-primary text-xs font-semibold hover:bg-surface-container flex items-center gap-1.5 border border-surface-container"
              >
                <span className="material-symbols-outlined text-base text-primary">tune</span>
                <span>Atur Beban JP</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setEditingMapel(null);
                  setIsMapelModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm"
              >
                <span className="material-symbols-outlined text-base">add</span>
                <span>Tambah Mapel</span>
              </button>
            </div>
          </div>

          {/* Table of Mata Pelajaran */}
          <div className="overflow-x-auto rounded-2xl bg-surface-container-lowest border border-surface-container shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-container-low text-primary font-bold border-b border-surface-container">
                  <th className="py-3 px-4">Kode &amp; Nama Mata Pelajaran</th>
                  <th className="py-3 px-3">Kategori Kurikulum</th>
                  <th className="py-3 px-3">Tingkat / Fase</th>
                  <th className="py-3 px-3 text-center">Alokasi JP</th>
                  <th className="py-3 px-3">Guru Pengampu Utama</th>
                  <th className="py-3 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-container/60">
                {filteredMapel.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-6 text-center">
                      <div className="max-w-md mx-auto space-y-3">
                        <span className="material-symbols-outlined text-4xl text-outline/60">menu_book</span>
                        <div className="font-bold text-sm text-primary">
                          {mapelList.length === 0
                            ? 'Daftar Mata Pelajaran Masih Kosong'
                            : 'Tidak ada mata pelajaran yang cocok dengan pencarian'}
                        </div>
                        <p className="text-xs text-on-surface-variant leading-relaxed">
                          {mapelList.length === 0
                            ? 'Muat daftar mata pelajaran standar Kurikulum Merdeka SMA NU Kaplongan (21 Mapel termasuk Aswaja & P5) atau tambahkan manual.'
                            : 'Coba ubah kata kunci pencarian atau pilih filter Semua.'}
                        </p>
                        {mapelList.length === 0 && (
                          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                            <button
                              type="button"
                              onClick={handleLoadStandardMapel}
                              className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm cursor-pointer"
                            >
                              <span className="material-symbols-outlined text-base">library_add</span>
                              <span>Muat Daftar Mapel Standar SMA NU Kaplongan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMapel(null);
                                setIsMapelModalOpen(true);
                              }}
                              className="px-4 py-2 rounded-xl bg-surface-container-low text-primary border border-surface-container text-xs font-semibold hover:bg-surface-container cursor-pointer"
                            >
                              + Tambah Mapel Manual
                            </button>
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : filteredMapel.map((m) => (
                  <tr key={m.id} className="hover:bg-surface-container-low/40">
                    <td className="py-3 px-4">
                      <div className="font-bold text-primary">{m.namaMapel}</div>
                      <div className="text-[11px] text-outline font-mono mt-0.5">{m.kodeMapel}</div>
                    </td>
                    <td className="py-3 px-3">
                      <span className={`px-2 py-0.5 rounded-full font-bold text-[10px] ${
                        m.kategori.includes('Wajib') 
                          ? 'bg-blue-100 text-blue-800'
                          : m.kategori.includes('Pilihan')
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-purple-100 text-purple-800'
                      }`}>
                        {m.kategori}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-medium text-on-surface">{m.fase}</td>
                    <td className="py-3 px-3 text-center">
                      <span className="px-2.5 py-1 rounded-full bg-primary/10 text-primary font-bold text-xs">
                        {m.alokasiJp} JP / Mgg
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-primary">{m.guruPengampu}</td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMapel(m);
                            setIsMapelModalOpen(true);
                          }}
                          title="Edit Mapel"
                          className="w-7 h-7 rounded-lg hover:bg-surface-container flex items-center justify-center text-primary"
                        >
                          <span className="material-symbols-outlined text-sm">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (window.confirm(`Hapus mata pelajaran ${m.namaMapel}?`)) {
                              handleDeleteMapel(m.id);
                            }
                          }}
                          title="Hapus Mapel"
                          className="w-7 h-7 rounded-lg hover:bg-rose-50 flex items-center justify-center text-rose-700"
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
        </>
      )}

      {/* Modal: Tambah / Edit GTK */}
      <GtkFormModal
        isOpen={isGtkModalOpen}
        onClose={() => {
          setIsGtkModalOpen(false);
          setEditingGtk(null);
        }}
        onSave={handleSaveGtk}
        initialData={editingGtk}
        mapelList={mapelList}
      />

      {/* Modal: Tambah / Edit Siswa */}
      <SiswaFormModal
        isOpen={isSiswaModalOpen}
        onClose={() => {
          setIsSiswaModalOpen(false);
          setEditingSiswa(null);
        }}
        onSave={handleSaveSiswa}
        initialData={editingSiswa}
      />

      {/* Modal: Import Banyak (Bulk Import) */}
      <BulkImportModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        type={importType}
        onImportGtk={handleImportGtk}
        onImportSiswa={handleImportSiswa}
      />

      {/* Modal: Rincian / Detail View */}
      <DetailViewModal
        isOpen={isDetailModalOpen}
        onClose={() => {
          setIsDetailModalOpen(false);
          setDetailData(null);
        }}
        type={detailType}
        data={detailData}
        onEdit={(item) => {
          if (detailType === 'gtk') {
            setEditingGtk(item);
            setIsGtkModalOpen(true);
          } else {
            setEditingSiswa(item);
            setIsSiswaModalOpen(true);
          }
        }}
        onDelete={(id) => {
          if (detailType === 'gtk') {
            handleDeleteGtk(id);
          } else {
            handleDeleteSiswa(id);
          }
        }}
      />

      {/* Modal: Tambah / Edit Rombel */}
      <RombelFormModal
        isOpen={isRombelModalOpen}
        onClose={() => {
          setIsRombelModalOpen(false);
          setEditingRombel(null);
        }}
        onSave={handleSaveRombel}
        initialData={editingRombel}
        gtkList={gtkList}
      />

      {/* Modal: Daftar Siswa Rombel */}
      <RombelSiswaModal
        isOpen={isRombelSiswaModalOpen}
        onClose={() => {
          setIsRombelSiswaModalOpen(false);
          setActiveRombelForSiswa(null);
        }}
        rombel={activeRombelForSiswa}
        siswaList={siswaList}
        onAddSiswaToRombel={(rombelName) => {
          setEditingSiswa({
            id: '',
            nama: '',
            nisn: '',
            nipd: '',
            rombel: rombelName,
            jenisKelamin: 'L',
            nikStatus: 'Valid',
            pipStatus: 'Bukan Penerima',
            waliKelas: activeRombelForSiswa?.waliKelas || ''
          });
          setIsSiswaModalOpen(true);
        }}
        onShowToast={onShowToast}
      />

      {/* Modal: Jadwal Pelajaran Rombel */}
      <RombelJadwalModal
        isOpen={isRombelJadwalModalOpen}
        onClose={() => {
          setIsRombelJadwalModalOpen(false);
          setActiveRombelForJadwal(null);
        }}
        rombel={activeRombelForJadwal}
      />

      {/* Modal: Tambah / Edit Mata Pelajaran */}
      <MapelFormModal
        isOpen={isMapelModalOpen}
        onClose={() => {
          setIsMapelModalOpen(false);
          setEditingMapel(null);
        }}
        onSave={handleSaveMapel}
        initialData={editingMapel}
        gtkList={gtkList}
      />

      {/* Modal: Atur Beban JP Kurikulum */}
      <MapelJpAdjustModal
        isOpen={isMapelJpAdjustModalOpen}
        onClose={() => setIsMapelJpAdjustModalOpen(false)}
        mapelList={mapelList}
        onSaveAll={handleSaveAllMapel}
      />

      {/* Modal: Konfirmasi Hapus Semua Data Siswa */}
      {isDeleteAllSiswaModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs animate-fade-in"
          onClick={() => setIsDeleteAllSiswaModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-surface border border-surface-container shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-800/60 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-2xl">delete_forever</span>
              </div>
              <div>
                <h3 className="text-sm font-bold text-rose-800 dark:text-rose-200">
                  Hapus Semua Data Peserta Didik?
                </h3>
                <p className="text-xs text-rose-700/80 dark:text-rose-300/80">
                  Tindakan ini mengosongkan seluruh daftar siswa.
                </p>
              </div>
            </div>

            <div className="p-6 space-y-3 text-xs text-on-surface-variant">
              <p className="leading-relaxed">
                Sebanyak <strong className="text-rose-700 dark:text-rose-300">{siswaList.length} data siswa</strong> akan dihapus permanen dari daftar peserta didik (dan tersinkron ke cloud).
              </p>
              <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container text-[11px] leading-relaxed">
                <strong className="text-primary">Catatan Aman:</strong> Data GTK, Rombongan Belajar, Mapel, Jurnal Harian, serta pengaturan sekolah tidak akan ikut terhapus.
              </div>
            </div>

            <div className="px-6 py-4 bg-surface-container-low border-t border-surface-container flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsDeleteAllSiswaModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleDeleteAllSiswa}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <span className="material-symbols-outlined text-base">delete_sweep</span>
                <span>Ya, Hapus Semua ({siswaList.length})</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
