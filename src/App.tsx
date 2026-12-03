import React, { useState, useEffect, useMemo, useRef } from 'react';
import { reconcileAllMasterData, computeLiveResiduItems } from './utils/dataSyncEngine';
import {
  sanitizeImportedJson,
  getOperatorSessionToken,
  setOperatorSessionToken
} from './utils/security';
import { Sidebar } from './components/layout/Sidebar';
import { Header } from './components/layout/Header';
import { CountdownBanner } from './components/dashboard/CountdownBanner';
import { MetricCardsGrid } from './components/dashboard/MetricCardsGrid';
import { StudentDistributionCard } from './components/dashboard/StudentDistributionCard';
import { JTMStatusCard } from './components/dashboard/JTMStatusCard';
import { PIPPipelineCard } from './components/dashboard/PIPPipelineCard';
import { DeadlineListCard } from './components/dashboard/DeadlineListCard';
import { ActivityTimelineCard } from './components/dashboard/ActivityTimelineCard';
import { QuickActionsCard } from './components/dashboard/QuickActionsCard';
import { SCHOOL_INFO, ACTIVITIES } from './data/mockData';
import { INITIAL_JOURNALS } from './data/mockJournals';
import { MOCK_GTK_LIST, MOCK_SISWA_LIST, MOCK_ROMBEL_LIST, DEFAULT_MAPEL_LIST, GTKItem, SiswaItem, RombelItem, MapelItem } from './data/modulesData';
import { DailyJournal } from './types/journal';
import { SchoolInfo, ActivityLog, UserRole } from './types';
import {
  HumasTamuEntry,
  HumasKemitraanEntry,
  HumasPublikasiEntry,
  HumasJurnalEntry,
  HumasPerizinanEntry,
  HumasStudiKampusEntry,
  HumasAgendaEntry
} from './types/humas';
import {
  getSupabaseConfig,
  fetchFullStateFromSupabase,
  pushFullStateToSupabase
} from './lib/supabase';

// Modals imported directly for instant, zero-delay opening
import { JurnalModal } from './components/modals/JurnalModal';
import { SyncModal } from './components/modals/SyncModal';
import { ResiduModal } from './components/modals/ResiduModal';

// Jurnal Harian OPS Views
import { JournalHistoryView } from './components/jurnal/JournalHistoryView';
import { JournalDashboardView } from './components/jurnal/JournalDashboardView';
import { JournalCalendarView } from './components/jurnal/JournalCalendarView';
import { JournalReportReviewView } from './components/jurnal/JournalReportReviewView';
import { JournalAutoGeneratorView } from './components/jurnal/JournalAutoGeneratorView';
import { SchoolProfileView } from './components/profile/SchoolProfileView';

// Core Operational Modules imported directly for instant 0ms tab switching
import { MasterDataView } from './components/modules/MasterDataView';
import { KurikulumView } from './components/modules/KurikulumView';
import { DapodikView } from './components/modules/DapodikView';
import { PipManagementView } from './components/modules/PipManagementView';
import { ArsipGeneratorView } from './components/modules/ArsipGeneratorView';
import { LaporanJadwalView } from './components/modules/LaporanJadwalView';
import { AktivitasTerbaruView } from './components/modules/AktivitasTerbaruView';
import { OperatorSkillsView } from './components/modules/OperatorSkillsView';
import { BendaharaKeuanganView } from './components/modules/BendaharaKeuanganView';
import { HumasView } from './components/modules/HumasView';
import {
  TransaksiKwitansi,
  PembayaranItem,
  HonorTarifSettings,
  HonorTeacherOverride,
  DEFAULT_HONOR_TARIF,
  JurnalKasEntry,
  JurnalKerjaBendaharaEntry
} from './types/finance';
import { SimulationTeacherDraft } from './utils/aiJtmSimulator';

export const App: React.FC = () => {
  const [currentPath, setCurrentPath] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.replace('#/', '').replace('#', '');
      if (hash) return hash;
    }
    return 'ringkasan-sekolah';
  });
  const [selectedJournalDate, setSelectedJournalDate] = useState<string>('2026-11-12');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      window.location.hash = `/${currentPath}`;
    }
  }, [currentPath]);

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#/', '').replace('#', '');
      if (hash) {
        setCurrentPath(hash);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Check if database was explicitly cleared by user
  const isDBCleared = () => {
    try {
      return localStorage.getItem('simops_db_cleared') === 'true';
    } catch {
      return false;
    }
  };

  // Persistent Journals State
  const [journals, setJournals] = useState<DailyJournal[]>(() => {
    try {
      const cached = localStorage.getItem('simops_journals');
      if (cached !== null) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error("Failed to load cached journals", e);
    }
    return [];
  });

  const handleUpdateJournals = (updater: React.SetStateAction<DailyJournal[]>) => {
    setJournals((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      try {
        localStorage.setItem('simops_journals', JSON.stringify(next));
      } catch (e) {
        console.error("Failed to cache journals", e);
      }
      return next;
    });
  };

  const [schoolInfo, setSchoolInfo] = useState<SchoolInfo>(() => {
    try {
      const cached = localStorage.getItem('simops_school_info');
      if (cached) return JSON.parse(cached);
    } catch (e) {
      console.error("Failed to load cached school info", e);
    }
    return SCHOOL_INFO;
  });

  const handleUpdateSchoolInfo = (updated: SchoolInfo) => {
    setSchoolInfo(updated);
    try {
      localStorage.setItem('simops_school_info', JSON.stringify(updated));
    } catch (e) {
      console.error("Failed to cache school info", e);
    }
    if (
      updated.treasurerName !== schoolInfo.treasurerName ||
      updated.treasurerNip !== schoolInfo.treasurerNip
    ) {
      const nextNama = updated.treasurerName?.trim() || 'Bendahara SMA NU Kaplongan';
      const nextNip = updated.treasurerNip?.trim() || '-';
      setHonorSettings((prev) => {
        const nextSettings = {
          ...prev,
          namaBendahara: nextNama,
          nipBendahara: nextNip,
        };
        try {
          localStorage.setItem('simops_honor_settings', JSON.stringify(nextSettings));
        } catch (err) {
          console.error(err);
        }
        return nextSettings;
      });
    }
  };

  // Master Data Persistent State
  const [gtkList, setGtkList] = useState<GTKItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_gtk');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('sim_ops_master_gtk', JSON.stringify(gtkList));
    } catch (e) {
      console.error(e);
    }
  }, [gtkList]);

  const [siswaList, setSiswaList] = useState<SiswaItem[]>(() => {
    try {
      if (isDBCleared()) return [];
      const saved = localStorage.getItem('sim_ops_master_siswa');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          if (parsed.length === 0) return [];
          return parsed.map((s: SiswaItem) => {
            let cleanRombel = (s.rombel || '').replace(/\s*\(Fase\s+[EF]\)/gi, '').trim();
            if (cleanRombel === 'X-A' || cleanRombel === 'X A') cleanRombel = 'X-1';
            if (cleanRombel === 'X-B' || cleanRombel === 'X B' || cleanRombel.startsWith('X-B')) cleanRombel = 'X-2';
            if (cleanRombel.startsWith('XI-MIPA 1')) cleanRombel = 'XI-1';
            if (cleanRombel.startsWith('XI-MIPA 2')) cleanRombel = 'XI-2';
            if (cleanRombel.startsWith('XII-MIPA 1')) cleanRombel = 'XII-1';
            if (cleanRombel.startsWith('XII-IPS 1')) cleanRombel = 'XII-2';
            return { ...s, rombel: cleanRombel };
          });
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('sim_ops_master_siswa', JSON.stringify(siswaList));
    } catch (e) {
      console.error(e);
    }
  }, [siswaList]);

  const [rombelList, setRombelList] = useState<RombelItem[]>(() => {
    try {
      if (isDBCleared()) return [];
      const saved = localStorage.getItem('sim_ops_master_rombel');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          if (parsed.length === 0) return [];
          const cleaned = parsed.filter((r: RombelItem) => !['X-A', 'X-B', 'XI-MIPA 1', 'XI-MIPA 2', 'XII-MIPA 1', 'XII-IPS 1'].includes(r.namaRombel));
          return cleaned;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('sim_ops_master_rombel', JSON.stringify(rombelList));
    } catch (e) {
      console.error(e);
    }
  }, [rombelList]);

  const [mapelList, setMapelList] = useState<MapelItem[]>(() => {
    try {
      const saved = localStorage.getItem('sim_ops_master_mapel');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('sim_ops_master_mapel', JSON.stringify(mapelList));
    } catch (e) {
      console.error(e);
    }
  }, [mapelList]);

  const [activities, setActivities] = useState<ActivityLog[]>(() => {
    try {
      const saved = localStorage.getItem('simops_activities');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem('simops_activities', JSON.stringify(activities));
    } catch (e) {
      console.error(e);
    }
  }, [activities]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [activeRole, setActiveRole] = useState<UserRole>('OPS');

  // Keuangan & Bendahara State (Disinkronkan dengan Cloud & LocalStorage)
  const [transaksiList, setTransaksiList] = useState<TransaksiKwitansi[]>(() => {
    try {
      const saved = localStorage.getItem('simops_keuangan_transaksi');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [paymentOverrides, setPaymentOverrides] = useState<Record<string, Partial<PembayaranItem>>>(() => {
    try {
      const saved = localStorage.getItem('simops_keuangan_overrides');
      if (saved !== null) return JSON.parse(saved);
      if (isDBCleared()) return {};
    } catch (e) {
      console.error(e);
    }
    return {};
  });

  const [honorSettings, setHonorSettings] = useState<HonorTarifSettings>(() => {
    try {
      const saved = localStorage.getItem('simops_honor_settings');
      if (saved) return { ...DEFAULT_HONOR_TARIF, ...JSON.parse(saved) };
    } catch (e) {
      console.error(e);
    }
    return DEFAULT_HONOR_TARIF;
  });

  const [honorOverrides, setHonorOverrides] = useState<Record<string, Partial<HonorTeacherOverride>>>(() => {
    try {
      const saved = localStorage.getItem('simops_honor_overrides');
      if (saved !== null) return JSON.parse(saved);
      if (isDBCleared()) return {};
    } catch (e) {
      console.error(e);
    }
    return {};
  });

  const [jurnalKasList, setJurnalKasList] = useState<JurnalKasEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_jurnal_kas');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [jurnalKerjaBendahara, setJurnalKerjaBendahara] = useState<JurnalKerjaBendaharaEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_jurnal_kerja_bendahara');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  const [simulasiJtmDrafts, setSimulasiJtmDrafts] = useState<SimulationTeacherDraft[]>(() => {
    try {
      const saved = localStorage.getItem('simops_simulasi_jtm');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
      if (isDBCleared()) return [];
    } catch (e) {
      console.error(e);
    }
    return [];
  });

  // Kehumasan (Humas) State
  const [humasTamuList, setHumasTamuList] = useState<HumasTamuEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_tamu');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasKemitraanList, setHumasKemitraanList] = useState<HumasKemitraanEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_kemitraan');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasPublikasiList, setHumasPublikasiList] = useState<HumasPublikasiEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_publikasi');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasJurnalList, setHumasJurnalList] = useState<HumasJurnalEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_jurnal');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasPerizinanList, setHumasPerizinanList] = useState<HumasPerizinanEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_perizinan');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasStudiKampusList, setHumasStudiKampusList] = useState<HumasStudiKampusEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_studi_kampus');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });
  const [humasAgendaList, setHumasAgendaList] = useState<HumasAgendaEntry[]>(() => {
    try {
      const saved = localStorage.getItem('simops_humas_agenda');
      if (saved !== null) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch (e) { console.error(e); }
    return [];
  });

  // Cloud Sync state (Supabase PostgreSQL Cloud + Cloudflare Pages KV Fallback)
  const [isCloudSyncing, setIsCloudSyncing] = useState<boolean>(false);
  const [cloudSyncedAt, setCloudSyncedAt] = useState<string | null>(null);
  const [syncEngine, setSyncEngine] = useState<'supabase' | 'kv' | 'local'>('local');
  const isApplyingCloudUpdateRef = useRef<boolean>(false);
  const isLocalDirtyRef = useRef<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const lastCloudTimestampRef = useRef<string>(
    typeof window !== 'undefined' ? (localStorage.getItem('simops_last_sync_time') || '') : ''
  );
  const isInitialLoadDoneRef = useRef<boolean>(false);
  const syncDebounceTimerRef = useRef<any>(null);

  // Helper function to apply cloud data to local state
  const applyCloudData = (cloudData: any) => {
    if (cloudData.isCleared) {
      localStorage.setItem('simops_db_cleared', 'true');
      setGtkList([]);
      setSiswaList([]);
      setRombelList([]);
      setMapelList([]);
      setJournals([]);
      setActivities([]);
      setTransaksiList([]);
      setPaymentOverrides({});
      setHonorSettings(
        cloudData.honorSettings && typeof cloudData.honorSettings === 'object'
          ? { ...DEFAULT_HONOR_TARIF, ...cloudData.honorSettings }
          : DEFAULT_HONOR_TARIF
      );
      setHonorOverrides({});
      setJurnalKasList([]);
      setJurnalKerjaBendahara([]);
      setSimulasiJtmDrafts([]);
      setHumasTamuList([]);
      setHumasKemitraanList([]);
      setHumasPublikasiList([]);
      setHumasJurnalList([]);
      setHumasPerizinanList([]);
      setHumasStudiKampusList([]);
      setHumasAgendaList([]);
      if (cloudData.schoolInfo) {
        setSchoolInfo(cloudData.schoolInfo);
        localStorage.setItem('simops_school_info', JSON.stringify(cloudData.schoolInfo));
      }
      if (cloudData.honorSettings && typeof cloudData.honorSettings === 'object') {
        localStorage.setItem('simops_honor_settings', JSON.stringify({ ...DEFAULT_HONOR_TARIF, ...cloudData.honorSettings }));
      }
      localStorage.setItem('sim_ops_master_gtk', '[]');
      localStorage.setItem('sim_ops_master_siswa', '[]');
      localStorage.setItem('sim_ops_master_rombel', '[]');
      localStorage.setItem('sim_ops_master_mapel', '[]');
      localStorage.setItem('simops_journals', '[]');
      localStorage.setItem('simops_activities', '[]');
      localStorage.setItem('simops_keuangan_transaksi', '[]');
      localStorage.setItem('simops_keuangan_overrides', '{}');
      localStorage.setItem('simops_honor_overrides', '{}');
      localStorage.setItem('simops_jurnal_kas', '[]');
      localStorage.setItem('simops_jurnal_kerja_bendahara', '[]');
      localStorage.setItem('simops_simulasi_jtm', '[]');
      localStorage.setItem('simops_humas_tamu', '[]');
      localStorage.setItem('simops_humas_kemitraan', '[]');
      localStorage.setItem('simops_humas_publikasi', '[]');
      localStorage.setItem('simops_humas_jurnal', '[]');
      localStorage.setItem('simops_humas_perizinan', '[]');
      localStorage.setItem('simops_humas_studi_kampus', '[]');
      localStorage.setItem('simops_humas_agenda', '[]');
    } else {
      localStorage.removeItem('simops_db_cleared');

      const cleanedSiswa = Array.isArray(cloudData.siswaList)
        ? cloudData.siswaList.map((s: SiswaItem) => {
          let cleanRombel = (s.rombel || '').replace(/\s*\(Fase\s+[EF]\)/gi, '').trim();
          if (cleanRombel === 'X-A' || cleanRombel === 'X A') cleanRombel = 'X-1';
          if (cleanRombel === 'X-B' || cleanRombel === 'X B' || cleanRombel.startsWith('X-B')) cleanRombel = 'X-2';
          if (cleanRombel.startsWith('XI-MIPA 1')) cleanRombel = 'XI-1';
          if (cleanRombel.startsWith('XI-MIPA 2')) cleanRombel = 'XI-2';
          if (cleanRombel.startsWith('XII-MIPA 1')) cleanRombel = 'XII-1';
          if (cleanRombel.startsWith('XII-IPS 1')) cleanRombel = 'XII-2';
          return { ...s, rombel: cleanRombel };
        })
        : siswaList;

      const cleanedRombel = Array.isArray(cloudData.rombelList)
        ? cloudData.rombelList.filter((r: RombelItem) => !['X-A', 'X-B', 'XI-MIPA 1', 'XI-MIPA 2', 'XII-MIPA 1', 'XII-IPS 1'].includes(r.namaRombel))
        : rombelList;

      const mergedSettings =
        cloudData.honorSettings && typeof cloudData.honorSettings === 'object'
          ? { ...DEFAULT_HONOR_TARIF, ...cloudData.honorSettings }
          : honorSettings;

      const reconciled = reconcileAllMasterData({
        gtkList: Array.isArray(cloudData.gtkList) ? cloudData.gtkList : gtkList,
        siswaList: cleanedSiswa,
        rombelList: cleanedRombel,
        mapelList: Array.isArray(cloudData.mapelList) ? cloudData.mapelList : mapelList,
        schoolInfo: cloudData.schoolInfo || schoolInfo,
        honorSettings: mergedSettings
      });

      setGtkList(reconciled.gtkList);
      setSiswaList(reconciled.siswaList);
      setRombelList(reconciled.rombelList);
      setMapelList(reconciled.mapelList);
      setSchoolInfo(reconciled.schoolInfo);
      setHonorSettings(reconciled.honorSettings);

      localStorage.setItem('sim_ops_master_gtk', JSON.stringify(reconciled.gtkList));
      localStorage.setItem('sim_ops_master_siswa', JSON.stringify(reconciled.siswaList));
      localStorage.setItem('sim_ops_master_rombel', JSON.stringify(reconciled.rombelList));
      localStorage.setItem('sim_ops_master_mapel', JSON.stringify(reconciled.mapelList));
      localStorage.setItem('simops_school_info', JSON.stringify(reconciled.schoolInfo));
      localStorage.setItem('simops_honor_settings', JSON.stringify(reconciled.honorSettings));

      if (Array.isArray(cloudData.journals)) {
        setJournals(cloudData.journals);
        localStorage.setItem('simops_journals', JSON.stringify(cloudData.journals));
      }
      if (Array.isArray(cloudData.activities)) {
        setActivities(cloudData.activities);
        localStorage.setItem('simops_activities', JSON.stringify(cloudData.activities));
      }
      if (Array.isArray(cloudData.transaksiList)) {
        setTransaksiList(cloudData.transaksiList);
        localStorage.setItem('simops_keuangan_transaksi', JSON.stringify(cloudData.transaksiList));
      }
      if (cloudData.paymentOverrides && typeof cloudData.paymentOverrides === 'object') {
        setPaymentOverrides(cloudData.paymentOverrides);
        localStorage.setItem('simops_keuangan_overrides', JSON.stringify(cloudData.paymentOverrides));
      }
      if (cloudData.honorOverrides && typeof cloudData.honorOverrides === 'object') {
        setHonorOverrides(cloudData.honorOverrides);
        localStorage.setItem('simops_honor_overrides', JSON.stringify(cloudData.honorOverrides));
      }
      if (Array.isArray(cloudData.jurnalKasList)) {
        setJurnalKasList(cloudData.jurnalKasList);
        localStorage.setItem('simops_jurnal_kas', JSON.stringify(cloudData.jurnalKasList));
      }
      if (Array.isArray(cloudData.jurnalKerjaBendahara)) {
        setJurnalKerjaBendahara(cloudData.jurnalKerjaBendahara);
        localStorage.setItem('simops_jurnal_kerja_bendahara', JSON.stringify(cloudData.jurnalKerjaBendahara));
      }
      if (Array.isArray(cloudData.simulasiJtmDrafts)) {
        setSimulasiJtmDrafts(cloudData.simulasiJtmDrafts);
        localStorage.setItem('simops_simulasi_jtm', JSON.stringify(cloudData.simulasiJtmDrafts));
      }
      if (Array.isArray(cloudData.humasTamuList)) {
        setHumasTamuList(cloudData.humasTamuList);
        localStorage.setItem('simops_humas_tamu', JSON.stringify(cloudData.humasTamuList));
      }
      if (Array.isArray(cloudData.humasKemitraanList)) {
        setHumasKemitraanList(cloudData.humasKemitraanList);
        localStorage.setItem('simops_humas_kemitraan', JSON.stringify(cloudData.humasKemitraanList));
      }
      if (Array.isArray(cloudData.humasPublikasiList)) {
        setHumasPublikasiList(cloudData.humasPublikasiList);
        localStorage.setItem('simops_humas_publikasi', JSON.stringify(cloudData.humasPublikasiList));
      }
      if (Array.isArray(cloudData.humasJurnalList)) {
        setHumasJurnalList(cloudData.humasJurnalList);
        localStorage.setItem('simops_humas_jurnal', JSON.stringify(cloudData.humasJurnalList));
      }
      if (Array.isArray(cloudData.humasPerizinanList)) {
        setHumasPerizinanList(cloudData.humasPerizinanList);
        localStorage.setItem('simops_humas_perizinan', JSON.stringify(cloudData.humasPerizinanList));
      }
      if (Array.isArray(cloudData.humasStudiKampusList)) {
        setHumasStudiKampusList(cloudData.humasStudiKampusList);
        localStorage.setItem('simops_humas_studi_kampus', JSON.stringify(cloudData.humasStudiKampusList));
      }
      if (Array.isArray(cloudData.humasAgendaList)) {
        setHumasAgendaList(cloudData.humasAgendaList);
        localStorage.setItem('simops_humas_agenda', JSON.stringify(cloudData.humasAgendaList));
      }
    }
  };

  // Helper terpusat untuk membentuk snapshot lengkap 20 entitas
  const buildFullSyncPayload = (overrides?: Record<string, any>) => {
    const baseData = {
      gtkList,
      siswaList,
      rombelList,
      mapelList,
      journals,
      activities,
      transaksiList,
      paymentOverrides,
      honorSettings,
      honorOverrides,
      jurnalKasList,
      jurnalKerjaBendahara,
      simulasiJtmDrafts,
      humasTamuList,
      humasKemitraanList,
      humasPublikasiList,
      humasJurnalList,
      humasPerizinanList,
      humasStudiKampusList,
      humasAgendaList,
      schoolInfo,
      ...overrides
    };

    const hasAnyEntity =
      baseData.gtkList.length > 0 ||
      baseData.siswaList.length > 0 ||
      baseData.rombelList.length > 0 ||
      baseData.mapelList.length > 0 ||
      baseData.journals.length > 0 ||
      baseData.activities.length > 0 ||
      baseData.transaksiList.length > 0 ||
      baseData.jurnalKasList.length > 0 ||
      baseData.jurnalKerjaBendahara.length > 0 ||
      baseData.simulasiJtmDrafts.length > 0 ||
      baseData.humasTamuList.length > 0 ||
      baseData.humasKemitraanList.length > 0 ||
      baseData.humasPublikasiList.length > 0 ||
      baseData.humasJurnalList.length > 0 ||
      baseData.humasPerizinanList.length > 0 ||
      baseData.humasStudiKampusList.length > 0 ||
      baseData.humasAgendaList.length > 0 ||
      Object.keys(baseData.paymentOverrides || {}).length > 0 ||
      Object.keys(baseData.honorOverrides || {}).length > 0;

    if (hasAnyEntity && localStorage.getItem('simops_db_cleared') === 'true') {
      localStorage.removeItem('simops_db_cleared');
    }

    const updatedAt = overrides?.updatedAt || new Date().toISOString();
    const isCleared =
      typeof overrides?.isCleared === 'boolean'
        ? overrides.isCleared
        : !hasAnyEntity && localStorage.getItem('simops_db_cleared') === 'true';

    return {
      ...baseData,
      isCleared,
      updatedAt,
      version: '2.5.0'
    };
  };

  // Dorong snapshot serempak ke Supabase Cloud & Cloudflare KV dengan proteksi token, anti-wipe, & anti-stale
  const pushSnapshotToBothClouds = async (
    payload: any,
    options?: { confirmClear?: boolean; forceOverwrite?: boolean }
  ): Promise<{ sbSuccess: boolean; kvSuccess: boolean; blockedStatus?: number; errorMsg?: string }> => {
    let sbSuccess = false;
    let kvSuccess = false;
    let blockedStatus: number | undefined;
    let errorMsg: string | undefined;

    const kvHeaders: Record<string, string> = { 'Content-Type': 'application/json' };
    const opToken = getOperatorSessionToken();
    if (opToken) kvHeaders['X-Operator-Token'] = opToken;
    if (options?.confirmClear) kvHeaders['X-Confirm-Clear'] = 'SIMOPS_CONFIRM_CLEAR';
    if (options?.forceOverwrite) kvHeaders['X-Force-Overwrite'] = '1';

    const tasks: Promise<void>[] = [];
    if (getSupabaseConfig().isConfigured) {
      tasks.push(
        pushFullStateToSupabase(payload)
          .then((res) => {
            if (res.success) sbSuccess = true;
          })
          .catch((e) => console.warn('Supabase push warning:', e))
      );
    }

    tasks.push(
      fetch('/api/database', {
        method: 'POST',
        headers: kvHeaders,
        body: JSON.stringify(payload)
      })
        .then(async (res) => {
          if (res.ok) {
            kvSuccess = true;
            return;
          }
          blockedStatus = res.status;
          try {
            const errJson = await res.json();
            errorMsg = errJson?.error;
          } catch {}
          if (res.status === 401) {
            setIsPinPromptOpen(true);
            showToast(errorMsg || 'PIN Keamanan Operator diperlukan untuk menyimpan ke server.');
          } else if (res.status === 409) {
            showToast('Versi cloud lebih baru terdeteksi — menarik data terbaru agar tidak menimpa.');
          } else if (res.status === 429) {
            showToast('Terlalu banyak permintaan ke server. Silakan tunggu sebentar.');
          } else if (res.status === 403 && errorMsg) {
            showToast(errorMsg);
          }
        })
        .catch((e) => console.warn('KV push warning:', e))
    );

    await Promise.all(tasks);

    if (blockedStatus === 409) {
      await syncFromCloud(false);
      return { sbSuccess, kvSuccess, blockedStatus, errorMsg };
    }

    if (sbSuccess) setSyncEngine('supabase');
    else if (kvSuccess) setSyncEngine('kv');

    if (sbSuccess || kvSuccess) {
      lastCloudTimestampRef.current = payload.updatedAt;
      try { localStorage.setItem('simops_last_sync_time', payload.updatedAt); } catch (e) { }
      const now = new Date();
      setCloudSyncedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
    }

    return { sbSuccess, kvSuccess, blockedStatus, errorMsg };
  };

  // Sinkronisasi menyeluruh lintas modul + Cloud Parity (Supabase <-> Cloudflare KV)
  const syncAllData = async (silent = false) => {
    if (isSavingRef.current) return;
    try {
      setIsCloudSyncing(true);
      const reconciled = reconcileAllMasterData({
        gtkList,
        siswaList,
        rombelList,
        mapelList,
        schoolInfo,
        honorSettings
      });

      isApplyingCloudUpdateRef.current = true;
      setGtkList(reconciled.gtkList);
      setSiswaList(reconciled.siswaList);
      setRombelList(reconciled.rombelList);
      setMapelList(reconciled.mapelList);
      setSchoolInfo(reconciled.schoolInfo);
      setHonorSettings(reconciled.honorSettings);

      try {
        localStorage.setItem('sim_ops_master_gtk', JSON.stringify(reconciled.gtkList));
        localStorage.setItem('sim_ops_master_siswa', JSON.stringify(reconciled.siswaList));
        localStorage.setItem('sim_ops_master_rombel', JSON.stringify(reconciled.rombelList));
        localStorage.setItem('sim_ops_master_mapel', JSON.stringify(reconciled.mapelList));
        localStorage.setItem('simops_school_info', JSON.stringify(reconciled.schoolInfo));
        localStorage.setItem('simops_honor_settings', JSON.stringify(reconciled.honorSettings));
      } catch (e) {
        console.error(e);
      }

      const payload = buildFullSyncPayload({
        gtkList: reconciled.gtkList,
        siswaList: reconciled.siswaList,
        rombelList: reconciled.rombelList,
        mapelList: reconciled.mapelList,
        schoolInfo: reconciled.schoolInfo,
        honorSettings: reconciled.honorSettings,
        updatedAt: new Date().toISOString()
      });

      await pushSnapshotToBothClouds(payload);
      isLocalDirtyRef.current = false;
      setTimeout(() => { isApplyingCloudUpdateRef.current = false; }, 1000);

      if (!silent) {
        const adjInfo = reconciled.changesCount > 0 ? ` (${reconciled.changesCount} relasi data disesuaikan)` : '';
        showToast(
          `Sinkronisasi menyeluruh selesai${adjInfo}! ${reconciled.gtkList.length} GTK, ${reconciled.siswaList.length} Siswa & ${reconciled.rombelList.length} Rombel terpadu di Cloud.`
        );
      }
    } catch (err) {
      console.warn('syncAllData failed:', err);
      if (!silent) showToast('Gagal menyinkronkan seluruh data ke server awan.');
    } finally {
      setIsCloudSyncing(false);
    }
  };

  // Core function to pull latest state from Supabase & Cloudflare KV (memilih yang paling mutakhir + parity)
  const syncFromCloud = async (manual = false) => {
    if (!manual && (isLocalDirtyRef.current || isSavingRef.current)) {
      return;
    }

    try {
      setIsCloudSyncing(true);
      const sbConfig = getSupabaseConfig();

      const [sbSettled, kvSettled] = await Promise.allSettled([
        sbConfig.isConfigured ? fetchFullStateFromSupabase() : Promise.resolve({ exists: false, data: null }),
        fetch(`/api/database?t=${Date.now()}`, { cache: 'no-store' }).then(async (r) => {
          if (!r.ok) return null;
          const jsonResponse = await r.json();
          const data = (jsonResponse && jsonResponse.data) ? jsonResponse.data : jsonResponse;
          return data && typeof data === 'object' && data.exists !== false ? data : null;
        })
      ]);

      const sbData = sbSettled.status === 'fulfilled' && sbSettled.value?.exists ? sbSettled.value.data : null;
      const kvData = kvSettled.status === 'fulfilled' && kvSettled.value && kvSettled.value.version ? kvSettled.value : null;

      if (!sbData && !kvData) {
        const baselinePayload = buildFullSyncPayload({ updatedAt: new Date().toISOString() });
        await pushSnapshotToBothClouds(baselinePayload);
        if (manual) showToast("Database awan berhasil diinisialisasi & disinkronkan!");
        return;
      }

      const sbTime = sbData?.updatedAt ? new Date(sbData.updatedAt).getTime() : 0;
      const kvTime = kvData?.updatedAt ? new Date(kvData.updatedAt).getTime() : 0;
      const winner = sbData && kvData ? (kvTime > sbTime ? kvData : sbData) : (sbData || kvData);
      const winnerEngine: 'supabase' | 'kv' = winner === sbData ? 'supabase' : 'kv';

      const cloudTime = winner.updatedAt || new Date().toISOString();
      const remoteTimestamp = new Date(cloudTime).getTime();
      const localTimestamp = new Date(lastCloudTimestampRef.current).getTime();
      const isRemoteNewer = !isNaN(remoteTimestamp) && (!localTimestamp || remoteTimestamp > localTimestamp);

      if (manual || !isInitialLoadDoneRef.current || (isRemoteNewer && !isLocalDirtyRef.current)) {
        isApplyingCloudUpdateRef.current = true;
        applyCloudData(winner);
        lastCloudTimestampRef.current = cloudTime;
        try { localStorage.setItem('simops_last_sync_time', cloudTime); } catch (e) { }
        const now = new Date();
        setCloudSyncedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
        setSyncEngine(sbData ? 'supabase' : winnerEngine);
        setTimeout(() => { isApplyingCloudUpdateRef.current = false; }, 1500);
        if (manual) {
          showToast(
            sbData
              ? "Sinkronisasi Supabase Cloud PostgreSQL & Cloudflare KV berhasil! Data terpadu."
              : "Sinkronisasi Cloudflare KV berhasil! Data terpadu."
          );
        }
      } else {
        setSyncEngine(sbData ? 'supabase' : winnerEngine);
        if (manual) showToast("Database lokal sudah sesuai dengan data cloud terbaru.");
      }

      // Parity healing: bila salah satu cloud (Supabase <-> KV) tertinggal > 2 detik atau kosong, selaraskan
      const needsKvCatchUp = sbData && (!kvData || sbTime - kvTime > 2000);
      const needsSbCatchUp = sbConfig.isConfigured && kvData && (!sbData || kvTime - sbTime > 2000);
      if (needsKvCatchUp) {
        const opToken = getOperatorSessionToken();
        fetch('/api/database', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(opToken ? { 'X-Operator-Token': opToken } : {}),
            ...(winner.isCleared ? { 'X-Confirm-Clear': 'SIMOPS_CONFIRM_CLEAR' } : {})
          },
          body: JSON.stringify(winner)
        }).catch(() => { });
      }
      if (needsSbCatchUp) {
        pushFullStateToSupabase(winner).catch(() => { });
      }
    } catch (err) {
      console.warn("Sync from cloud failed:", err);
      if (manual) showToast("Gagal menyinkronkan dengan server awan. Periksa jaringan internet.");
    } finally {
      setIsCloudSyncing(false);
      isInitialLoadDoneRef.current = true;
    }
  };

  // 1. Initial Load & Tab Visibility Re-Sync (Safe Non-Destructive Sync)
  useEffect(() => {
    syncFromCloud(false);

    // Auto-sync only when user returns to this browser tab and has NO dirty unsaved changes
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && !isLocalDirtyRef.current && !isSavingRef.current) {
        syncFromCloud(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // 2. Debounced auto-save to Supabase & Cloudflare KV when user modifies state locally
  useEffect(() => {
    if (!isInitialLoadDoneRef.current || isApplyingCloudUpdateRef.current) return;

    isLocalDirtyRef.current = true;

    if (syncDebounceTimerRef.current) {
      clearTimeout(syncDebounceTimerRef.current);
    }

    syncDebounceTimerRef.current = setTimeout(async () => {
      try {
        isSavingRef.current = true;
        setIsCloudSyncing(true);
        const payload = buildFullSyncPayload({ updatedAt: new Date().toISOString() });
        await pushSnapshotToBothClouds(payload);
        isLocalDirtyRef.current = false;
      } catch (err) {
        console.warn('Cloud sync post failed:', err);
      } finally {
        isSavingRef.current = false;
        setIsCloudSyncing(false);
      }
    }, 800);

    return () => {
      if (syncDebounceTimerRef.current) {
        clearTimeout(syncDebounceTimerRef.current);
      }
    };
  }, [gtkList, siswaList, rombelList, mapelList, journals, activities, transaksiList, paymentOverrides, honorSettings, honorOverrides, jurnalKasList, jurnalKerjaBendahara, simulasiJtmDrafts, humasTamuList, humasKemitraanList, humasPublikasiList, humasJurnalList, humasPerizinanList, humasStudiKampusList, humasAgendaList, schoolInfo]);

  // Modals & Security state
  const [jurnalModalOpen, setJurnalModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [residuModalOpen, setResiduModalOpen] = useState(false);
  const [isPinPromptOpen, setIsPinPromptOpen] = useState(false);
  const [pinUnlockInput, setPinUnlockInput] = useState('');
  const [pinUnlockError, setPinUnlockError] = useState('');
  const [isPinUnlocking, setIsPinUnlocking] = useState(false);

  // Periksa apakah kebijakan PIN Keamanan Edge aktif dan sesi belum terautentikasi
  useEffect(() => {
    const token = getOperatorSessionToken();
    fetch('/api/security', {
      headers: token ? { 'X-Operator-Token': token } : undefined,
      cache: 'no-store'
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((sec) => {
        if (sec?.pinEnabled && !sec?.sessionAuthenticated) {
          setIsPinPromptOpen(true);
        }
      })
      .catch(() => {});
  }, []);

  const handleVerifyPinUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinUnlockError('');
    setIsPinUnlocking(true);
    try {
      const res = await fetch('/api/security', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'verify_pin', pin: pinUnlockInput })
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setPinUnlockError(json?.error || 'PIN tidak valid.');
        return;
      }
      if (json.token) {
        setOperatorSessionToken(json.token);
      }
      setPinUnlockInput('');
      setIsPinPromptOpen(false);
      showToast('Akses PIN Operator berhasil dibuka!');
    } catch {
      setPinUnlockError('Gagal menghubungi server keamanan.');
    } finally {
      setIsPinUnlocking(false);
    }
  };

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const liveResiduItems = useMemo(
    () => computeLiveResiduItems(siswaList, gtkList),
    [siswaList, gtkList]
  );

  const liveValidPct = useMemo(() => {
    const totalChecked = siswaList.length + gtkList.filter((g) => g.jenisPtk !== 'Tenaga Kependidikan').length;
    if (totalChecked === 0) return 100;
    return Math.max(0, Math.min(100, Math.round(((totalChecked - liveResiduItems.length) / totalChecked) * 100)));
  }, [siswaList.length, gtkList, liveResiduItems.length]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  const handlePrintSPTJM = () => {
    setCurrentPath('surat-dan-kuasa-kolektif');
    showToast("Membuka dokumen SPTJM & Surat Kuasa Kolektif Bank BNI untuk dicetak...");
  };

  // Database control functions
  const handleClearAllDatabase = async () => {
    localStorage.setItem('simops_db_cleared', 'true');
    setGtkList([]);
    setSiswaList([]);
    setRombelList([]);
    setMapelList([]);
    setJournals([]);
    setActivities([]);
    setTransaksiList([]);
    setPaymentOverrides({});
    setHonorOverrides({});
    setJurnalKasList([]);
    setJurnalKerjaBendahara([]);
    setSimulasiJtmDrafts([]);
    setHumasTamuList([]);
    setHumasKemitraanList([]);
    setHumasPublikasiList([]);
    setHumasJurnalList([]);
    setHumasPerizinanList([]);
    setHumasStudiKampusList([]);
    setHumasAgendaList([]);
    localStorage.setItem('sim_ops_master_gtk', '[]');
    localStorage.setItem('sim_ops_master_siswa', '[]');
    localStorage.setItem('sim_ops_master_rombel', '[]');
    localStorage.setItem('sim_ops_master_mapel', '[]');
    localStorage.setItem('simops_journals', '[]');
    localStorage.setItem('simops_activities', '[]');
    localStorage.setItem('simops_keuangan_transaksi', '[]');
    localStorage.setItem('simops_keuangan_overrides', '{}');
    localStorage.setItem('simops_honor_overrides', '{}');
    localStorage.setItem('simops_jurnal_kas', '[]');
    localStorage.setItem('simops_jurnal_kerja_bendahara', '[]');
    localStorage.setItem('simops_simulasi_jtm', '[]');
    localStorage.setItem('simops_humas_tamu', '[]');
    localStorage.setItem('simops_humas_kemitraan', '[]');
    localStorage.setItem('simops_humas_publikasi', '[]');
    localStorage.setItem('simops_humas_jurnal', '[]');
    localStorage.setItem('simops_humas_perizinan', '[]');
    localStorage.setItem('simops_humas_studi_kampus', '[]');
    localStorage.setItem('simops_humas_agenda', '[]');

    try {
      setIsCloudSyncing(true);
      const clearPayload = buildFullSyncPayload({
        gtkList: [],
        siswaList: [],
        rombelList: [],
        mapelList: [],
        journals: [],
        activities: [],
        transaksiList: [],
        paymentOverrides: {},
        honorOverrides: {},
        jurnalKasList: [],
        jurnalKerjaBendahara: [],
        simulasiJtmDrafts: [],
        humasTamuList: [],
        humasKemitraanList: [],
        humasPublikasiList: [],
        humasJurnalList: [],
        humasPerizinanList: [],
        humasStudiKampusList: [],
        humasAgendaList: [],
        isCleared: true,
        updatedAt: new Date().toISOString()
      });
      await pushSnapshotToBothClouds(clearPayload, { confirmClear: true, forceOverwrite: true });
    } catch (e) {
      console.warn("Clear cloud sync failed", e);
    } finally {
      setIsCloudSyncing(false);
    }

    showToast("Seluruh database telah berhasil dihapus dan dikosongkan. Tersinkron ke seluruh perangkat!");
  };

  const handleResetFactoryDatabase = async () => {
    localStorage.setItem('simops_db_cleared', 'false');
    const reconciled = reconcileAllMasterData({
      gtkList: MOCK_GTK_LIST,
      siswaList: MOCK_SISWA_LIST,
      rombelList: MOCK_ROMBEL_LIST,
      mapelList: DEFAULT_MAPEL_LIST,
      schoolInfo,
      honorSettings
    });
    setGtkList(reconciled.gtkList);
    setSiswaList(reconciled.siswaList);
    setRombelList(reconciled.rombelList);
    setMapelList(reconciled.mapelList);
    setJournals(INITIAL_JOURNALS);
    setActivities(ACTIVITIES);
    localStorage.setItem('sim_ops_master_gtk', JSON.stringify(reconciled.gtkList));
    localStorage.setItem('sim_ops_master_siswa', JSON.stringify(reconciled.siswaList));
    localStorage.setItem('sim_ops_master_rombel', JSON.stringify(reconciled.rombelList));
    localStorage.setItem('sim_ops_master_mapel', JSON.stringify(reconciled.mapelList));
    localStorage.setItem('simops_journals', JSON.stringify(INITIAL_JOURNALS));
    localStorage.setItem('simops_activities', JSON.stringify(ACTIVITIES));

    try {
      setIsCloudSyncing(true);
      const factoryPayload = buildFullSyncPayload({
        gtkList: reconciled.gtkList,
        siswaList: reconciled.siswaList,
        rombelList: reconciled.rombelList,
        mapelList: reconciled.mapelList,
        journals: INITIAL_JOURNALS,
        activities: ACTIVITIES,
        isCleared: false,
        updatedAt: new Date().toISOString()
      });
      await pushSnapshotToBothClouds(factoryPayload);
    } catch (e) {
      console.warn("Reset factory cloud sync failed", e);
    } finally {
      setIsCloudSyncing(false);
    }

    showToast("Database berhasil dipulihkan ke data master resmi bawaan SMA NU Kaplongan!");
  };

  const handleExportDatabaseJson = () => {
    const fullBackup = {
      ...buildFullSyncPayload(),
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(fullBackup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_Database_SIMOPS_SMANU_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("Cadangan database lengkap berhasil diunduh dalam format JSON.");
  };

  const handleImportDatabaseJson = (rawInput: any) => {
    const data = sanitizeImportedJson(rawInput);
    if (data && typeof data === 'object') {
      const reconciled = reconcileAllMasterData({
        gtkList: Array.isArray(data.gtkList) ? data.gtkList : gtkList,
        siswaList: Array.isArray(data.siswaList) ? data.siswaList : siswaList,
        rombelList: Array.isArray(data.rombelList) ? data.rombelList : rombelList,
        mapelList: Array.isArray(data.mapelList) ? data.mapelList : mapelList,
        schoolInfo: data.schoolInfo || schoolInfo,
        honorSettings: data.honorSettings ? { ...DEFAULT_HONOR_TARIF, ...data.honorSettings } : honorSettings
      });
      setGtkList(reconciled.gtkList);
      setSiswaList(reconciled.siswaList);
      setRombelList(reconciled.rombelList);
      setMapelList(reconciled.mapelList);
      if (Array.isArray(data.journals)) setJournals(data.journals);
      if (Array.isArray(data.activities)) setActivities(data.activities);
      if (Array.isArray(data.transaksiList)) setTransaksiList(data.transaksiList);
      if (data.paymentOverrides) setPaymentOverrides(data.paymentOverrides);
      setHonorSettings(reconciled.honorSettings);
      if (data.honorOverrides) setHonorOverrides(data.honorOverrides);
      if (Array.isArray(data.jurnalKasList)) setJurnalKasList(data.jurnalKasList);
      if (Array.isArray(data.jurnalKerjaBendahara)) setJurnalKerjaBendahara(data.jurnalKerjaBendahara);
      if (Array.isArray(data.simulasiJtmDrafts)) setSimulasiJtmDrafts(data.simulasiJtmDrafts);
      if (Array.isArray(data.humasTamuList)) setHumasTamuList(data.humasTamuList);
      if (Array.isArray(data.humasKemitraanList)) setHumasKemitraanList(data.humasKemitraanList);
      if (Array.isArray(data.humasPublikasiList)) setHumasPublikasiList(data.humasPublikasiList);
      if (Array.isArray(data.humasJurnalList)) setHumasJurnalList(data.humasJurnalList);
      if (Array.isArray(data.humasPerizinanList)) setHumasPerizinanList(data.humasPerizinanList);
      if (Array.isArray(data.humasStudiKampusList)) setHumasStudiKampusList(data.humasStudiKampusList);
      if (Array.isArray(data.humasAgendaList)) setHumasAgendaList(data.humasAgendaList);
      handleUpdateSchoolInfo(reconciled.schoolInfo);
      showToast("Database berhasil dipulihkan & disinkronkan dari file cadangan JSON!");
    }
  };

  // Supabase Manual Migration Handlers
  const handleMigrateToSupabase = async () => {
    const sbConfig = getSupabaseConfig();
    if (!sbConfig.isConfigured) {
      showToast("Gagal: URL dan Anon Key Supabase belum dikonfigurasi di pengaturan.");
      return;
    }
    try {
      await syncAllData(true);
      showToast("Migrasi & Sinkronisasi ke Supabase + Cloudflare KV Berhasil!");
    } catch (e: any) {
      showToast(`Migrasi Gagal: ${e.message}`);
    }
  };

  const handlePullFromSupabase = async () => {
    try {
      setIsCloudSyncing(true);
      const res = await fetchFullStateFromSupabase();
      if (res.exists && res.data) {
        isApplyingCloudUpdateRef.current = true;
        applyCloudData(res.data);
        setSyncEngine('supabase');
        setTimeout(() => { isApplyingCloudUpdateRef.current = false; }, 400);
        showToast("Data dari Supabase Cloud berhasil dimuat ke aplikasi!");
      } else {
        showToast("Tidak ada data ditemukan di Supabase atau tabel belum dibuat.");
      }
    } catch (e: any) {
      showToast(`Gagal menarik data Supabase: ${e.message}`);
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleRestoreServerBackup = async () => {
    try {
      setIsCloudSyncing(true);
      const token = getOperatorSessionToken();
      const res = await fetch('/api/database?action=restore_backup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'X-Operator-Token': token } : {})
        },
        body: '{}'
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.data) {
        if (res.status === 401) setIsPinPromptOpen(true);
        showToast(json?.error || 'Gagal memulihkan rolling backup server.');
        return;
      }
      isApplyingCloudUpdateRef.current = true;
      applyCloudData(json.data);
      setTimeout(() => { isApplyingCloudUpdateRef.current = false; }, 800);
      showToast(`Rolling backup server dipulihkan (${json.restoredRecords || 0} record)!`);
    } catch (e: any) {
      showToast(`Gagal memulihkan backup: ${e.message}`);
    } finally {
      setIsCloudSyncing(false);
    }
  };

  const handleQuickAction = (action: string) => {
    switch (action) {
      case 'tambah-siswa':
        setCurrentPath('data-peserta-didik');
        showToast("Membuka Data Peserta Didik untuk menambah siswa...");
        break;
      case 'update-gtk':
        setCurrentPath('data-gtk');
        showToast("Membuka Data Master GTK untuk pembaruan profil & PTK...");
        break;
      case 'cetak-sptjm':
        handlePrintSPTJM();
        break;
      case 'upload-berkas':
        setCurrentPath('e-arsip-digital-dokumen');
        showToast("Membuka dialog upload berkas arsip digital...");
        break;
      default:
        showToast(`Aksi "${action}" diproses.`);
    }
  };

  const handleMetricCardClick = (type: string) => {
    switch (type) {
      case 'gtk':
        setCurrentPath('data-gtk');
        break;
      case 'siswa':
        setCurrentPath('data-peserta-didik');
        break;
      case 'rombel':
        setCurrentPath('data-rombel');
        break;
      case 'jurnal':
        setCurrentPath('input-dan-riwayat-jurnal');
        break;
      case 'pip':
        setCurrentPath('manajemen-pip');
        break;
      case 'dapodik':
        setCurrentPath('koneksi-dan-sinkronisasi');
        break;
      case 'jtm':
        setCurrentPath('rombel-dan-kalkulator-jtm');
        break;
      case 'berkas':
        setCurrentPath('e-arsip-digital-dokumen');
        break;
      default:
        showToast(`Membuka rincian: ${type.toUpperCase()}`);
    }
  };

  // Helper to render dynamic page title & breadcrumbs
  const getPageMeta = () => {
    switch (currentPath) {
      // 1. Dashboard
      case 'ringkasan-sekolah':
        return {
          section: 'Dashboard',
          title: 'Ringkasan Operasional Sekolah',
          subtitle: `${schoolInfo.schoolName} • ${schoolInfo.academicYear} • Status Dapodik: ${schoolInfo.dapodikStatus}`
        };
      case 'aktivitas-terbaru':
        return {
          section: 'Dashboard',
          title: 'Log Audit & Aktivitas Terbaru',
          subtitle: 'Rekam jejak real-time operasional sistem dan sinkronisasi Dapodik'
        };
      case 'bank-skills-ops':
        return {
          section: 'Dashboard',
          title: 'Bank Skills & Panduan Teknis Operator (OPS Mastery Hub)',
          subtitle: 'Prosedur Operasional Standar (SOP) Dapodik, Verval PD, ABM, TKA, PIP, dan SNBP'
        };

      // 2. Jurnal Harian OPS
      case 'dashboard-jurnal':
        return {
          section: 'Jurnal Harian OPS',
          title: 'Dashboard Kinerja Jurnal',
          subtitle: 'Statistik jam kerja, kepatuhan absensi harian, dan ringkasan pengesahan'
        };
      case 'input-dan-riwayat-jurnal':
        return {
          section: 'Jurnal Harian OPS',
          title: 'Input & Riwayat Jurnal Harian OPS',
          subtitle: 'Pencatatan kegiatan, alokasi jam kerja (Asia/Jakarta), dan pengesahan Kepala Sekolah'
        };
      case 'generator-jurnal-otomatis':
        return {
          section: 'Jurnal Harian OPS',
          title: 'Generator Jurnal Harian Otomatis',
          subtitle: 'Pembuatan log aktivitas harian otomatis berbasis paket agenda operasional sekolah'
        };
      case 'kalender-jurnal':
        return {
          section: 'Jurnal Harian OPS',
          title: 'Kalender Jurnal Operasional',
          subtitle: 'Visualisasi status kehadiran, rekapitulasi harian, dan agenda sekolah'
        };
      case 'laporan-dan-review-jurnal':
        return {
          section: 'Jurnal Harian OPS',
          title: 'Laporan & Pengesahan Jurnal Harian',
          subtitle: 'Rekapitulasi berkala, pengesahan Kepala Sekolah, dan ekspor dokumen kedinasan'
        };

      // 3. Data Master
      case 'profil-sekolah':
        return {
          section: 'Data Master',
          title: 'Profil & Identitas Satuan Pendidikan',
          subtitle: 'Konfigurasi identitas lembaga, kop surat resmi, penanggung jawab operator, dan pengesahan Kepala Sekolah'
        };
      case 'data-gtk':
        return {
          section: 'Data Master',
          title: 'Data Pendidik & Tenaga Kependidikan (GTK)',
          subtitle: 'Master data guru, beban tatap muka mingguan (JTM), dan status Info GTK'
        };
      case 'data-peserta-didik':
        return {
          section: 'Data Master',
          title: 'Data Induk Peserta Didik & Verval Dukcapil',
          subtitle: 'Data siswa aktif, NISN, pemadanan NIK Dukcapil, dan penanganan residu'
        };
      case 'data-rombel':
        return {
          section: 'Data Master',
          title: 'Data Rombongan Belajar (Rombel)',
          subtitle: 'Distribusi kelas X, XI, XII Kurikulum Merdeka, wali kelas, dan kuota ruang'
        };
      case 'mata-pelajaran-dan-kurikulum':
        return {
          section: 'Data Master',
          title: 'Mata Pelajaran & Struktur Kurikulum',
          subtitle: 'Struktur kurikulum Fase E & Fase F, alokasi jam per minggu, dan koordinator mata pelajaran'
        };

      // 4. Manajemen Kurikulum
      case 'simulasi-ai-jtm':
        return {
          section: 'Manajemen Kurikulum',
          title: 'Simulasi AI Beban Kerja & Tugas Tambahan Sertifikasi',
          subtitle: 'Simulasi cerdas pembagian rombel, JTM, dan ekuivalensi tugas tambahan (Aturan 2025) sebelum diinput ke Data GTK'
        };
      case 'rombel-dan-kalkulator-jtm':
        return {
          section: 'Manajemen Kurikulum',
          title: 'Kalkulator Beban Jam Tatap Muka (JTM)',
          subtitle: 'Simulasi pemenuhan ambang batas 24 JTM sertifikasi dan ekuivalensi tugas tambahan'
        };
      case 'distribusi-mengajar':
        return {
          section: 'Manajemen Kurikulum',
          title: 'Matriks Distribusi Mengajar Guru',
          subtitle: 'Pemetaan jadwal mingguan dan guru pengampu tiap rombel'
        };
      case 'linieritas-sertifikasi':
        return {
          section: 'Manajemen Kurikulum',
          title: 'Linieritas Sertifikasi Pendidik (Info GTK)',
          subtitle: 'Validasi kesesuaian kode bidang studi sertifikat pendidik dengan mata pelajaran yang diampu'
        };

      // 5. Integrasi Dapodik
      case 'koneksi-dan-sinkronisasi':
        return {
          section: 'Integrasi Dapodik',
          title: 'Web Service Koneksi & Sinkronisasi',
          subtitle: 'Status koneksi database lokal PostgreSQL 5774 ke server pusat Pusdatin Kemdikbudristek'
        };
      case 'quick-links-portal-pusat':
        return {
          section: 'Integrasi Dapodik',
          title: 'Tautan Cepat Portal Pusat Kedinasan',
          subtitle: 'Akses SSO instan ke Akun Belajar.id, Manajemen Dapodik, Verval PD/PTK, Info GTK, ABM Pusmendik, dan PDSS'
        };

      // 6. Program PIP
      case 'manajemen-pip':
        return {
          section: 'Program PIP',
          title: 'Manajemen & Penyaluran Bantuan PIP SimPel',
          subtitle: 'Pipeline 4 tahap pencairan, monitoring buku tabungan BNI SimPel siswa, dan status SPJ'
        };
      case 'surat-dan-kuasa-kolektif':
        return {
          section: 'Program PIP',
          title: 'Generator Surat Kuasa Kolektif Kepala Sekolah',
          subtitle: 'Pembuatan surat kuasa kolektif pencairan dana PIP ke Bank BNI format dinas resmi'
        };

      // Keuangan & Bendahara
      case 'tunggakan-dan-spp':
        return {
          section: 'Keuangan & Bendahara',
          title: 'Buku Ledger & Tunggakan Siswa',
          subtitle: 'Monitoring piutang SPP/Syahriyah, daftar ulang, tunggakan tahun lalu, dan rekapitulasi per-kelas'
        };
      case 'riwayat-kwitansi-bayar':
        return {
          section: 'Keuangan & Bendahara',
          title: 'Riwayat Kwitansi & Kasir Sekolah',
          subtitle: 'Daftar bukti pembayaran sah, kwitansi resmi A4, dan verifikasi dana masuk kas'
        };
      case 'rekap-surat-tunggakan':
        return {
          section: 'Keuangan & Bendahara',
          title: 'Rekapitulasi Tunggakan per Rombel',
          subtitle: 'Laporan kepatuhan bayar per kelas, rekapitulasi komite, dan surat pemberitahuan wali murid'
        };
      case 'slip-honor-guru':
        return {
          section: 'Keuangan & Bendahara',
          title: 'Cetak Slip Honorarium Guru & Tendik',
          subtitle: 'Perhitungan honor JTM & tugas tambahan otomatis, potongan, serta cetak slip A4 & daftar tanda tangan'
        };
      case 'jurnal-bendahara':
        return {
          section: 'Bendahara & Keuangan',
          title: 'Jurnal Kas & Buku Kas Umum (BKU)',
          subtitle: 'Pembukuan kas masuk/keluar otomatis terhubung SPP & Slip Honor format A4'
        };
      case 'jurnal-kerja-bendahara':
        return {
          section: 'Bendahara & Keuangan',
          title: 'Jurnal Kerja Harian Bendahara',
          subtitle: 'Catatan tugas harian bendahara sekolah beserta auto-generator & cetak A4'
        };

      // Kehumasan (Humas)
      case 'humas-perizinan':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Perizinan Kegiatan Sekolah & Eksternal',
          subtitle: 'Pengajuan izin kegiatan siswa/organisasi, status persetujuan Kepsek, dan cetak surat izin A4'
        };
      case 'humas-studi-kampus':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Program Studi Kampus & Kunjungan Edukasi',
          subtitle: 'Perencanaan kunjungan perguruan tinggi, koordinator pendamping, estimasi biaya, dan laporan A4'
        };
      case 'humas-agenda':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Agenda & Tugas Operasional Humas',
          subtitle: 'Penjadwalan agenda kehumasan, pemantauan prioritas tugas, dan sinkronisasi ke Jurnal Humas'
        };
      case 'humas-laporan':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Laporan Terpadu Bidang Kehumasan (Humas)',
          subtitle: 'Rekapitulasi menyeluruh perizinan, studi kampus, mitra, publikasi, buku tamu, & kinerja Humas'
        };
      case 'humas-buku-tamu':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Buku Tamu & Kunjungan Kedinasan',
          subtitle: 'Pencatatan tamu dinas, pengawas, mitra eksternal, dan cetak buku tamu A4'
        };
      case 'humas-kemitraan':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Mitra Instansi, DUDI, Komite & Alumni',
          subtitle: 'Jejaring kerjasama eksternal, arsip MoU, dan koordinator kemitraan sekolah'
        };
      case 'humas-publikasi':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Berita, Dokumentasi & Publikasi Sekolah',
          subtitle: 'Agenda liputan kegiatan sekolah, konten media sosial, dan website resmi'
        };
      case 'humas-spmb':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Info SPMB / PPDB & Broadcast Wali Murid',
          subtitle: 'Generator pesan siaran WhatsApp untuk pengumuman resmi & penerimaan murid baru'
        };
      case 'humas-surat':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Surat Edaran & Undangan Kedinasan Humas',
          subtitle: 'Generator surat undangan wali murid, komite, dan mitra dengan tanda tangan fleksibel'
        };
      case 'humas-jurnal':
        return {
          section: 'Kehumasan (Humas)',
          title: 'Jurnal Harian & Laporan Kinerja Humas',
          subtitle: 'Log aktivitas harian Wakasek Humas, auto-generator kegiatan, dan cetak laporan A4'
        };

      // 7. E-Arsip & Generator
      case 'e-arsip-digital-dokumen':
        return {
          section: 'E-Arsip & Generator',
          title: 'Brankas E-Arsip Digital Dokumen Sekolah',
          subtitle: 'Penyimpanan terenkripsi SK Kepala Sekolah, SPTJM Dapodik, Ijazah, dan Berita Acara ABM'
        };
      case 'generator-sk-dan-surat':
        return {
          section: 'E-Arsip & Generator',
          title: 'Generator SK & Surat Tugas Kedinasan',
          subtitle: 'Penerbitan surat tugas resmi dengan kop dinas SMA NU Kaplongan dan pengesahan Kepala Sekolah'
        };

      // 8. Laporan & Jadwal
      case 'reporting-center':
        return {
          section: 'Laporan & Jadwal',
          title: 'Pusat Laporan Eksekutif (Reporting Center)',
          subtitle: 'Kompilasi rekapitulasi data BOS, Rombel, JTM GTK, dan Jurnal Kerja format PDF/Excel'
        };
      case 'kalender-dan-deadline':
        return {
          section: 'Laporan & Jadwal',
          title: 'Kalender Batas Waktu Operasional (Deadlines)',
          subtitle: 'Pemantauan cut-off Dapodik, verifikasi TKA, pelaksanaan ABM, dan Info GTK'
        };
      case 'konfigurasi-sistem':
        return {
          section: 'Laporan & Jadwal',
          title: 'Konfigurasi Sistem & Cadangan Database',
          subtitle: 'Pengaturan interval sinkronisasi, backup lokal, dan identitas operator aktif'
        };

      default:
        return {
          section: 'Dashboard',
          title: 'Dashboard Operasional Sekolah',
          subtitle: `${schoolInfo.schoolName} • ${schoolInfo.academicYear} • Status Dapodik: ${schoolInfo.dapodikStatus}`
        };
    }
  };

  const pageMeta = getPageMeta();

  return (
    <div className="min-h-screen bg-background font-body-md text-on-surface antialiased flex flex-col">
      {/* Sidebar */}
      <Sidebar
        currentPath={currentPath}
        onSelectPath={(path) => {
          setCurrentPath(path);
          setSidebarOpen(false);
        }}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        schoolInfo={schoolInfo}
        activeRole={activeRole}
      />

      {/* Main Content Area */}
      <div className="lg:pl-72 flex flex-col min-h-screen min-w-0 transition-all">
        {/* Header */}
        <Header
          schoolInfo={schoolInfo}
          onToggleSidebar={() => setSidebarOpen(!sidebarOpen)}
          onOpenJurnalModal={() => {
            setCurrentPath('input-dan-riwayat-jurnal');
            showToast("Membuka modul Input & Riwayat Jurnal Harian");
          }}
          activeRole={activeRole}
          onChangeRole={(role) => {
            setActiveRole(role);
            showToast(`Beralih ke tampilan profil: ${role}`);
          }}
          onSearch={() => { }}
          onNavigate={(path) => setCurrentPath(path)}
          onOpenResiduModal={() => setResiduModalOpen(true)}
          onOpenSyncModal={() => setSyncModalOpen(true)}
          onShowToast={showToast}
          isCloudSyncing={isCloudSyncing}
          cloudSyncedAt={cloudSyncedAt}
          syncEngine={syncEngine}
          onManualSync={() => syncAllData(false)}
        />

        {/* Page Main */}
        <main className="w-full pt-20 px-4 sm:px-6 lg:px-gutter-desktop flex-1 min-w-0 bg-background">
          <div className="flex flex-col w-full min-w-0 pb-space-xl max-w-7xl mx-auto">

            {/* Page Header & Action Bar (Hidden completely on Laporan Kedinasan) */}
            {currentPath !== 'laporan-dan-review-jurnal' && (
              <div className="no-print print:hidden flex flex-col lg:flex-row lg:items-center justify-between gap-2 py-3 sm:py-3.5">
                <div className="flex flex-col min-w-0">
                  <nav className="flex items-center gap-1.5 text-on-surface-variant text-[11px] mb-1 flex-wrap">
                    <span className="px-1.5 py-0.5 rounded bg-surface-container-low font-medium border border-surface-container/60 text-outline dark:text-slate-400">
                      {pageMeta.section}
                    </span>
                    <span className="material-symbols-outlined text-[10px] text-outline">chevron_right</span>
                    <span className="text-primary dark:text-sky-400 font-semibold">{pageMeta.title}</span>
                  </nav>
                  <h1 className="text-base sm:text-lg text-slate-900 dark:text-slate-100 font-bold tracking-tight">
                    {pageMeta.title}
                  </h1>
                  <p className="text-xs text-on-surface-variant dark:text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                    <span>{pageMeta.subtitle}</span>
                  </p>
                </div>
              </div>
            )}

            {/* JURNAL HARIAN OPS: UNIFIED SUB-NAV TABS */}
            {[
              'dashboard-jurnal',
              'input-dan-riwayat-jurnal',
              'generator-jurnal-otomatis',
              'kalender-jurnal',
              'laporan-dan-review-jurnal'
            ].includes(currentPath) && (
                <div className="no-print print:hidden mb-4 flex items-center gap-1.5 p-1 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-sm overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setCurrentPath('dashboard-jurnal')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'dashboard-jurnal'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">query_stats</span>
                    <span>Dashboard Jurnal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('input-dan-riwayat-jurnal')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'input-dan-riwayat-jurnal'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">edit_note</span>
                    <span>Input &amp; Riwayat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('generator-jurnal-otomatis')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'generator-jurnal-otomatis'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">auto_awesome</span>
                    <span>Generator Otomatis</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('kalender-jurnal')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'kalender-jurnal'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">calendar_month</span>
                    <span>Kalender Jurnal</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('laporan-dan-review-jurnal')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'laporan-dan-review-jurnal'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">summarize</span>
                    <span>Laporan &amp; Review Jurnal</span>
                  </button>
                </div>
              )}

            {/* KEUANGAN & BENDAHARA: UNIFIED SUB-NAV TABS */}
            {[
              'tunggakan-dan-spp',
              'riwayat-kwitansi-bayar',
              'rekap-surat-tunggakan',
              'slip-honor-guru',
              'jurnal-bendahara'
            ].includes(currentPath) && (
                <div className="no-print print:hidden mb-4 flex items-center gap-1.5 p-1 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-sm overflow-x-auto">
                  <button
                    type="button"
                    onClick={() => setCurrentPath('tunggakan-dan-spp')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'tunggakan-dan-spp'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">account_balance_wallet</span>
                    <span>Tunggakan &amp; SPP Siswa</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('riwayat-kwitansi-bayar')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'riwayat-kwitansi-bayar'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">receipt_long</span>
                    <span>Riwayat Kwitansi</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCurrentPath('rekap-surat-tunggakan')}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'rekap-surat-tunggakan'
                      ? 'bg-primary text-white shadow-md'
                      : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                      }`}
                  >
                    <span className="material-symbols-outlined text-base">summarize</span>
                    <span>Rekap &amp; Surat Tunggakan</span>
                  </button>

                  {activeRole !== 'Wali Kelas' && (
                    <>
                      <button
                        type="button"
                        onClick={() => setCurrentPath('slip-honor-guru')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'slip-honor-guru'
                          ? 'bg-primary text-white shadow-md'
                          : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                          }`}
                      >
                        <span className="material-symbols-outlined text-base">request_quote</span>
                        <span>Cetak Slip Honor Guru</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setCurrentPath('jurnal-bendahara')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 ${currentPath === 'jurnal-bendahara'
                          ? 'bg-primary text-white shadow-md'
                          : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                          }`}
                      >
                        <span className="material-symbols-outlined text-base">menu_book</span>
                        <span>Jurnal Bendahara</span>
                      </button>
                    </>
                  )}
                </div>
              )}

            {/* KEHUMASAN (HUMAS): UNIFIED SUB-NAV TABS */}
            {[
              'humas-perizinan',
              'humas-studi-kampus',
              'humas-kemitraan',
              'humas-agenda',
              'humas-publikasi',
              'humas-buku-tamu',
              'humas-laporan',
              'humas-spmb',
              'humas-surat',
              'humas-jurnal'
            ].includes(currentPath) && (
              <div className="no-print print:hidden mb-4 flex items-center gap-1.5 p-1 rounded-2xl bg-surface-container-lowest border border-surface-container shadow-sm overflow-x-auto">
                {[
                  { path: 'humas-perizinan', label: 'Perizinan Kegiatan', icon: 'assignment_turned_in' },
                  { path: 'humas-studi-kampus', label: 'Studi Kampus', icon: 'school' },
                  { path: 'humas-kemitraan', label: 'Kerja Sama & Mitra', icon: 'handshake' },
                  { path: 'humas-agenda', label: 'Agenda & Tugas', icon: 'event_available' },
                  { path: 'humas-publikasi', label: 'Publikasi & Berita', icon: 'campaign' },
                  { path: 'humas-buku-tamu', label: 'Buku Tamu', icon: 'menu_book' },
                  { path: 'humas-laporan', label: 'Laporan Humas', icon: 'bar_chart' }
                ].map((tab) => (
                  <button
                    key={tab.path}
                    type="button"
                    onClick={() => setCurrentPath(tab.path)}
                    className={`px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${
                      currentPath === tab.path
                        ? 'bg-primary text-white shadow-md'
                        : 'text-on-surface-variant hover:text-primary hover:bg-surface-container-low'
                    }`}
                  >
                    <span className="material-symbols-outlined text-base">{tab.icon}</span>
                    <span>{tab.label}</span>
                  </button>
                ))}
              </div>
            )}

            {/* DYNAMIC CONTENT ROUTER (Instant In-Memory Rendering) */}
            {currentPath === 'dashboard-jurnal' && (
              <JournalDashboardView
                journals={journals}
                onNavigateToInput={() => setCurrentPath('input-dan-riwayat-jurnal')}
                onNavigateToAutoGenerator={() => setCurrentPath('generator-jurnal-otomatis')}
                onNavigateToCalendar={() => setCurrentPath('kalender-jurnal')}
                onNavigateToReport={() => setCurrentPath('laporan-dan-review-jurnal')}
                onShowToast={showToast}
              />
            )}

            {currentPath === 'input-dan-riwayat-jurnal' && (
              <JournalHistoryView
                activeRole={activeRole}
                journals={journals}
                initialSelectedDate={selectedJournalDate}
                onUpdateJournals={handleUpdateJournals}
                onNavigateToAutoGenerator={() => setCurrentPath('generator-jurnal-otomatis')}
                onNavigateToCalendar={() => setCurrentPath('kalender-jurnal')}
                onNavigateToReport={() => setCurrentPath('laporan-dan-review-jurnal')}
                onShowToast={showToast}
              />
            )}

            {currentPath === 'generator-jurnal-otomatis' && (
              <JournalAutoGeneratorView
                schoolInfo={schoolInfo}
                onJournalCreated={(newJ) => {
                  handleUpdateJournals((prev) => [newJ, ...prev.filter((j) => j.journal_date !== newJ.journal_date)]);
                }}
                onJournalsBatchCreated={(batch) => {
                  handleUpdateJournals((prev) => {
                    const batchDates = new Set(batch.map((b) => b.journal_date));
                    return [...batch, ...prev.filter((j) => !batchDates.has(j.journal_date))];
                  });
                }}
                onNavigateToHistory={() => setCurrentPath('input-dan-riwayat-jurnal')}
                onNavigateToReport={() => setCurrentPath('laporan-dan-review-jurnal')}
                onShowToast={showToast}
              />
            )}

            {currentPath === 'kalender-jurnal' && (
              <JournalCalendarView
                journals={journals}
                onSelectDate={(date) => {
                  setSelectedJournalDate(date);
                  setCurrentPath('input-dan-riwayat-jurnal');
                }}
                onNavigateToAutoGenerator={() => setCurrentPath('generator-jurnal-otomatis')}
                onNavigateToReport={() => setCurrentPath('laporan-dan-review-jurnal')}
                onShowToast={showToast}
              />
            )}

            {currentPath === 'laporan-dan-review-jurnal' && (
              <JournalReportReviewView
                journals={journals}
                schoolInfo={schoolInfo}
                honorSettings={honorSettings}
                activeRole={activeRole}
                onNavigateToProfile={() => setCurrentPath('profil-sekolah')}
                onShowToast={showToast}
              />
            )}

            {currentPath === 'profil-sekolah' && (
              <SchoolProfileView
                schoolInfo={schoolInfo}
                onUpdateSchoolInfo={handleUpdateSchoolInfo}
                onNavigateToReport={() => setCurrentPath('laporan-dan-review-jurnal')}
                onShowToast={showToast}
              />
            )}

            {/* 1. Dashboard: Ringkasan Sekolah & Aktivitas Terbaru */}
            {currentPath === 'ringkasan-sekolah' && (
              <>
                {/* Alert & Countdown Banner */}
                <CountdownBanner
                  onCheckResidu={() => setResiduModalOpen(true)}
                  residuCount={liveResiduItems.length}
                  validPct={liveValidPct}
                />

                {/* 8 Core Metric Cards Grid */}
                <MetricCardsGrid
                  gtkList={gtkList}
                  siswaList={siswaList}
                  rombelList={rombelList}
                  journals={journals}
                  onCardClick={handleMetricCardClick}
                />

                {/* Main Section: 2 Columns Operational Detail */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg">
                  {/* Left Column (7 Cols): Visual Analytics, PIP Stepper, JTM Status */}
                  <div className="lg:col-span-7 flex flex-col gap-space-lg">
                    <StudentDistributionCard
                      siswaList={siswaList}
                      rombelList={rombelList}
                    />
                    <JTMStatusCard
                      gtkList={gtkList}
                      onManageJTM={() => setCurrentPath('rombel-dan-kalkulator-jtm')}
                      onDetailDistribusi={() => setCurrentPath('linieritas-sertifikasi')}
                    />
                    <PIPPipelineCard
                      siswaList={siswaList}
                      onPrintSPTJM={handlePrintSPTJM}
                    />
                  </div>

                  {/* Right Column (5 Cols): Timeline & Quick Deadlines */}
                  <div className="lg:col-span-5 flex flex-col gap-space-lg">
                    <DeadlineListCard
                      onViewAllCalendar={() => setCurrentPath('kalender-dan-deadline')}
                    />
                    <ActivityTimelineCard
                      activities={activities}
                    />
                    <QuickActionsCard onAction={handleQuickAction} />
                  </div>
                </div>
              </>
            )}

            {currentPath === 'aktivitas-terbaru' && (
              <AktivitasTerbaruView
                onShowToast={showToast}
                onNavigateToJurnal={() => setCurrentPath('input-dan-riwayat-jurnal')}
                activities={activities}
              />
            )}

            {currentPath === 'bank-skills-ops' && (
              <OperatorSkillsView
                onShowToast={showToast}
                onNavigateToJurnal={() => setCurrentPath('input-dan-riwayat-jurnal')}
              />
            )}

            {/* 2. Data Master Views */}
            {[
              'data-gtk',
              'data-peserta-didik',
              'data-rombel',
              'mata-pelajaran-dan-kurikulum'
            ].includes(currentPath) && (
                <MasterDataView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  onShowToast={showToast}
                  onNavigateToJurnal={() => setCurrentPath('input-dan-riwayat-jurnal')}
                  onNavigateToAiSimulator={() => setCurrentPath('simulasi-ai-jtm')}
                  onSyncAllData={() => syncAllData(false)}
                  isCloudSyncing={isCloudSyncing}
                  gtkList={gtkList}
                  setGtkList={setGtkList}
                  siswaList={siswaList}
                  setSiswaList={setSiswaList}
                  rombelList={rombelList}
                  setRombelList={setRombelList}
                  mapelList={mapelList}
                  setMapelList={setMapelList}
                />
              )}

            {/* 3. Manajemen Kurikulum Views */}
            {[
              'simulasi-ai-jtm',
              'rombel-dan-kalkulator-jtm',
              'distribusi-mengajar',
              'linieritas-sertifikasi'
            ].includes(currentPath) && (
                <KurikulumView
                  subType={currentPath as any}
                  onShowToast={showToast}
                  gtkList={gtkList}
                  setGtkList={setGtkList}
                  rombelList={rombelList}
                  mapelList={mapelList}
                  schoolInfo={schoolInfo}
                  simulasiDrafts={simulasiJtmDrafts}
                  onUpdateSimulasiDrafts={(nextDrafts) => {
                    setSimulasiJtmDrafts(nextDrafts);
                    try {
                      localStorage.setItem('simops_simulasi_jtm', JSON.stringify(nextDrafts));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  onNavigateToGtk={() => setCurrentPath('data-gtk')}
                  onAddActivity={(title, desc) => {
                    const newAct: ActivityLog = {
                      id: `act-${Date.now()}`,
                      title,
                      time: 'Baru saja',
                      description: desc,
                      dotColor: 'bg-indigo-500'
                    };
                    setActivities((prev) => [newAct, ...prev]);
                  }}
                />
              )}

            {/* 4. Integrasi Dapodik Views */}
            {[
              'koneksi-dan-sinkronisasi',
              'quick-links-portal-pusat'
            ].includes(currentPath) && (
                <DapodikView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  onShowToast={showToast}
                  onNavigateToJurnal={() => setCurrentPath('input-dan-riwayat-jurnal')}
                  gtkCount={gtkList.length}
                  siswaCount={siswaList.length}
                  rombelCount={rombelList.length}
                  mapelCount={mapelList.length}
                  residuCount={liveResiduItems.length}
                  syncEngine={syncEngine}
                  cloudSyncedAt={cloudSyncedAt}
                  onSyncAllData={() => syncAllData(false)}
                />
              )}

            {/* 5. Program PIP Views */}
            {[
              'manajemen-pip',
              'surat-dan-kuasa-kolektif'
            ].includes(currentPath) && (
                <PipManagementView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  onShowToast={showToast}
                  siswaList={siswaList}
                />
              )}

            {/* 6. E-Arsip & Generator Views */}
            {[
              'e-arsip-digital-dokumen',
              'generator-sk-dan-surat'
            ].includes(currentPath) && (
                <ArsipGeneratorView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  onShowToast={showToast}
                />
              )}

            {/* 7. Laporan & Jadwal Views */}
            {[
              'reporting-center',
              'kalender-dan-deadline',
              'konfigurasi-sistem'
            ].includes(currentPath) && (
                <LaporanJadwalView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  onShowToast={showToast}
                  onNavigateToJurnal={() => setCurrentPath('laporan-dan-review-jurnal')}
                  onClearAllDatabase={handleClearAllDatabase}
                  onResetFactoryDatabase={handleResetFactoryDatabase}
                  onExportDatabaseJson={handleExportDatabaseJson}
                  onImportDatabaseJson={handleImportDatabaseJson}
                  onMigrateToSupabase={handleMigrateToSupabase}
                  onPullFromSupabase={handlePullFromSupabase}
                  onRestoreServerBackup={handleRestoreServerBackup}
                  syncEngine={syncEngine}
                  databaseStats={{
                    totalGtk: gtkList.length,
                    totalSiswa: siswaList.length,
                    totalRombel: rombelList.length,
                    totalMapel: mapelList.length,
                    totalJournals: journals.length
                  }}
                />
              )}

            {/* 8. Keuangan & Bendahara Views */}
            {[
              'tunggakan-dan-spp',
              'riwayat-kwitansi-bayar',
              'rekap-surat-tunggakan',
              'slip-honor-guru',
              'jurnal-bendahara',
              'jurnal-kerja-bendahara'
            ].includes(currentPath) && (
                <BendaharaKeuanganView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  gtkList={gtkList}
                  siswaList={siswaList}
                  rombelList={rombelList}
                  transaksiList={transaksiList}
                  paymentOverrides={paymentOverrides}
                  honorSettings={honorSettings}
                  honorOverrides={honorOverrides}
                  jurnalKasList={jurnalKasList}
                  jurnalKerjaBendahara={jurnalKerjaBendahara}
                  activeRole={activeRole}
                  onUpdateTransaksi={(newList) => {
                    setTransaksiList(newList);
                    try {
                      localStorage.setItem('simops_keuangan_transaksi', JSON.stringify(newList));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  onUpdateOverrides={(newOverrides) => {
                    setPaymentOverrides(newOverrides);
                    try {
                      localStorage.setItem('simops_keuangan_overrides', JSON.stringify(newOverrides));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  onUpdateHonorSettings={(newSettings) => {
                    setHonorSettings(newSettings);
                    try {
                      localStorage.setItem('simops_honor_settings', JSON.stringify(newSettings));
                    } catch (e) {
                      console.error(e);
                    }
                    const cleanNama = newSettings.namaBendahara?.trim() || '';
                    const nextTreasurerName =
                      cleanNama.toLowerCase() === 'bendahara sma nu kaplongan' ? '' : cleanNama;
                    const nextTreasurerNip = newSettings.nipBendahara?.trim() || '-';
                    if (
                      nextTreasurerName !== (schoolInfo.treasurerName || '') ||
                      nextTreasurerNip !== (schoolInfo.treasurerNip || '-')
                    ) {
                      const nextSchool = {
                        ...schoolInfo,
                        treasurerName: nextTreasurerName,
                        treasurerNip: nextTreasurerNip,
                      };
                      setSchoolInfo(nextSchool);
                      try {
                        localStorage.setItem('simops_school_info', JSON.stringify(nextSchool));
                      } catch (err) {
                        console.error(err);
                      }
                    }
                  }}
                  onUpdateHonorOverrides={(newHonorOverrides) => {
                    setHonorOverrides(newHonorOverrides);
                    try {
                      localStorage.setItem('simops_honor_overrides', JSON.stringify(newHonorOverrides));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  onUpdateJurnalKas={(newKas) => {
                    setJurnalKasList(newKas);
                    try {
                      localStorage.setItem('simops_jurnal_kas', JSON.stringify(newKas));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  onUpdateJurnalKerja={(newKerja) => {
                    setJurnalKerjaBendahara(newKerja);
                    try {
                      localStorage.setItem('simops_jurnal_kerja_bendahara', JSON.stringify(newKerja));
                    } catch (e) {
                      console.error(e);
                    }
                  }}
                  isCloudSyncing={isCloudSyncing}
                  cloudSyncedAt={cloudSyncedAt}
                  syncEngine={syncEngine}
                  onManualSync={() => syncFromCloud(true)}
                  onShowToast={showToast}
                  onNavigateToSiswa={() => setCurrentPath('data-peserta-didik')}
                  onAddActivity={(title, desc) => {
                    const newAct: ActivityLog = {
                      id: `act-${Date.now()}`,
                      title,
                      time: 'Baru saja',
                      description: desc,
                      dotColor: 'bg-emerald-500'
                    };
                    setActivities((prev) => [newAct, ...prev]);
                  }}
                />
              )}

            {/* 9. Kehumasan (Humas) Views */}
            {[
              'humas-perizinan',
              'humas-studi-kampus',
              'humas-kemitraan',
              'humas-agenda',
              'humas-publikasi',
              'humas-buku-tamu',
              'humas-laporan',
              'humas-spmb',
              'humas-surat',
              'humas-jurnal'
            ].includes(currentPath) && (
                <HumasView
                  subType={currentPath as any}
                  schoolInfo={schoolInfo}
                  tamuList={humasTamuList}
                  kemitraanList={humasKemitraanList}
                  publikasiList={humasPublikasiList}
                  jurnalHumasList={humasJurnalList}
                  perizinanList={humasPerizinanList}
                  studiKampusList={humasStudiKampusList}
                  agendaList={humasAgendaList}
                  onUpdateTamu={(items) => {
                    setHumasTamuList(items);
                    try { localStorage.setItem('simops_humas_tamu', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdateKemitraan={(items) => {
                    setHumasKemitraanList(items);
                    try { localStorage.setItem('simops_humas_kemitraan', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdatePublikasi={(items) => {
                    setHumasPublikasiList(items);
                    try { localStorage.setItem('simops_humas_publikasi', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdateJurnalHumas={(items) => {
                    setHumasJurnalList(items);
                    try { localStorage.setItem('simops_humas_jurnal', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdatePerizinan={(items) => {
                    setHumasPerizinanList(items);
                    try { localStorage.setItem('simops_humas_perizinan', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdateStudiKampus={(items) => {
                    setHumasStudiKampusList(items);
                    try { localStorage.setItem('simops_humas_studi_kampus', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onUpdateAgenda={(items) => {
                    setHumasAgendaList(items);
                    try { localStorage.setItem('simops_humas_agenda', JSON.stringify(items)); } catch (e) { console.error(e); }
                  }}
                  onNavigateTab={(path) => setCurrentPath(path)}
                  onUpdateSchoolInfo={handleUpdateSchoolInfo}
                  onShowToast={showToast}
                  onAddActivity={(title, desc) => {
                    const newAct: ActivityLog = {
                      id: `act-${Date.now()}`,
                      title,
                      time: 'Baru saja',
                      description: desc,
                      dotColor: 'bg-rose-500'
                    };
                    setActivities((prev) => [newAct, ...prev]);
                  }}
                />
              )}

          </div>
        </main>
      </div>

      {/* Modals rendered instantly */}
      {jurnalModalOpen && (
        <JurnalModal
          isOpen={jurnalModalOpen}
          onClose={() => setJurnalModalOpen(false)}
          onSubmit={(data) => {
            showToast(`Jurnal berhasil disimpan: "${data.uraian.slice(0, 30)}..."`);
          }}
        />
      )}

      {syncModalOpen && (
        <SyncModal
          isOpen={syncModalOpen}
          onClose={() => setSyncModalOpen(false)}
          onRunSyncAll={() => syncAllData(true)}
          gtkCount={gtkList.length}
          siswaCount={siswaList.length}
          rombelCount={rombelList.length}
          mapelCount={mapelList.length}
          journalCount={journals.length}
          syncEngine={syncEngine}
          cloudSyncedAt={cloudSyncedAt}
          onComplete={() => {
            showToast("Sinkronisasi menyeluruh lintas modul & server awan berhasil diperbarui!");
          }}
        />
      )}

      {residuModalOpen && (
        <ResiduModal
          isOpen={residuModalOpen}
          onClose={() => setResiduModalOpen(false)}
          siswaList={siswaList}
          gtkList={gtkList}
          onFixIssue={(kategori) => {
            setCurrentPath(kategori === 'GTK' ? 'data-gtk' : 'data-peserta-didik');
          }}
        />
      )}

      {/* PIN Security Unlock Modal */}
      {isPinPromptOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
            <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-400">shield_lock</span>
                <span className="font-bold text-sm">Verifikasi PIN Keamanan Operator</span>
              </div>
              <button
                type="button"
                onClick={() => setIsPinPromptOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
                title="Mode baca saja"
              >
                <span className="material-symbols-outlined text-base">close</span>
              </button>
            </div>
            <form onSubmit={handleVerifyPinUnlock} className="p-5 space-y-3 text-xs">
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                Kunci PIN Keamanan backend aktif. Masukkan PIN untuk mengizinkan penyimpanan dan sinkronisasi data ke cloud.
              </p>
              <input
                type="password"
                required
                autoFocus
                value={pinUnlockInput}
                onChange={(e) => setPinUnlockInput(e.target.value)}
                placeholder="Masukkan PIN Operator..."
                className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono text-sm tracking-widest"
              />
              {pinUnlockError && (
                <div className="p-2 rounded-lg bg-rose-50 text-rose-700 font-semibold">{pinUnlockError}</div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsPinPromptOpen(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Baca Saja
                </button>
                <button
                  type="submit"
                  disabled={isPinUnlocking}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer disabled:opacity-50"
                >
                  {isPinUnlocking ? 'Memverifikasi...' : 'Buka Kunci'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-inverse-surface text-inverse-on-surface px-4 py-3 rounded-xl shadow-xl border border-white/10 animate-bounce">
          <span className="material-symbols-outlined text-tertiary-fixed text-xl">info</span>
          <span className="text-body-sm font-medium">{toastMessage}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-outline-variant hover:text-white"
          >
            <span className="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
      )}
    </div>
  );
};
export default App;
