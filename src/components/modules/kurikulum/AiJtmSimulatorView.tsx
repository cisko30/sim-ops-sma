import React, { useState, useMemo, useEffect } from 'react';
import {
  GTKItem,
  MapelItem,
  RombelItem,
  DAPODIK_TUGAS_TAMBAHAN_LIST,
  isValidRombelName
} from '../../../data/modulesData';
import { SchoolInfo } from '../../../types';
import {
  SimulationTeacherDraft,
  SimulationConfig,
  SECONDARY_DUTY_POOL,
  computeDraftTotals,
  inferMapelInfo,
  buildInitialDraftsFromGtk,
  runAiJtmSimulation,
  draftToGtkItem,
  fetchOptionalGeminiInsight
} from '../../../utils/aiJtmSimulator';
import { KopSuratSlip } from '../finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';

interface AiJtmSimulatorViewProps {
  schoolInfo?: SchoolInfo;
  gtkList: GTKItem[];
  onApplyToGtkList: (nextGtkList: GTKItem[]) => void;
  rombelList?: RombelItem[];
  mapelList?: MapelItem[];
  simulasiDrafts?: SimulationTeacherDraft[];
  onUpdateSimulasiDrafts?: (drafts: SimulationTeacherDraft[]) => void;
  onNavigateToGtk?: () => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
}

const AI_PROMPT_PRESETS = [
  {
    label: 'Validkan Semua Guru Sertifikasi (24+ JP)',
    prompt: 'Prioritaskan seluruh guru bersertifikasi valid minimal 24 JP dengan kombinasi Tatap Muka dan Tugas Tambahan Kepmendikdasmen 221/P/2025.'
  },
  {
    label: 'Skenario Penuh 30 Rombel SMA',
    prompt: 'Gunakan kapasitas penuh 30 rombel SMA NU Kaplongan dan penuhi minimal 12 JP tatap muka dulu sebelum tugas tambahan.'
  },
  {
    label: 'Skenario Hemat Jam (Pas 24 JP)',
    prompt: 'Usahakan 24 JP pas tanpa overload agar pembagian jam adil ke semua mapel.'
  },
  {
    label: 'Optimasi Tugas Tambahan & P5',
    prompt: 'Maksimalkan tugas tambahan duluan seperti Kepala Perpustakaan, Kepala Lab, Wali Kelas, dan Koordinator P5 untuk menambal kekurangan jam.'
  }
];

export const AiJtmSimulatorView: React.FC<AiJtmSimulatorViewProps> = ({
  schoolInfo,
  gtkList = [],
  onApplyToGtkList,
  rombelList = [],
  mapelList = [],
  simulasiDrafts,
  onUpdateSimulasiDrafts,
  onNavigateToGtk,
  onShowToast,
  onAddActivity
}) => {
  const cleanRombelList = useMemo(
    () => rombelList.filter((r) => isValidRombelName(r.namaRombel)),
    [rombelList]
  );
  const defaultRombelCount = cleanRombelList.length >= 3 ? cleanRombelList.length : 10;
  const [hasCustomRombelCount, setHasCustomRombelCount] = useState(false);

  const [config, setConfig] = useState<SimulationConfig>({
    totalRombelsSchool: defaultRombelCount,
    maxWakaCount: 3,
    maxLabHeadCount: 2,
    maxPerpusHeadCount: 1,
    maxTppkCount: 2,
    maxKombelCount: 3,
    maxP5CoordinatorCount: 4,
    prioritizeCertifiedFirst: true,
    preferTmBeforeDuty: true,
    targetOptimalJp: 24,
    aiPromptDirective: ''
  });

  useEffect(() => {
    if (!hasCustomRombelCount && cleanRombelList.length >= 3 && config.totalRombelsSchool !== cleanRombelList.length) {
      setConfig((prev) => ({ ...prev, totalRombelsSchool: cleanRombelList.length }));
    }
  }, [cleanRombelList.length, hasCustomRombelCount, config.totalRombelsSchool]);

  // Sandbox drafts state (persisted via parent or local state)
  const [hasModifiedDrafts, setHasModifiedDrafts] = useState<boolean>(false);
  const [localDrafts, setLocalDrafts] = useState<SimulationTeacherDraft[]>(() => {
    if (simulasiDrafts && simulasiDrafts.length > 0) return simulasiDrafts;
    return buildInitialDraftsFromGtk(gtkList, mapelList);
  });

  useEffect(() => {
    if (!hasModifiedDrafts && localDrafts.length === 0 && (!simulasiDrafts || simulasiDrafts.length === 0) && gtkList.length > 0) {
      setLocalDrafts(buildInitialDraftsFromGtk(gtkList, mapelList));
    }
  }, [gtkList, mapelList, hasModifiedDrafts, localDrafts.length, simulasiDrafts]);

  const activeDrafts = simulasiDrafts && simulasiDrafts.length > 0 ? simulasiDrafts : localDrafts;

  const commitDrafts = (next: SimulationTeacherDraft[]) => {
    setHasModifiedDrafts(true);
    setLocalDrafts(next);
    onUpdateSimulasiDrafts?.(next);
  };

  // Last AI run diagnostics
  const [lastAiReport, setLastAiReport] = useState<{
    appliedDirectives: string[];
    executiveSummary: string[];
    ranAt: string;
  } | null>(null);

  // Filters & UI states
  const [filterMode, setFilterMode] = useState<'ALL' | 'SERTIFIKASI' | 'DRAFT_BARU' | 'BERMASALAH'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedRowId, setExpandedRowId] = useState<string | null>(null);
  const [isPrintPreview, setIsPrintPreview] = useState<boolean>(false);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('ops_kepsek');

  // Modal: Tambah Calon Guru (Pra-GTK)
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [newCandidate, setNewCandidate] = useState({
    nama: '',
    nipNuptk: '-',
    statusKepegawaian: 'GTY' as 'PNS' | 'PPPK' | 'GTY' | 'Honor Sekolah',
    mapelUtama: mapelList[0]?.namaMapel || 'Sejarah Indonesia',
    sertifikasi: 'Sudah Sertifikasi' as 'Sudah Sertifikasi' | 'Belum',
    jpPerRombel: mapelList[0]?.alokasiJp || 2,
    rombelCount: 6
  });

  // Optional Gemini Cloud AI
  const [showGeminiBox, setShowGeminiBox] = useState<boolean>(false);
  const [geminiApiKey, setGeminiApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem('simops_optional_gemini_key') || '';
    } catch {
      return '';
    }
  });
  const [geminiNarrative, setGeminiNarrative] = useState<string>('');
  const [isGeminiLoading, setIsGeminiLoading] = useState<boolean>(false);

  // Live computed analysis from current sandbox drafts (even before clicking AI run)
  const liveStats = useMemo(() => {
    const simulatedEval = runAiJtmSimulation(activeDrafts, mapelList, config, cleanRombelList);
    // Keep user's manual edits for table display, only borrow mapel & duty metrics
    const certified = activeDrafts.filter((d) => d.sertifikasi === 'Sudah Sertifikasi');
    let validCertified = 0;
    let criticalCertified = 0;
    let draftOnlyCount = 0;

    activeDrafts.forEach((d) => {
      if (!d.sourceGtkId) draftOnlyCount++;
      if (d.sertifikasi === 'Sudah Sertifikasi') {
        const c = computeDraftTotals(d);
        if (c.isValidSktp) validCertified++;
        else criticalCertified++;
      }
    });

    const wakaIds = ['waka_kurikulum', 'waka_kesiswaan', 'waka_sarpras'];
    const usedCount = (ids: string[]) =>
      activeDrafts.filter(
        (d) => ids.includes(d.primaryDutyId) || d.secondaryDutyIds.some((s) => ids.includes(s))
      ).length;

    return {
      totalTeachers: activeDrafts.length,
      certifiedCount: certified.length,
      validCertified,
      criticalCertified,
      draftOnlyCount,
      mapelQuotas: simulatedEval.mapelQuotas,
      dutySlots: [
        { roleLabel: 'Waka (12 JP)', used: usedCount(wakaIds), capacity: config.maxWakaCount },
        { roleLabel: 'Ka.Lab (12 JP)', used: usedCount(['kepala_lab']), capacity: config.maxLabHeadCount },
        { roleLabel: 'Ka.Perpus (12 JP)', used: usedCount(['kepala_perpus']), capacity: config.maxPerpusHeadCount },
        { roleLabel: 'Wali Kelas (2 JP)', used: usedCount(['wali_kelas']), capacity: config.totalRombelsSchool },
        {
          roleLabel: 'Koord. P5 (2-6 JP)',
          used: usedCount(['koordinator_p5_1', 'koordinator_p5_2', 'koordinator_p5_3']),
          capacity: config.maxP5CoordinatorCount
        }
      ]
    };
  }, [activeDrafts, mapelList, config, cleanRombelList]);

  // Run Full AI Optimization across sandbox
  const handleRunAiSimulation = (overridePrompt?: string) => {
    const activeConfig =
      overridePrompt !== undefined ? { ...config, aiPromptDirective: overridePrompt } : config;
    if (overridePrompt !== undefined) {
      setConfig(activeConfig);
    }

    if (activeDrafts.length === 0) {
      onShowToast('Daftar simulasi masih kosong. Muat dari Data GTK atau tambahkan calon guru terlebih dahulu.');
      return;
    }

    const result = runAiJtmSimulation(activeDrafts, mapelList, activeConfig, cleanRombelList);
    commitDrafts(result.drafts);
    setLastAiReport({
      appliedDirectives: result.appliedDirectives,
      executiveSummary: result.executiveSummary,
      ranAt: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    });
    onShowToast(
      `Simulasi AI selesai! ${result.validCertifiedCount} dari ${result.totalCertified} guru sertifikasi dinyatakan VALID (24+ JP).`
    );
  };

  const handleLoadFromGtk = (onlyCertified: boolean) => {
    const rebuilt = buildInitialDraftsFromGtk(gtkList, mapelList);
    const filtered = onlyCertified
      ? rebuilt.filter((d) => d.sertifikasi === 'Sudah Sertifikasi')
      : rebuilt;
    commitDrafts(filtered);
    setLastAiReport(null);
    onShowToast(
      onlyCertified
        ? `${filtered.length} guru sertifikasi dari Data GTK dimuat ke sandbox simulasi.`
        : `${filtered.length} GTK pengajar dimuat ke sandbox simulasi.`
    );
  };

  const handleAddCandidate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCandidate.nama.trim()) return;
    const info = inferMapelInfo(newCandidate.mapelUtama, mapelList);
    const draft: SimulationTeacherDraft = {
      id: `sim-draft-${Date.now()}`,
      nama: newCandidate.nama.trim(),
      nipNuptk: newCandidate.nipNuptk.trim() || '-',
      jenisPtk: 'Guru Mapel',
      statusKepegawaian: newCandidate.statusKepegawaian,
      mapelUtama: newCandidate.mapelUtama.trim(),
      sertifikasi: newCandidate.sertifikasi,
      jpPerRombel: Math.max(1, Number(newCandidate.jpPerRombel) || info.jpPerRombel),
      targetFase: info.targetFase,
      rombelCount: Math.max(0, Number(newCandidate.rombelCount) || 0),
      rombelList: [],
      primaryDutyId: 'none',
      secondaryDutyIds: [],
      lockAssignment: false
    };
    commitDrafts([draft, ...activeDrafts]);
    setIsAddModalOpen(false);
    setNewCandidate({
      ...newCandidate,
      nama: '',
      nipNuptk: '-'
    });
    onShowToast(`Calon guru "${draft.nama}" (Pra-GTK) ditambahkan ke simulasi! Klik "Simulasikan dengan AI" untuk optimasi.`);
  };

  const updateSingleDraft = (id: string, patch: Partial<SimulationTeacherDraft>) => {
    const next = activeDrafts.map((d) => (d.id === id ? { ...d, ...patch } : d));
    commitDrafts(next);
  };

  const toggleSecondaryDuty = (id: string, dutyId: string) => {
    const draft = activeDrafts.find((d) => d.id === id);
    if (!draft) return;
    const exists = draft.secondaryDutyIds.includes(dutyId);
    let nextSecondary: string[];
    if (exists) {
      nextSecondary = draft.secondaryDutyIds.filter((s) => s !== dutyId);
    } else {
      // Pastikan hanya 1 varian Koordinator P5 aktif per guru
      const filtered = dutyId.startsWith('koordinator_p5')
        ? draft.secondaryDutyIds.filter((s) => !s.startsWith('koordinator_p5'))
        : draft.secondaryDutyIds;
      nextSecondary = [...filtered, dutyId];
    }
    updateSingleDraft(id, { secondaryDutyIds: nextSecondary });
  };

  const handleDeleteDraft = (id: string, nama: string) => {
    commitDrafts(activeDrafts.filter((d) => d.id !== id));
    onShowToast(`"${nama}" dihapus dari daftar simulasi.`);
  };

  // Apply single row simulation to real Data GTK
  const handleApplySingleToGtk = (draft: SimulationTeacherDraft) => {
    const existing = draft.sourceGtkId
      ? gtkList.find((g) => g.id === draft.sourceGtkId)
      : gtkList.find((g) => g.nama.toLowerCase() === draft.nama.toLowerCase());

    const converted = draftToGtkItem(draft, existing);
    let nextGtkList: GTKItem[];
    if (existing) {
      nextGtkList = gtkList.map((g) => (g.id === existing.id ? converted : g));
    } else {
      nextGtkList = [converted, ...gtkList];
      // Tandai draft sekarang tertaut ke GTK baru
      updateSingleDraft(draft.id, { sourceGtkId: converted.id });
    }

    onApplyToGtkList(nextGtkList);
    onAddActivity?.(
      'Simulasi AI Diterapkan ke Data GTK',
      `${converted.nama}: ${converted.jtmTatapMuka} JP TM + ${converted.jtmTugasTambahan} JP TT = ${converted.totalJtm} JP (${converted.statusInfoGtk})`
    );
    onShowToast(
      existing
        ? `Data GTK "${converted.nama}" diperbarui (${converted.totalJtm} JP • ${converted.statusInfoGtk}).`
        : `Calon guru "${converted.nama}" berhasil dimasukkan ke Data GTK (${converted.totalJtm} JP)!`
    );
  };

  // Apply ALL valid simulated teachers (or all certified valid) into Master Data GTK
  const handleApplyAllValidToGtk = () => {
    const validDrafts = activeDrafts.filter((d) => computeDraftTotals(d).isValidSktp);
    if (validDrafts.length === 0) {
      onShowToast('Belum ada guru dengan status VALID (24-40 JP) untuk diterapkan ke Data GTK.');
      return;
    }

    const updatedCount = validDrafts.filter(
      (d) =>
        d.sourceGtkId && gtkList.some((g) => g.id === d.sourceGtkId)
    ).length;
    const insertedCount = validDrafts.length - updatedCount;

    if (
      !window.confirm(
        `Terapkan ${validDrafts.length} guru VALID ke Master Data GTK?\n\n• ${updatedCount} GTK yang sudah ada akan diperbarui jam & tugas tambahannya.\n• ${insertedCount} calon guru baru (Pra-GTK) akan ditambahkan ke Data GTK.`
      )
    ) {
      return;
    }

    let workingGtk = [...gtkList];
    const updatedDraftLinks: Record<string, string> = {};

    validDrafts.forEach((draft) => {
      const existing = draft.sourceGtkId
        ? workingGtk.find((g) => g.id === draft.sourceGtkId)
        : workingGtk.find((g) => g.nama.toLowerCase() === draft.nama.toLowerCase());
      const converted = draftToGtkItem(draft, existing);
      if (existing) {
        workingGtk = workingGtk.map((g) => (g.id === existing.id ? converted : g));
      } else {
        workingGtk = [converted, ...workingGtk];
      }
      updatedDraftLinks[draft.id] = converted.id;
    });

    onApplyToGtkList(workingGtk);
    commitDrafts(
      activeDrafts.map((d) =>
        updatedDraftLinks[d.id] ? { ...d, sourceGtkId: updatedDraftLinks[d.id] } : d
      )
    );
    onAddActivity?.(
      'Penerapan Masal Simulasi AI JTM ke Data GTK',
      `${validDrafts.length} guru VALID diterapkan ke Data GTK (${updatedCount} diperbarui, ${insertedCount} baru).`
    );
    onShowToast(
      `Berhasil menerapkan ${validDrafts.length} guru VALID ke Master Data GTK (${updatedCount} diperbarui, ${insertedCount} baru)!`
    );
  };

  const handleRunGeminiReview = async () => {
    if (!geminiApiKey.trim()) {
      onShowToast('Masukkan Gemini API Key terlebih dahulu untuk ulasan AI Cloud.');
      return;
    }
    try {
      localStorage.setItem('simops_optional_gemini_key', geminiApiKey.trim());
    } catch {
      // ignore storage error
    }
    setIsGeminiLoading(true);
    try {
      const evalSnapshot = runAiJtmSimulation(activeDrafts, mapelList, config, cleanRombelList);
      const insight = await fetchOptionalGeminiInsight(geminiApiKey, evalSnapshot, config);
      setGeminiNarrative(insight);
      onShowToast('Analisis mendalam Gemini AI berhasil dibuat!');
    } catch (err: any) {
      onShowToast(err?.message || 'Gagal memanggil Gemini API.');
    } finally {
      setIsGeminiLoading(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Nama Guru',
      'NIP/NUPTK',
      'Sumber',
      'Status Pegawai',
      'Sertifikasi',
      'Mapel Utama',
      'JP/Rombel',
      'Jml Rombel',
      'JTM Tatap Muka',
      'Tugas Tambahan',
      'JTM Tugas Tambahan',
      'Total JTM',
      'Status Info GTK',
      'Analisis AI'
    ];
    const rows = activeDrafts.map((d) => {
      const c = computeDraftTotals(d);
      const item = draftToGtkItem(d);
      return [
        d.nama,
        d.nipNuptk,
        d.sourceGtkId ? 'Data GTK' : 'Calon Pra-GTK',
        d.statusKepegawaian,
        d.sertifikasi,
        d.mapelUtama,
        d.jpPerRombel,
        d.rombelCount,
        c.jtmTatapMuka,
        item.tugasTambahan,
        c.jtmTugasTambahan,
        c.totalJtm,
        c.statusLabel || 'Evaluasi',
        d.aiReasoning || '-'
      ];
    });
    const csv =
      '\uFEFF' +
      [
        headers.join(','),
        ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
      ].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Simulasi_AI_JTM_Sertifikasi_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowToast('Hasil simulasi AI berhasil diekspor ke CSV!');
  };

  const filteredDrafts = useMemo(() => {
    return activeDrafts.filter((d) => {
      const matchSearch =
        d.nama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.mapelUtama.toLowerCase().includes(searchQuery.toLowerCase()) ||
        d.nipNuptk.includes(searchQuery);
      if (!matchSearch) return false;
      if (filterMode === 'SERTIFIKASI') return d.sertifikasi === 'Sudah Sertifikasi';
      if (filterMode === 'DRAFT_BARU') return !d.sourceGtkId;
      if (filterMode === 'BERMASALAH') return !computeDraftTotals(d).isValidSktp;
      return true;
    });
  }, [activeDrafts, searchQuery, filterMode]);

  // ==================== RENDER PRINT PREVIEW A4 ====================
  if (isPrintPreview) {
    const tanggalCetak = new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsPrintPreview(false)}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            <span>Kembali ke Simulator AI</span>
          </button>

          <div className="flex items-center gap-2 flex-wrap">
            <SignatureFormatSelector
              value={sigMode}
              onChange={setSigMode}
              allowedModes={['ops_kepsek', 'kepsek_only', 'bendahara_kepsek', 'ops_bendahara_kepsek']}
              compact
            />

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

        <div
          id="printable-ai-simulasi"
          className="bg-white text-slate-900 rounded-2xl border border-surface-container shadow-md p-6 print:shadow-none print:border-none print:p-0 text-xs"
        >
          <KopSuratSlip schoolInfo={schoolInfo} />

          <div className="text-center space-y-0.5 mb-3">
            <h3 className="text-sm font-black uppercase tracking-wide text-slate-950 underline">
              RANCANGAN SIMULASI BEBAN KERJA &amp; TUGAS TAMBAHAN GURU SERTIFIKASI (PRA-INPUT GTK)
            </h3>
            <p className="text-[11px] font-bold text-slate-700">
              Basis Skenario: {config.totalRombelsSchool} Rombongan Belajar • Permendikdasmen No. 11/2025 &amp; Kepmendikdasmen No. 221/P/2025
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 p-2.5 bg-slate-50 border border-slate-400 rounded-lg text-[11px] mb-3">
            <div>
              <span className="text-slate-600 block">Guru Sertifikasi Valid SKTP:</span>
              <span className="font-black text-emerald-700 text-xs">
                {liveStats.validCertified} / {liveStats.certifiedCount} Guru
              </span>
            </div>
            <div>
              <span className="text-slate-600 block">Guru Baru (Belum di GTK):</span>
              <span className="font-black text-slate-900 text-xs">{liveStats.draftOnlyCount} Calon GTK</span>
            </div>
            <div>
              <span className="text-slate-600 block">Perlu Penambahan Jam:</span>
              <span className="font-black text-rose-700 text-xs">{liveStats.criticalCertified} Guru</span>
            </div>
          </div>

          <table className="w-full text-left border-collapse border border-slate-800 text-[10px] print:text-[7.5pt]">
            <thead>
              <tr className="bg-slate-100 font-bold text-slate-900 border-b-2 border-slate-800">
                <th className="border border-slate-700 py-1.5 px-1.5 text-center w-7">No</th>
                <th className="border border-slate-700 py-1.5 px-2">Nama Guru &amp; NUPTK</th>
                <th className="border border-slate-700 py-1.5 px-2">Mapel Utama &amp; Sertifikasi</th>
                <th className="border border-slate-700 py-1.5 px-1.5 text-center">Rombel &times; JP</th>
                <th className="border border-slate-700 py-1.5 px-1.5 text-center">Tatap Muka</th>
                <th className="border border-slate-700 py-1.5 px-2">Rekomendasi Tugas Tambahan</th>
                <th className="border border-slate-700 py-1.5 px-1.5 text-center">Total JTM</th>
                <th className="border border-slate-700 py-1.5 px-2 text-center">Status Info GTK</th>
              </tr>
            </thead>
            <tbody>
              {filteredDrafts.map((d, idx) => {
                const c = computeDraftTotals(d);
                const item = draftToGtkItem(d);
                return (
                  <tr key={d.id} className="border-b border-slate-400">
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                    <td className="border border-slate-700 py-1.5 px-2">
                      <div className="font-bold text-slate-950">{d.nama}</div>
                      <div className="text-[9px] text-slate-600 font-mono">
                        {d.nipNuptk} • {d.sourceGtkId ? 'Data GTK' : 'Calon Pra-GTK'}
                      </div>
                    </td>
                    <td className="border border-slate-700 py-1.5 px-2">
                      <div className="font-semibold">{d.mapelUtama}</div>
                      <div className="text-[9px] text-slate-600">{d.sertifikasi}</div>
                    </td>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">
                      {d.rombelCount} &times; {d.jpPerRombel}
                    </td>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono font-bold">
                      {c.jtmTatapMuka} JP
                    </td>
                    <td className="border border-slate-700 py-1.5 px-2">
                      {c.jtmTugasTambahan > 0 ? item.tugasTambahan : '-'}
                    </td>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono font-black">
                      {c.totalJtm} JP
                    </td>
                    <td className="border border-slate-700 py-1.5 px-2 text-center font-bold">
                      {c.isValidSktp ? 'VALID (24+ JP)' : c.statusLabel}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          <DocumentSignatureBlock
            mode={sigMode}
            schoolInfo={schoolInfo}
            dateText={tanggalCetak}
            operatorRoleLabel="Wakil Kepala Bid. Kurikulum / Operator"
            className="slip-signatures"
          />
        </div>
      </div>
    );
  }

  // ==================== RENDER MAIN AI SIMULATOR WORKSPACE ====================
  return (
    <div className="flex flex-col gap-5">
      {/* 1. AI COMMAND CENTER HERO */}
      <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white border border-indigo-500/30 shadow-lg space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 text-[10.5px] font-bold">
                <span className="material-symbols-outlined text-xs">auto_awesome</span>
                <span>SIM-OPS AI JTM PLANNER</span>
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[10.5px] font-bold">
                Permendikdasmen 11/2025 &amp; Kepmendikdasmen 221/P/2025
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-black tracking-tight">
              Simulasi AI Pembagian Jam &amp; Tugas Tambahan Guru Sertifikasi (Pra-Input GTK)
            </h2>
            <p className="text-xs text-indigo-100/80 max-w-3xl">
              Uji coba pembagian rombel dan tugas tambahan guru sertifikasi sebelum dimasukkan ke Master Data GTK. AI otomatis menghitung keseimbangan kuota mapel sekolah dan menambal kekurangan jam agar seluruh penerima SKTP valid <strong>&ge; 24 JP</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsAddModalOpen(true)}
              className="px-3.5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">person_add</span>
              <span>+ Tambah Calon Guru (Pra-GTK)</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunAiSimulation()}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-xs font-black flex items-center gap-1.5 shadow-md shadow-emerald-500/20 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">auto_awesome</span>
              <span>Simulasikan &amp; Optimalkan AI</span>
            </button>
          </div>
        </div>

        {/* AI Controls & Natural Language Prompt */}
        <div className="p-4 rounded-xl bg-white/5 border border-white/10 space-y-3">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            <div className="lg:col-span-7">
              <label className="text-[11px] font-bold text-indigo-200 block mb-1">
                Instruksi / Skenario AI (Bahasa Indonesia, Opsional):
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={config.aiPromptDirective}
                  onChange={(e) => setConfig({ ...config, aiPromptDirective: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleRunAiSimulation();
                    }
                  }}
                  placeholder="Contoh: Gunakan 30 rombel penuh, jadikan Bu Ratna Kepala Perpustakaan atau Koordinator P5..."
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-950/60 border border-indigo-400/30 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                />
                <button
                  type="button"
                  onClick={() => handleRunAiSimulation()}
                  className="px-3.5 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-xs font-bold shrink-0 cursor-pointer"
                >
                  Terapkan AI
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="text-[10.5px] font-semibold text-indigo-200 block mb-1">Rombel Sekolah</label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={3}
                    max={45}
                    value={config.totalRombelsSchool}
                    onChange={(e) => {
                      setHasCustomRombelCount(true);
                      setConfig({
                        ...config,
                        totalRombelsSchool: Math.max(3, Math.min(45, Number(e.target.value) || 10))
                      });
                    }}
                    className="w-full px-2.5 py-2 rounded-xl bg-slate-950/60 border border-indigo-400/30 text-xs font-bold text-center text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10.5px] font-semibold text-indigo-200 block mb-1">Maks Waka</label>
                <input
                  type="number"
                  min={0}
                  max={6}
                  value={config.maxWakaCount}
                  onChange={(e) => setConfig({ ...config, maxWakaCount: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950/60 border border-indigo-400/30 text-xs font-bold text-center text-white"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-semibold text-indigo-200 block mb-1">Maks Ka.Lab</label>
                <input
                  type="number"
                  min={0}
                  max={5}
                  value={config.maxLabHeadCount}
                  onChange={(e) =>
                    setConfig({ ...config, maxLabHeadCount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950/60 border border-indigo-400/30 text-xs font-bold text-center text-white"
                />
              </div>

              <div>
                <label className="text-[10.5px] font-semibold text-indigo-200 block mb-1">Maks Perpus</label>
                <input
                  type="number"
                  min={0}
                  max={3}
                  value={config.maxPerpusHeadCount}
                  onChange={(e) =>
                    setConfig({ ...config, maxPerpusHeadCount: Math.max(0, Number(e.target.value) || 0) })
                  }
                  className="w-full px-2.5 py-2 rounded-xl bg-slate-950/60 border border-indigo-400/30 text-xs font-bold text-center text-white"
                />
              </div>
            </div>
          </div>

          {/* Quick AI Strategy Preset Chips */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10.5px] font-bold text-indigo-200 mr-1">Preset Cepat AI:</span>
              {AI_PROMPT_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handleRunAiSimulation(p.prompt)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[10.5px] font-semibold text-indigo-100 cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setHasCustomRombelCount(true);
                  setConfig({ ...config, totalRombelsSchool: 30 });
                }}
                className={`px-2.5 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer ${
                  config.totalRombelsSchool === 30
                    ? 'bg-emerald-500/30 border-emerald-400 text-emerald-200'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/15'
                }`}
              >
                Target 30 Rombel
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowGeminiBox(!showGeminiBox)}
              className="text-[10.5px] text-indigo-300 hover:text-white underline font-semibold cursor-pointer"
            >
              {showGeminiBox ? 'Tutup Gemini AI Cloud' : 'Opsional: Review Naratif via Gemini API'}
            </button>
          </div>

          {showGeminiBox && (
            <div className="p-3 rounded-xl bg-slate-950/70 border border-indigo-400/30 space-y-2 text-xs">
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={geminiApiKey}
                  onChange={(e) => setGeminiApiKey(e.target.value)}
                  placeholder="Tempel Google Gemini API Key (opsional, disimpan hanya di browser Anda)..."
                  className="flex-1 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                />
                <button
                  type="button"
                  onClick={handleRunGeminiReview}
                  disabled={isGeminiLoading}
                  className="px-3.5 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-xs cursor-pointer"
                >
                  {isGeminiLoading ? 'Menganalisis...' : 'Minta Ulasan Gemini AI'}
                </button>
              </div>
              {geminiNarrative && (
                <div className="p-3 rounded-lg bg-slate-900/90 border border-sky-500/30 text-slate-100 whitespace-pre-wrap text-[11px] leading-relaxed">
                  {geminiNarrative}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* 2. KPI CARDS (GAMBARAN VALIDITAS SEBELUM INPUT GTK) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Total Guru Disimulasikan
          </span>
          <div className="text-2xl font-black text-primary dark:text-sky-400 mt-1">
            {liveStats.totalTeachers} Guru
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {liveStats.totalTeachers - liveStats.draftOnlyCount} dari GTK •{' '}
            <span className="font-bold text-indigo-600 dark:text-indigo-400">
              {liveStats.draftOnlyCount} Draft Pra-GTK
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Sertifikasi Valid (24–40 JP)
          </span>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">
            {liveStats.validCertified} / {liveStats.certifiedCount} Guru
          </div>
          <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
            {liveStats.certifiedCount > 0
              ? `${Math.round((liveStats.validCertified / liveStats.certifiedCount) * 100)}% siap terbit SKTP`
              : 'Belum ada guru sertifikasi di daftar'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Butuh Penyesuaian Jam
          </span>
          <div
            className={`text-2xl font-black mt-1 ${
              liveStats.criticalCertified > 0 ? 'text-rose-600' : 'text-emerald-600'
            }`}
          >
            {liveStats.criticalCertified} Guru
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {liveStats.criticalCertified > 0
              ? 'Kurang 24 JP / TM < 12 JP struktural'
              : 'Semua guru sertifikasi memenuhi batas aman'}
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Kuota Jabatan Terpakai
          </span>
          <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
            {liveStats.dutySlots.slice(0, 4).map((slot) => (
              <div key={slot.roleLabel} className="flex items-center justify-between">
                <span className="text-slate-500 truncate">{slot.roleLabel.split('(')[0].trim()}:</span>
                <span
                  className={`font-black ${
                    slot.used > slot.capacity ? 'text-rose-600' : 'text-primary dark:text-sky-400'
                  }`}
                >
                  {slot.used}/{slot.capacity}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 3. AI DIAGNOSTICS & MAPEL QUOTA OVERVIEW */}
      <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-bold text-xs uppercase tracking-wider text-primary dark:text-sky-400 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-base">psychology</span>
            <span>Gambaran Kebutuhan Rombel Mapel ({config.totalRombelsSchool} Rombel) &amp; Analisis AI</span>
          </h4>
          {lastAiReport && (
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
              Terakhir disimulasikan AI pukul {lastAiReport.ranAt}
            </span>
          )}
        </div>

        {lastAiReport && (
          <div className="p-3 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-1 text-xs text-slate-800 dark:text-slate-200">
            {lastAiReport.appliedDirectives.map((dir, i) => (
              <div key={i} className="flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-300">
                <span className="material-symbols-outlined text-sm">check_small</span>
                <span>{dir}</span>
              </div>
            ))}
            {lastAiReport.executiveSummary.map((line, i) => (
              <div key={i} className="flex items-start gap-1.5">
                <span className="material-symbols-outlined text-sm text-emerald-600 mt-0.5">insights</span>
                <span>{line}</span>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          {liveStats.mapelQuotas.map((mq) => (
            <div
              key={mq.mapelName}
              className={`px-3 py-1.5 rounded-xl border text-[11px] flex items-center gap-2 ${
                mq.status === 'Defisit Jam Mapel'
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              <span className="font-bold">{mq.mapelName}</span>
              <span className="font-mono text-[10.5px] opacity-80">
                ({mq.assignedHours}/{mq.totalSchoolHours} JP • {mq.certifiedCount} Serdik)
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* 4. MAIN SANDBOX MATRIX */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-4">
        {/* Toolbar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative min-w-[210px] flex-1 max-w-xs">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">
                search
              </span>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari guru atau mapel..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>

            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs border border-slate-200 dark:border-slate-700 flex-wrap">
              {[
                { id: 'ALL', label: `Semua (${activeDrafts.length})` },
                { id: 'SERTIFIKASI', label: `Sertifikasi (${liveStats.certifiedCount})` },
                { id: 'DRAFT_BARU', label: `Calon Pra-GTK (${liveStats.draftOnlyCount})` },
                { id: 'BERMASALAH', label: 'Belum Valid' }
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id as any)}
                  className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                    filterMode === tab.id
                      ? 'bg-primary text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handleLoadFromGtk(true)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              title="Muat ulang hanya guru bersertifikasi dari Master Data GTK"
            >
              Muat Sertifikasi GTK
            </button>

            <button
              type="button"
              onClick={() => handleLoadFromGtk(false)}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              title="Reset sandbox dengan semua data guru dari Master Data GTK"
            >
              Muat Semua GTK
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setIsPrintPreview(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Cetak Gambaran A4</span>
            </button>

            <button
              type="button"
              onClick={handleApplyAllValidToGtk}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">published_with_changes</span>
              <span>Terapkan Semua Valid ke GTK</span>
            </button>
          </div>
        </div>

        {/* Simulation Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3">Guru &amp; Status Pra-GTK</th>
                <th className="py-2.5 px-2">Mapel &amp; JP/Rombel</th>
                <th className="py-2.5 px-2 text-center">Rombel (TM)</th>
                <th className="py-2.5 px-3 min-w-[270px]">Tugas Tambahan (Aturan 2025)</th>
                <th className="py-2.5 px-2 text-center">Total JTM</th>
                <th className="py-2.5 px-2 text-center">Validitas Info GTK</th>
                <th className="py-2.5 px-2 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {filteredDrafts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500">
                    Belum ada guru pada filter ini. Klik <strong>+ Tambah Calon Guru (Pra-GTK)</strong> atau{' '}
                    <strong>Muat Semua GTK</strong>.
                  </td>
                </tr>
              ) : (
                filteredDrafts.map((d) => {
                  const c = computeDraftTotals(d);
                  const isExpanded = expandedRowId === d.id;

                  return (
                    <React.Fragment key={d.id}>
                      <tr
                        className={`transition-colors ${
                          d.lockAssignment
                            ? 'bg-indigo-50/40 dark:bg-indigo-950/20'
                            : 'hover:bg-slate-50/80 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3 px-3 align-top">
                          <div className="flex items-start gap-1.5">
                            <button
                              type="button"
                              onClick={() => updateSingleDraft(d.id, { lockAssignment: !d.lockAssignment })}
                              title={
                                d.lockAssignment
                                  ? 'Terkunci: AI tidak akan mengubah guru ini saat simulasi ulang'
                                  : 'Klik untuk kunci hasil simulasi guru ini'
                              }
                              className={`mt-0.5 cursor-pointer ${
                                d.lockAssignment ? 'text-indigo-600' : 'text-slate-300 hover:text-slate-500'
                              }`}
                            >
                              <span className="material-symbols-outlined text-base">
                                {d.lockAssignment ? 'lock' : 'lock_open'}
                              </span>
                            </button>
                            <div>
                              <div className="font-bold text-slate-900 dark:text-white">{d.nama}</div>
                              <div className="flex flex-wrap items-center gap-1 mt-1">
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold ${
                                    d.sourceGtkId
                                      ? 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                      : 'bg-indigo-100 text-indigo-800'
                                  }`}
                                >
                                  {d.sourceGtkId ? 'Terdaftar GTK' : 'Draft Pra-GTK'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateSingleDraft(d.id, {
                                      sertifikasi:
                                        d.sertifikasi === 'Sudah Sertifikasi' ? 'Belum' : 'Sudah Sertifikasi'
                                    })
                                  }
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold cursor-pointer ${
                                    d.sertifikasi === 'Sudah Sertifikasi'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                  title="Klik untuk ubah status Sertifikasi"
                                >
                                  {d.sertifikasi === 'Sudah Sertifikasi' ? 'Sertifikasi' : 'Belum Serdik'}
                                </button>
                                <span className="text-[10px] text-slate-400">{d.statusKepegawaian}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-2 align-top">
                          <div className="font-semibold text-slate-800 dark:text-slate-200">{d.mapelUtama}</div>
                          <div className="flex items-center gap-1 mt-1">
                            <span className="text-[10px] text-slate-500">JP/Rmb:</span>
                            <input
                              type="number"
                              min={1}
                              max={8}
                              value={d.jpPerRombel}
                              onChange={(e) =>
                                updateSingleDraft(d.id, { jpPerRombel: Math.max(1, Number(e.target.value) || 1) })
                              }
                              className="w-12 px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-center font-mono font-bold text-[11px]"
                            />
                          </div>
                        </td>

                        <td className="py-3 px-2 text-center align-top">
                          <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 rounded-lg p-0.5 border border-slate-200 dark:border-slate-700">
                            <button
                              type="button"
                              onClick={() =>
                                updateSingleDraft(d.id, { rombelCount: Math.max(0, d.rombelCount - 1) })
                              }
                              className="w-6 h-6 rounded hover:bg-white dark:hover:bg-slate-700 font-bold cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-7 font-mono font-black text-slate-900 dark:text-white">
                              {d.rombelCount}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateSingleDraft(d.id, { rombelCount: Math.min(30, d.rombelCount + 1) })
                              }
                              className="w-6 h-6 rounded hover:bg-white dark:hover:bg-slate-700 font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                          <div className="text-[10.5px] font-bold text-primary dark:text-sky-400 mt-1">
                            = {c.jtmTatapMuka} JP TM
                          </div>
                        </td>

                        <td className="py-3 px-3 align-top space-y-1.5">
                          <select
                            value={d.primaryDutyId}
                            onChange={(e) => updateSingleDraft(d.id, { primaryDutyId: e.target.value })}
                            className="w-full p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-[11px] font-semibold"
                          >
                            {DAPODIK_TUGAS_TAMBAHAN_LIST.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.nama}
                              </option>
                            ))}
                          </select>

                          <div className="flex flex-wrap gap-1">
                            {SECONDARY_DUTY_POOL.slice(0, 7).map((sec) => {
                              const active = d.secondaryDutyIds.includes(sec.id);
                              return (
                                <button
                                  key={sec.id}
                                  type="button"
                                  onClick={() => toggleSecondaryDuty(d.id, sec.id)}
                                  className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border cursor-pointer ${
                                    active
                                      ? 'bg-primary text-white border-primary'
                                      : 'bg-slate-50 dark:bg-slate-800 text-slate-500 border-slate-200 dark:border-slate-700 hover:border-primary/40'
                                  }`}
                                >
                                  {sec.shortLabel} +{sec.jam}
                                </button>
                              );
                            })}
                          </div>
                          {c.jtmTugasTambahan > 0 && (
                            <div className="text-[10px] font-bold text-amber-700 dark:text-amber-400">
                              Total Tugas Tambahan: +{c.jtmTugasTambahan} JP
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-2 text-center align-top">
                          <div className="text-base font-black font-mono text-slate-900 dark:text-white">
                            {c.totalJtm} JP
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            {c.jtmTatapMuka} + {c.jtmTugasTambahan}
                          </div>
                        </td>

                        <td className="py-3 px-2 text-center align-top">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold ${
                              c.isValidSktp
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                : c.isOverload
                                  ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                  : 'bg-rose-100 text-rose-800 border border-rose-200'
                            }`}
                          >
                            <span className="material-symbols-outlined text-xs">
                              {c.isValidSktp ? 'verified' : 'warning'}
                            </span>
                            <span>{c.statusLabel}</span>
                          </span>
                          {d.aiReasoning && (
                            <button
                              type="button"
                              onClick={() => setExpandedRowId(isExpanded ? null : d.id)}
                              className="block mx-auto mt-1 text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline font-semibold cursor-pointer"
                            >
                              {isExpanded ? 'Tutup AI Note' : 'Lihat Alasan AI'}
                            </button>
                          )}
                        </td>

                        <td className="py-3 px-2 text-center align-top">
                          <div className="flex flex-col gap-1 items-center">
                            <button
                              type="button"
                              onClick={() => handleApplySingleToGtk(d)}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10.5px] font-bold cursor-pointer whitespace-nowrap"
                              title={
                                d.sourceGtkId
                                  ? 'Simpan hasil simulasi ke GTK ini'
                                  : 'Masukkan calon guru ini ke Master Data GTK'
                              }
                            >
                              {d.sourceGtkId ? 'Update GTK' : 'Input ke GTK'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteDraft(d.id, d.nama)}
                              className="text-[10px] text-rose-600 hover:underline cursor-pointer"
                            >
                              Hapus Draft
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-indigo-50/50 dark:bg-indigo-950/20">
                          <td colSpan={7} className="px-4 py-2.5 text-[11px] space-y-1">
                            <div className="font-bold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                              <span className="material-symbols-outlined text-sm">auto_awesome</span>
                              <span>Analisis &amp; Rekomendasi AI:</span>
                            </div>
                            <p className="text-slate-700 dark:text-slate-200">{d.aiReasoning}</p>
                            {d.aiWarnings && d.aiWarnings.length > 0 && (
                              <div className="text-rose-700 dark:text-rose-400 font-semibold">
                                Catatan Regulasi: {d.aiWarnings.join(' ')}
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Bottom Footer Link to Data GTK */}
        <div className="pt-3 border-t border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="text-slate-500">
            Catatan: Perubahan di tabel ini bersifat <strong>simulasi (sandbox)</strong> hingga Anda menekan{' '}
            <strong>Input ke GTK / Terapkan Semua Valid ke GTK</strong>.
          </div>
          {onNavigateToGtk && (
            <button
              type="button"
              onClick={onNavigateToGtk}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-primary dark:text-sky-400 font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span>Buka Master Data GTK</span>
              <span className="material-symbols-outlined text-sm">arrow_forward</span>
            </button>
          )}
        </div>
      </div>

      {/* MODAL: TAMBAH CALON GURU / DRAFT PRA-GTK */}
      {isAddModalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-base text-primary">person_add</span>
                  <span>Tambah Calon Guru ke Simulasi (Pra-GTK)</span>
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Belum masuk Data GTK asli — aman untuk uji coba pembagian jam.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleAddCandidate} className="p-4 space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Nama Lengkap &amp; Gelar</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={newCandidate.nama}
                  onChange={(e) => setNewCandidate({ ...newCandidate, nama: e.target.value })}
                  placeholder="Contoh: Nurhayati, S.Pd"
                  className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">NIP / NUPTK</label>
                  <input
                    type="text"
                    value={newCandidate.nipNuptk}
                    onChange={(e) => setNewCandidate({ ...newCandidate, nipNuptk: e.target.value })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Status Kepegawaian</label>
                  <select
                    value={newCandidate.statusKepegawaian}
                    onChange={(e) =>
                      setNewCandidate({ ...newCandidate, statusKepegawaian: e.target.value as any })
                    }
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    <option value="GTY">GTY</option>
                    <option value="PNS">PNS</option>
                    <option value="PPPK">PPPK</option>
                    <option value="Honor Sekolah">Honor Sekolah</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold block mb-1">Mata Pelajaran Utama</label>
                <input
                  type="text"
                  list="mapel-sim-suggestions"
                  required
                  value={newCandidate.mapelUtama}
                  onChange={(e) => {
                    const val = e.target.value;
                    const info = inferMapelInfo(val, mapelList);
                    setNewCandidate({
                      ...newCandidate,
                      mapelUtama: val,
                      jpPerRombel: info.jpPerRombel
                    });
                  }}
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                />
                <datalist id="mapel-sim-suggestions">
                  {mapelList.map((m) => (
                    <option key={m.id} value={m.namaMapel} />
                  ))}
                </datalist>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-bold block mb-1">Sertifikasi</label>
                  <select
                    value={newCandidate.sertifikasi}
                    onChange={(e) =>
                      setNewCandidate({ ...newCandidate, sertifikasi: e.target.value as any })
                    }
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold"
                  >
                    <option value="Sudah Sertifikasi">Sudah Sertifikasi</option>
                    <option value="Belum">Belum</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">JP / Rombel</label>
                  <input
                    type="number"
                    min={1}
                    max={8}
                    value={newCandidate.jpPerRombel}
                    onChange={(e) =>
                      setNewCandidate({ ...newCandidate, jpPerRombel: Number(e.target.value) || 2 })
                    }
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold block mb-1">Awal Rombel</label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={newCandidate.rombelCount}
                    onChange={(e) =>
                      setNewCandidate({ ...newCandidate, rombelCount: Number(e.target.value) || 0 })
                    }
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-center font-bold"
                  />
                </div>
              </div>

              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white font-bold shadow-sm cursor-pointer"
                >
                  Tambahkan ke Simulasi
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
