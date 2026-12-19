import {
  GTKItem,
  MapelItem,
  RombelItem,
  DAPODIK_TUGAS_TAMBAHAN_LIST,
  DAFTAR_30_ROMBEL,
  DapodikTugasTambahan,
  isValidRombelName
} from '../data/modulesData';

export interface SimulationTeacherDraft {
  id: string;
  sourceGtkId?: string; // Ada jika berasal dari Data GTK, kosong jika calon guru baru (Pra-GTK)
  nama: string;
  nipNuptk: string;
  jenisPtk: string;
  statusKepegawaian: 'PNS' | 'PPPK' | 'GTY' | 'Honor Sekolah';
  mapelUtama: string;
  kodeSertifikasi?: string;
  sertifikasi: 'Sudah Sertifikasi' | 'Belum';
  jpPerRombel: number;
  targetFase: 'X' | 'XI_XII' | 'ALL';
  rombelCount: number;
  rombelList: string[];
  primaryDutyId: string;
  secondaryDutyIds: string[];
  lockAssignment?: boolean;
  aiReasoning?: string;
  aiWarnings?: string[];
  aiStatus?:
    | 'Valid Optimal'
    | 'Valid (Tugas Tambahan)'
    | 'Kurang Jam (<24 JP)'
    | 'Overload (>40 JP)'
    | 'Butuh TM Minimal 12 JP';
}

export interface SimulationConfig {
  totalRombelsSchool: number;
  maxWakaCount: number;
  maxLabHeadCount: number;
  maxPerpusHeadCount: number;
  maxTppkCount: number;
  maxKombelCount: number;
  maxP5CoordinatorCount: number;
  prioritizeCertifiedFirst: boolean;
  preferTmBeforeDuty: boolean;
  targetOptimalJp: number; // default 24
  aiPromptDirective: string;
}

export interface MapelQuotaSummary {
  mapelName: string;
  jpPerRombel: number;
  availableRombels: number;
  totalSchoolHours: number;
  assignedHours: number;
  teacherCount: number;
  certifiedCount: number;
  status: 'Seimbang' | 'Defisit Jam Mapel' | 'Sisa Kuota Tersedia';
}

export interface DutySlotUsage {
  roleLabel: string;
  used: number;
  capacity: number;
}

export interface AiSimulationResult {
  drafts: SimulationTeacherDraft[];
  mapelQuotas: MapelQuotaSummary[];
  dutySlots: DutySlotUsage[];
  totalCertified: number;
  validCertifiedCount: number;
  invalidCertifiedCount: number;
  appliedDirectives: string[];
  executiveSummary: string[];
}

export const STRUCTURAL_DUTY_IDS = new Set([
  'kepala_sekolah',
  'waka_kurikulum',
  'waka_kesiswaan',
  'waka_sarpras',
  'kepala_lab',
  'kepala_perpus'
]);

export const SECONDARY_DUTY_POOL: {
  id: string;
  shortLabel: string;
  nama: string;
  jam: number;
  regulasi: string;
}[] = [
  { id: 'wali_kelas', shortLabel: 'Wali Kelas', nama: 'Wali Kelas (2 Jam)', jam: 2, regulasi: 'Permendikdasmen 11/2025' },
  { id: 'koordinator_p5_3', shortLabel: 'Koord. P5 (3 Rmb)', nama: 'Koordinator P5 - 3 Rombel (6 Jam)', jam: 6, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'koordinator_p5_2', shortLabel: 'Koord. P5 (2 Rmb)', nama: 'Koordinator P5 - 2 Rombel (4 Jam)', jam: 4, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'koordinator_p5_1', shortLabel: 'Koord. P5 (1 Rmb)', nama: 'Koordinator P5 - 1 Rombel (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'pembina_osis', shortLabel: 'Pembina OSIS', nama: 'Pembina OSIS / MPK (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'pembina_ekskul', shortLabel: 'Pembina Pramuka/Ekskul', nama: 'Pembina Pramuka / Ekskul (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'koordinator_tppk', shortLabel: 'Koord. TPPK', nama: 'Koordinator TPPK (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'koordinator_kombel', shortLabel: 'Pengurus Kombel', nama: 'Pengurus Kombel (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'koordinator_bkk', shortLabel: 'Koord. BKK/Humas', nama: 'Koordinator BKK / Kemitraan (2 Jam)', jam: 2, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'gpk_inklusi', shortLabel: 'GPK Inklusi', nama: 'Guru Pembimbing Khusus (6 Jam)', jam: 6, regulasi: 'Kepmendikdasmen 221/P/2025' },
  { id: 'guru_piket', shortLabel: 'Guru Piket', nama: 'Guru Piket Harian (1 Jam)', jam: 1, regulasi: 'Kepmendikdasmen 221/P/2025' }
];

export function getDutyById(dutyId: string): DapodikTugasTambahan {
  if (dutyId === 'kepala_sekolah') {
    return {
      id: 'kepala_sekolah',
      nama: 'Kepala Satuan Pendidikan / Kepala Sekolah (18-24 Jam)',
      jam: 18,
      keterangan: 'Ekuivalensi manajerial penuh Kepala Sekolah',
      nomorRegulasi: 'Permendikdasmen No. 11 Th 2025'
    };
  }
  return (
    DAPODIK_TUGAS_TAMBAHAN_LIST.find((d) => d.id === dutyId) ||
    DAPODIK_TUGAS_TAMBAHAN_LIST[0]
  );
}

/**
 * Mengambil estimasi JP per rombel dan target fase berdasarkan Struktur Kurikulum (MapelItem)
 */
export function inferMapelInfo(
  mapelName: string,
  mapelList: MapelItem[] = []
): { jpPerRombel: number; targetFase: 'X' | 'XI_XII' | 'ALL'; normalizedKey: string } {
  const clean = (mapelName || '').toLowerCase().trim();
  const found = mapelList.find((m) => {
    const ml = m.namaMapel.toLowerCase();
    return ml === clean || ml.includes(clean) || clean.includes(ml.split('&')[0].trim());
  });

  if (found) {
    const fase: 'X' | 'XI_XII' | 'ALL' = found.fase.includes('Fase E')
      ? 'X'
      : found.fase.includes('Fase F')
        ? 'XI_XII'
        : 'ALL';
    return {
      jpPerRombel: Math.max(1, found.alokasiJp || 2),
      targetFase: fase,
      normalizedKey: found.namaMapel.toLowerCase()
    };
  }

  // Heuristik Kurikulum Merdeka SMA
  if (/matematika\s*lanjut|fisika|kimia|biologi|ekonomi|sosiologi|geografi|antropologi/i.test(clean)) {
    return { jpPerRombel: 5, targetFase: 'XI_XII', normalizedKey: clean };
  }
  if (/matematika|bahasa indonesia|indonesia/i.test(clean)) {
    return { jpPerRombel: 4, targetFase: 'ALL', normalizedKey: clean };
  }
  if (/agama|pai|inggris|pjok|penjas|informatika/i.test(clean)) {
    return {
      jpPerRombel: 3,
      targetFase: /informatika/i.test(clean) ? 'X' : 'ALL',
      normalizedKey: clean
    };
  }
  if (/sejarah|ppkn|pancasila|seni|prakarya|aswaja|sunda|muatan lokal/i.test(clean)) {
    return { jpPerRombel: 2, targetFase: 'ALL', normalizedKey: clean };
  }
  if (/bk|bimbingan konseling/i.test(clean)) {
    return { jpPerRombel: 4, targetFase: 'ALL', normalizedKey: 'bimbingan konseling' };
  }

  return { jpPerRombel: 3, targetFase: 'ALL', normalizedKey: clean || 'umum' };
}

export function getAvailableRombelsByFase(
  targetFase: 'X' | 'XI_XII' | 'ALL',
  totalRombelsSchool: number,
  schoolRombels: RombelItem[] = []
): string[] {
  const cleanSchoolRombels = schoolRombels.filter((r) => isValidRombelName(r.namaRombel));
  const poolNames =
    cleanSchoolRombels.length > 0 && cleanSchoolRombels.length >= totalRombelsSchool
      ? cleanSchoolRombels.slice(0, totalRombelsSchool).map((r) => r.namaRombel)
      : DAFTAR_30_ROMBEL.slice(0, Math.min(30, Math.max(3, totalRombelsSchool)));

  if (totalRombelsSchool > poolNames.length) {
    for (let i = poolNames.length + 1; i <= totalRombelsSchool; i++) {
      poolNames.push(`Rombel-${i}`);
    }
  }

  if (targetFase === 'ALL') return poolNames;
  if (targetFase === 'X') {
    const xOnly = poolNames.filter((n) => /^X-/i.test(n));
    return xOnly.length > 0 ? xOnly : poolNames.slice(0, Math.max(1, Math.round(totalRombelsSchool / 3)));
  }
  const fOnly = poolNames.filter((n) => /^XI-/i.test(n) || /^XII-/i.test(n));
  return fOnly.length > 0 ? fOnly : poolNames.slice(0, Math.max(2, Math.round((totalRombelsSchool * 2) / 3)));
}

export interface DraftComputedTotals {
  jtmTatapMuka: number;
  primaryDutyJam: number;
  secondaryDutyJam: number;
  jtmTugasTambahan: number;
  totalJtm: number;
  isValidSktp: boolean;
  isUnderload: boolean;
  isOverload: boolean;
  needsMinTm12: boolean;
  deficitTo24: number;
  statusLabel: SimulationTeacherDraft['aiStatus'];
}

export function computeDraftTotals(draft: SimulationTeacherDraft): DraftComputedTotals {
  const jtmTatapMuka = Math.max(0, Math.round((draft.rombelCount || 0) * (draft.jpPerRombel || 0)));
  const primary = getDutyById(draft.primaryDutyId || 'none');
  const primaryDutyJam = primary.id === 'none' ? 0 : primary.jam;

  const uniqueSecondary = Array.from(new Set(draft.secondaryDutyIds || [])).filter(
    (id) => id !== draft.primaryDutyId && id !== 'none'
  );
  // Batasi koordinator P5 maksimal 1 tingkat per guru agar tidak dobel hitung di Dapodik
  let p5Seen = false;
  const secondaryDutyJam = uniqueSecondary.reduce((sum, id) => {
    if (id.startsWith('koordinator_p5')) {
      if (p5Seen || draft.primaryDutyId?.startsWith('koordinator_p5')) return sum;
      p5Seen = true;
    }
    const found = SECONDARY_DUTY_POOL.find((d) => d.id === id);
    return sum + (found ? found.jam : 0);
  }, 0);

  const jtmTugasTambahan = primaryDutyJam + secondaryDutyJam;
  const totalJtm = jtmTatapMuka + jtmTugasTambahan;

  // Permendikdasmen 11/2025: tugas struktural 12 JP (Waka/KaLab/KaPerpus) mensyaratkan TM >= 12 JP
  const hasStructural12 =
    ['waka_kurikulum', 'waka_kesiswaan', 'waka_sarpras', 'kepala_lab', 'kepala_perpus'].includes(
      draft.primaryDutyId
    );
  const needsMinTm12 = hasStructural12 && jtmTatapMuka < 12;

  const isOverload = totalJtm > 40;
  const isUnderload = totalJtm < 24;
  const isValidSktp = totalJtm >= 24 && totalJtm <= 40 && !needsMinTm12;
  const deficitTo24 = Math.max(0, 24 - totalJtm);

  let statusLabel: SimulationTeacherDraft['aiStatus'] = 'Valid Optimal';
  if (needsMinTm12) {
    statusLabel = 'Butuh TM Minimal 12 JP';
  } else if (isOverload) {
    statusLabel = 'Overload (>40 JP)';
  } else if (isUnderload) {
    statusLabel = 'Kurang Jam (<24 JP)';
  } else if (jtmTugasTambahan > 0) {
    statusLabel = 'Valid (Tugas Tambahan)';
  }

  return {
    jtmTatapMuka,
    primaryDutyJam,
    secondaryDutyJam,
    jtmTugasTambahan,
    totalJtm,
    isValidSktp,
    isUnderload,
    isOverload,
    needsMinTm12,
    deficitTo24,
    statusLabel
  };
}

/**
 * Mengonversi Master GTK menjadi daftar simulasi awal sebelum dioptimasi AI
 */
export function buildInitialDraftsFromGtk(
  gtkList: GTKItem[],
  mapelList: MapelItem[] = []
): SimulationTeacherDraft[] {
  return gtkList
    .filter((g) => g.jenisPtk !== 'Tenaga Kependidikan')
    .map((g) => {
      const info = inferMapelInfo(g.mapelUtama, mapelList);
      const jpPerRombel = g.jpPerRombel > 0 ? g.jpPerRombel : info.jpPerRombel;
      const rombelCount =
        g.rombelList && g.rombelList.length > 0
          ? g.rombelList.length
          : g.jtmTatapMuka > 0
            ? Math.max(1, Math.round(g.jtmTatapMuka / jpPerRombel))
            : 0;

      return {
        id: `sim-${g.id}`,
        sourceGtkId: g.id,
        nama: g.nama,
        nipNuptk: g.nipNuptk || '-',
        jenisPtk: g.jenisPtk || 'Guru Mapel',
        statusKepegawaian: g.statusKepegawaian || 'GTY',
        mapelUtama: g.mapelUtama || 'Umum',
        kodeSertifikasi: g.kodeSertifikasi,
        sertifikasi: g.sertifikasi || 'Belum',
        jpPerRombel,
        targetFase: info.targetFase,
        rombelCount,
        rombelList: g.rombelList ? [...g.rombelList] : [],
        primaryDutyId: g.tugasTambahanId || 'none',
        secondaryDutyIds: [],
        lockAssignment: false
      };
    });
}

/**
 * Menguraikan instruksi bahasa natural Bahasa Indonesia menjadi parameter simulasi AI
 */
export function parseAiDirective(
  prompt: string,
  baseConfig: SimulationConfig,
  drafts: SimulationTeacherDraft[]
): {
  config: SimulationConfig;
  forcedDutiesByTeacherId: Record<string, string>;
  appliedDirectives: string[];
} {
  const nextConfig: SimulationConfig = { ...baseConfig };
  const forcedDutiesByTeacherId: Record<string, string> = {};
  const appliedDirectives: string[] = [];

  const text = (prompt || '').trim();
  if (!text) {
    return { config: nextConfig, forcedDutiesByTeacherId, appliedDirectives };
  }

  // 1. Cek penyebutan jumlah rombel eksplisit (misal "30 rombel" atau "12 kelas")
  const rombelMatch = text.match(/(\d{1,2})\s*(rombel|kelas)/i);
  if (rombelMatch) {
    const val = parseInt(rombelMatch[1], 10);
    if (val >= 3 && val <= 45) {
      nextConfig.totalRombelsSchool = val;
      appliedDirectives.push(`Kapasitas sekolah disesuaikan ke ${val} rombel.`);
    }
  }

  // 2. Target jam maksimal / ketat 24 JP
  if (/24\s*jp\s*(pas|tepat)|hindari\s*kelebihan|hemat\s*jam/i.test(text)) {
    nextConfig.targetOptimalJp = 24;
    appliedDirectives.push('Target AI difokuskan tepat 24 JP tanpa pemborosan jam.');
  }

  // 3. Prioritas tugas tambahan dulu vs tatap muka dulu
  if (/tugas\s*tambahan\s*duluan|utamakan\s*tugas\s*tambahan/i.test(text)) {
    nextConfig.preferTmBeforeDuty = false;
    appliedDirectives.push('AI memprioritaskan penempatan Tugas Tambahan sebelum menambah rombel ajar.');
  } else if (/tatap\s*muka\s*dulu|utamakan\s*mengajar|minimal\s*12/i.test(text)) {
    nextConfig.preferTmBeforeDuty = true;
    appliedDirectives.push('AI memenuhi Jam Tatap Muka minimal 12–24 JP terlebih dahulu sebelum tugas tambahan.');
  }

  // 4. Penyebutan nama guru + peran tugas tertentu dalam prompt
  const roleMatchers: { regex: RegExp; dutyId: string; label: string }[] = [
    { regex: /waka\s*kurikulum/i, dutyId: 'waka_kurikulum', label: 'Waka Kurikulum' },
    { regex: /waka\s*kesiswaan/i, dutyId: 'waka_kesiswaan', label: 'Waka Kesiswaan' },
    { regex: /waka\s*sarpras|waka\s*humas/i, dutyId: 'waka_sarpras', label: 'Waka Sarpras' },
    { regex: /kepala\s*lab|kalab/i, dutyId: 'kepala_lab', label: 'Kepala Laboratorium' },
    { regex: /kepala\s*perpus|perpus/i, dutyId: 'kepala_perpus', label: 'Kepala Perpustakaan' },
    { regex: /koordinator\s*p5|p5/i, dutyId: 'koordinator_p5_3', label: 'Koordinator P5 (6 JP)' },
    { regex: /wali\s*kelas/i, dutyId: 'wali_kelas', label: 'Wali Kelas (2 JP)' },
    { regex: /osis/i, dutyId: 'pembina_osis', label: 'Pembina OSIS (2 JP)' },
    { regex: /pramuka|ekskul/i, dutyId: 'pembina_ekskul', label: 'Pembina Ekskul (2 JP)' }
  ];

  const clauses = text.split(/[.,;\n]+/);
  clauses.forEach((clause) => {
    const matchedRole = roleMatchers.find((rm) => rm.regex.test(clause));
    if (!matchedRole) return;

    const matchedTeacher = drafts.find((d) => {
      const cleanName = d.nama
        .replace(/^(Drs\.|Dra\.|H\.|Hj\.|Moh\.|M\.)\s*/gi, '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const tokens = cleanName.split(/\s+/).filter((t) => t.length >= 3);
      return tokens.some((tok) => clause.toLowerCase().includes(tok));
    });

    if (matchedTeacher) {
      forcedDutiesByTeacherId[matchedTeacher.id] = matchedRole.dutyId;
      appliedDirectives.push(`Instruksi khusus: "${matchedTeacher.nama}" diarahkan menjadi ${matchedRole.label}.`);
    }
  });

  return { config: nextConfig, forcedDutiesByTeacherId, appliedDirectives };
}

function scoreStructuralRoleForTeacher(dutyId: string, draft: SimulationTeacherDraft): number {
  const mapel = draft.mapelUtama.toLowerCase();
  let score = 1;
  if (dutyId === 'kepala_lab') {
    if (/fisika|kimia|biologi|ipa|informatika|komputer|tik/i.test(mapel)) score += 10;
  } else if (dutyId === 'kepala_perpus') {
    if (/bahasa indonesia|indonesia|sejarah|sastra|sosiologi|ppkn|pai|agama/i.test(mapel)) score += 8;
  } else if (dutyId === 'waka_kurikulum') {
    if (/matematika|bahasa indonesia|fisika|ipa/i.test(mapel)) score += 5;
  } else if (dutyId === 'waka_kesiswaan') {
    if (/pjok|penjas|bk|ppkn|agama|pai/i.test(mapel)) score += 5;
  }
  return score;
}

/**
 * AI Solver Utama: Menentukan kombinasi Rombel, Jam Tatap Muka, dan Tugas Tambahan (2025)
 * agar seluruh guru bersertifikasi memenuhi syarat Info GTK (24 - 40 JP) sebelum diinput ke Data GTK.
 */
export function runAiJtmSimulation(
  inputDrafts: SimulationTeacherDraft[],
  mapelList: MapelItem[],
  rawConfig: SimulationConfig,
  schoolRombels: RombelItem[] = []
): AiSimulationResult {
  const { config, forcedDutiesByTeacherId, appliedDirectives } = parseAiDirective(
    rawConfig.aiPromptDirective,
    rawConfig,
    inputDrafts
  );

  // Clone drafts cleanly
  const drafts: SimulationTeacherDraft[] = inputDrafts.map((d) => ({
    ...d,
    secondaryDutyIds: [...(d.secondaryDutyIds || [])],
    rombelList: [...(d.rombelList || [])],
    aiWarnings: []
  }));

  // 1. Track kapasitas slot tugas tambahan di tingkat sekolah
  const wakaIds = ['waka_kurikulum', 'waka_kesiswaan', 'waka_sarpras'];
  const dutyRemaining: Record<string, number> = {
    waka_kurikulum: 1,
    waka_kesiswaan: 1,
    waka_sarpras: Math.max(0, config.maxWakaCount - 2),
    kepala_lab: config.maxLabHeadCount,
    kepala_perpus: config.maxPerpusHeadCount,
    wali_kelas: config.totalRombelsSchool,
    koordinator_p5_3: config.maxP5CoordinatorCount,
    koordinator_p5_2: config.maxP5CoordinatorCount,
    koordinator_p5_1: config.maxP5CoordinatorCount,
    pembina_osis: 2,
    pembina_ekskul: 3,
    koordinator_tppk: config.maxTppkCount,
    koordinator_kombel: config.maxKombelCount,
    koordinator_bkk: 2,
    gpk_inklusi: 2,
    guru_piket: 6
  };

  const decrementSlot = (id: string) => {
    if (!id || id === 'none') return;
    if (id.startsWith('koordinator_p5')) {
      dutyRemaining.koordinator_p5_3 = Math.max(0, dutyRemaining.koordinator_p5_3 - 1);
      dutyRemaining.koordinator_p5_2 = Math.max(0, dutyRemaining.koordinator_p5_2 - 1);
      dutyRemaining.koordinator_p5_1 = Math.max(0, dutyRemaining.koordinator_p5_1 - 1);
      return;
    }
    if (typeof dutyRemaining[id] === 'number') {
      dutyRemaining[id] = Math.max(0, dutyRemaining[id] - 1);
    }
  };

  // Hitung waka total dipakai
  const countWakaRemaining = () =>
    wakaIds.reduce((sum, id) => sum + (dutyRemaining[id] || 0), 0);

  // 2. Kelompokkan guru per mapel yang terstandardisasi
  const mapelGroupMap = new Map<string, { label: string; jp: number; fase: 'X' | 'XI_XII' | 'ALL'; teacherIndices: number[] }>();
  drafts.forEach((d, idx) => {
    const info = inferMapelInfo(d.mapelUtama, mapelList);
    const key = info.normalizedKey;
    if (!mapelGroupMap.has(key)) {
      mapelGroupMap.set(key, {
        label: d.mapelUtama || 'Umum',
        jp: d.jpPerRombel > 0 ? d.jpPerRombel : info.jpPerRombel,
        fase: d.targetFase || info.targetFase,
        teacherIndices: []
      });
    }
    mapelGroupMap.get(key)!.teacherIndices.push(idx);
  });

  // 3. Reserve slot tugas & rombel untuk guru yang DIKUNCI (lockAssignment) atau Kepala Sekolah
  drafts.forEach((d) => {
    if (d.lockAssignment || d.jenisPtk === 'Kepala Sekolah') {
      if (d.jenisPtk === 'Kepala Sekolah' && d.primaryDutyId === 'none') {
        d.primaryDutyId = 'kepala_sekolah';
      }
      decrementSlot(d.primaryDutyId);
      d.secondaryDutyIds.forEach(decrementSlot);
    } else {
      // Reset slot untuk dihitung ulang secara AI (kecuali forced by prompt)
      const forcedId = forcedDutiesByTeacherId[d.id];
      d.primaryDutyId = forcedId && !SECONDARY_DUTY_POOL.some((s) => s.id === forcedId) ? forcedId : 'none';
      d.secondaryDutyIds =
        forcedId && SECONDARY_DUTY_POOL.some((s) => s.id === forcedId) ? [forcedId] : [];
      if (d.primaryDutyId !== 'none') decrementSlot(d.primaryDutyId);
      d.secondaryDutyIds.forEach(decrementSlot);
    }
  });

  // 4. Fase A: Distribusi Jam Tatap Muka (Rombel) per Mata Pelajaran oleh AI
  mapelGroupMap.forEach((group) => {
    const rombelPool = getAvailableRombelsByFase(group.fase, config.totalRombelsSchool, schoolRombels);
    let usedRombelIdx = 0;

    // Alokasikan rombel guru terkunci terlebih dahulu
    group.teacherIndices.forEach((tIdx) => {
      const d = drafts[tIdx];
      if (d.lockAssignment || d.jenisPtk === 'Kepala Sekolah') {
        const take = Math.min(d.rombelCount, Math.max(0, rombelPool.length - usedRombelIdx));
        d.rombelList = rombelPool.slice(usedRombelIdx, usedRombelIdx + take);
        usedRombelIdx += take;
      }
    });

    // Urutkan guru non-terkunci: Prioritas 1 = Sudah Sertifikasi, 2 = PNS/PPPK/GTY, 3 = Sudah punya tugas struktural
    const freeIndices = group.teacherIndices
      .filter((tIdx) => !drafts[tIdx].lockAssignment && drafts[tIdx].jenisPtk !== 'Kepala Sekolah')
      .sort((a, b) => {
        const ga = drafts[a];
        const gb = drafts[b];
        if (config.prioritizeCertifiedFirst && ga.sertifikasi !== gb.sertifikasi) {
          return ga.sertifikasi === 'Sudah Sertifikasi' ? -1 : 1;
        }
        const rankPeg = (s: string) => (s === 'PNS' ? 1 : s === 'PPPK' ? 2 : s === 'GTY' ? 3 : 4);
        return rankPeg(ga.statusKepegawaian) - rankPeg(gb.statusKepegawaian);
      });

    // Hitung kebutuhan rombel tiap guru bebas
    freeIndices.forEach((tIdx) => {
      const d = drafts[tIdx];
      const jp = Math.max(1, d.jpPerRombel || group.jp);
      const remainingRombels = Math.max(0, rombelPool.length - usedRombelIdx);

      // Jika sudah diberi tugas struktural via instruksi AI, target TM awal = ceil(12 / jp)
      const hasForcedStructural = STRUCTURAL_DUTY_IDS.has(d.primaryDutyId);
      const desiredHours =
        hasForcedStructural
          ? 12
          : !config.preferTmBeforeDuty && d.sertifikasi === 'Sudah Sertifikasi'
            ? Math.max(12, config.targetOptimalJp - 6)
            : d.sertifikasi === 'Sudah Sertifikasi'
              ? config.targetOptimalJp
              : 18;

      const maxCapRombels = Math.floor(36 / jp); // batas aman overload
      const idealRombelCount = Math.min(maxCapRombels, Math.ceil(desiredHours / jp));
      const allocatedCount = Math.min(remainingRombels, idealRombelCount);

      d.rombelCount = allocatedCount;
      d.rombelList = rombelPool.slice(usedRombelIdx, usedRombelIdx + allocatedCount);
      usedRombelIdx += allocatedCount;
    });
  });

  // 5. Fase B: Optimasi Tugas Tambahan (Kepmendikdasmen No. 221/P/2025) untuk mengejar 24+ JP Valid
  const candidatesForDuty = drafts
    .filter((d) => !d.lockAssignment && d.jenisPtk !== 'Kepala Sekolah')
    .sort((a, b) => {
      if (a.sertifikasi !== b.sertifikasi) {
        return a.sertifikasi === 'Sudah Sertifikasi' ? -1 : 1;
      }
      const ta = computeDraftTotals(a).totalJtm;
      const tb = computeDraftTotals(b).totalJtm;
      return ta - tb; // yang defisitnya paling besar atau mendekati ditangani terstruktur
    });

  candidatesForDuty.forEach((d) => {
    const before = computeDraftTotals(d);
    if (d.sertifikasi !== 'Sudah Sertifikasi') {
      // Guru non-sertifikasi tidak dipaksa mengejar 24 JP SKTP dan cukup maksimal 1 tugas pendamping (mis. Wali Kelas) bila slot longgar
      return;
    }
    if (before.totalJtm >= 24) {
      return; // Sudah cukup 24+ JP hanya dari tatap muka!
    }

    const tm = before.jtmTatapMuka;
    const needed = 24 - before.totalJtm;

    // Opsi 1: Kekurangan besar (8-12 JP) & guru memenuhi syarat TM minimal 12 JP -> Pertimbangkan Jabatan Struktural (12 JP)
    if (needed >= 7 && tm >= 12 && d.primaryDutyId === 'none') {
      const structuralPool = [
        'kepala_lab',
        'kepala_perpus',
        ...(countWakaRemaining() > 0 ? ['waka_kurikulum', 'waka_kesiswaan', 'waka_sarpras'] : [])
      ].filter((id) => (dutyRemaining[id] || 0) > 0);

      if (structuralPool.length > 0) {
        structuralPool.sort(
          (a, b) => scoreStructuralRoleForTeacher(b, d) - scoreStructuralRoleForTeacher(a, d)
        );
        const bestStruct = structuralPool[0];
        d.primaryDutyId = bestStruct;
        decrementSlot(bestStruct);
      }
    }

    // Opsi 2: Hitung ulang sisa defisit, lalu tambal secara presisi memakai Tugas Tambahan Non-Struktural Kepmendikdasmen 221/P/2025
    // Maksimal 3 tugas tambahan pendukung per guru agar realistis saat diajukan SK Pembagian Tugas
    let current = computeDraftTotals(d);
    if (current.deficitTo24 > 0) {
      // Pilih paket kombinasi P5 / Wali Kelas / OSIS / Pramuka / TPPK / Kombel / BKK / Piket
      const tryAddSecondary = (id: string) => {
        if (d.secondaryDutyIds.length >= 3) return false;
        if ((dutyRemaining[id] || 0) <= 0) return false;
        if (d.secondaryDutyIds.includes(id) || d.primaryDutyId === id) return false;
        if (
          id.startsWith('koordinator_p5') &&
          (d.primaryDutyId.startsWith('koordinator_p5') ||
            d.secondaryDutyIds.some((s) => s.startsWith('koordinator_p5')))
        ) {
          return false;
        }
        d.secondaryDutyIds.push(id);
        decrementSlot(id);
        return true;
      };

      // Step P5 sesuai besar kekurangan agar presisi (tidak berlebihan)
      const remAfterStruct = computeDraftTotals(d).deficitTo24;
      if (remAfterStruct >= 5 && (dutyRemaining.koordinator_p5_3 || 0) > 0) {
        tryAddSecondary('koordinator_p5_3');
      } else if (remAfterStruct >= 3 && remAfterStruct <= 4 && (dutyRemaining.koordinator_p5_2 || 0) > 0) {
        tryAddSecondary('koordinator_p5_2');
      }

      const topUpOrder = [
        'wali_kelas',
        'koordinator_kombel',
        'pembina_osis',
        'pembina_ekskul',
        'koordinator_tppk',
        'koordinator_p5_1',
        'koordinator_bkk',
        'gpk_inklusi',
        'guru_piket'
      ];

      for (const candidateId of topUpOrder) {
        current = computeDraftTotals(d);
        if (current.deficitTo24 <= 0) break;
        // Jangan pakai GPK (+6) bila kurangnya cuma <= 2 jam
        if (candidateId === 'gpk_inklusi' && current.deficitTo24 <= 3) continue;
        // Untuk guru Piket (+1), pakai jika memang butuh 1 JP atau ganjil
        if (candidateId === 'guru_piket' && current.deficitTo24 > 1 && current.deficitTo24 % 2 === 0) continue;

        tryAddSecondary(candidateId);
      }

      // Pass terakhir jika masih ganjil (misal kurang 1 JP)
      current = computeDraftTotals(d);
      if (current.deficitTo24 > 0) {
        for (const fallbackId of ['guru_piket', 'wali_kelas', 'koordinator_tppk', 'pembina_ekskul']) {
          if (computeDraftTotals(d).deficitTo24 <= 0) break;
          tryAddSecondary(fallbackId);
        }
      }
    }
  });

  // 6. Fase C: Hasilkan AI Reasoning & Status Validasi Info GTK per Guru
  drafts.forEach((d) => {
    const calc = computeDraftTotals(d);
    d.aiStatus = calc.statusLabel;
    const warnings: string[] = [];

    if (calc.needsMinTm12) {
      warnings.push(
        `Jabatan struktural (${getDutyById(d.primaryDutyId).nama.split('(')[0].trim()}) wajib disertai minimal 12 JP Tatap Muka linier (saat ini ${calc.jtmTatapMuka} JP).`
      );
    }
    if (calc.isUnderload && d.sertifikasi === 'Sudah Sertifikasi') {
      warnings.push(
        `Masih kurang ${calc.deficitTo24} JP untuk syarat minimal 24 JP SKTP. Pertimbangkan menambah kuota rombel sekolah atau tugas GPK Inklusi (+6 JP).`
      );
    }
    if (calc.isOverload) {
      warnings.push(`Melebihi batas 40 JP/minggu (${calc.totalJtm} JP). Kurangi ${calc.totalJtm - 40} JP agar ideal.`);
    }

    const parts: string[] = [];
    parts.push(
      `Mengampu ${d.rombelCount} rombel × ${d.jpPerRombel} JP = ${calc.jtmTatapMuka} JP Tatap Muka`
    );

    const dutyNames: string[] = [];
    if (d.primaryDutyId !== 'none') {
      const pd = getDutyById(d.primaryDutyId);
      dutyNames.push(`${pd.nama.split('(')[0].trim()} (+${pd.jam} JP)`);
    }
    d.secondaryDutyIds.forEach((sid) => {
      const sd = SECONDARY_DUTY_POOL.find((x) => x.id === sid);
      if (sd) dutyNames.push(`${sd.shortLabel} (+${sd.jam} JP)`);
    });

    if (dutyNames.length > 0) {
      parts.push(`Tugas Tambahan: ${dutyNames.join(', ')}`);
    } else {
      parts.push('Tanpa tugas tambahan');
    }

    if (calc.isValidSktp) {
      parts.push(`Total ${calc.totalJtm} JP → VALID siap terbit SKTP Info GTK.`);
    } else if (d.sertifikasi !== 'Sudah Sertifikasi') {
      parts.push(`Total ${calc.totalJtm} JP (Guru non-sertifikasi, fokus prioritas 24 JP ke guru bersertifikasi).`);
    } else {
      parts.push(`Total ${calc.totalJtm} JP → Perlu penyesuaian lanjutan.`);
    }

    d.aiReasoning = parts.join(' • ');
    d.aiWarnings = warnings;
  });

  // 7. Hitung Statistik Kuota Mapel & Slot Jabatan
  const mapelQuotas: MapelQuotaSummary[] = [];
  mapelGroupMap.forEach((group) => {
    const availRombels = getAvailableRombelsByFase(group.fase, config.totalRombelsSchool, schoolRombels).length;
    const totalSchoolHours = availRombels * group.jp;
    const assignedHours = group.teacherIndices.reduce(
      (sum, idx) => sum + computeDraftTotals(drafts[idx]).jtmTatapMuka,
      0
    );
    const certCount = group.teacherIndices.filter(
      (idx) => drafts[idx].sertifikasi === 'Sudah Sertifikasi'
    ).length;

    let status: MapelQuotaSummary['status'] = 'Seimbang';
    if (assignedHours < totalSchoolHours) status = 'Sisa Kuota Tersedia';
    if (certCount * 24 > totalSchoolHours && certCount > 0) status = 'Defisit Jam Mapel';

    mapelQuotas.push({
      mapelName: group.label,
      jpPerRombel: group.jp,
      availableRombels: availRombels,
      totalSchoolHours,
      assignedHours,
      teacherCount: group.teacherIndices.length,
      certifiedCount: certCount,
      status
    });
  });

  const usedCount = (ids: string[]) =>
    drafts.filter(
      (d) => ids.includes(d.primaryDutyId) || d.secondaryDutyIds.some((s) => ids.includes(s))
    ).length;

  const dutySlots: DutySlotUsage[] = [
    { roleLabel: 'Wakil Kepala Sekolah (12 JP)', used: usedCount(wakaIds), capacity: config.maxWakaCount },
    { roleLabel: 'Kepala Laboratorium (12 JP)', used: usedCount(['kepala_lab']), capacity: config.maxLabHeadCount },
    { roleLabel: 'Kepala Perpustakaan (12 JP)', used: usedCount(['kepala_perpus']), capacity: config.maxPerpusHeadCount },
    { roleLabel: 'Wali Kelas (2 JP)', used: usedCount(['wali_kelas']), capacity: config.totalRombelsSchool },
    {
      roleLabel: 'Koordinator P5 (2-6 JP)',
      used: usedCount(['koordinator_p5_1', 'koordinator_p5_2', 'koordinator_p5_3']),
      capacity: config.maxP5CoordinatorCount
    }
  ];

  const certifiedDrafts = drafts.filter((d) => d.sertifikasi === 'Sudah Sertifikasi');
  const validCertifiedCount = certifiedDrafts.filter((d) => computeDraftTotals(d).isValidSktp).length;
  const invalidCertifiedCount = certifiedDrafts.length - validCertifiedCount;

  const executiveSummary: string[] = [];
  if (certifiedDrafts.length === 0) {
    executiveSummary.push('Belum ada guru berstatus "Sudah Sertifikasi" di daftar simulasi. Tambahkan calon guru atau ubah status sertifikasi untuk menguji kelayakan SKTP.');
  } else if (invalidCertifiedCount === 0) {
    executiveSummary.push(
      `Seluruh ${certifiedDrafts.length} guru sertifikasi (100%) dinyatakan VALID Info GTK (24–40 JP) pada skenario ${config.totalRombelsSchool} rombel.`
    );
  } else {
    executiveSummary.push(
      `${validCertifiedCount} dari ${certifiedDrafts.length} guru sertifikasi sudah VALID (24+ JP), dan ${invalidCertifiedCount} guru masih memerlukan penambahan rombel/tugas tambahan.`
    );
  }

  const tightSubjects = mapelQuotas.filter((m) => m.status === 'Defisit Jam Mapel');
  if (tightSubjects.length > 0) {
    executiveSummary.push(
      `Mapel padat guru sertifikasi: ${tightSubjects.map((s) => s.mapelName).join(', ')} (disarankan pembagian tugas tambahan P5/Wali Kelas/Struktural sesuai hasil AI).`
    );
  }

  return {
    drafts,
    mapelQuotas,
    dutySlots,
    totalCertified: certifiedDrafts.length,
    validCertifiedCount,
    invalidCertifiedCount,
    appliedDirectives,
    executiveSummary
  };
}

/**
 * Mengonversi hasil simulasi draft menjadi item siap masuk Master Data GTK
 */
export function draftToGtkItem(draft: SimulationTeacherDraft, existingGtk?: GTKItem): GTKItem {
  const calc = computeDraftTotals(draft);
  const primary = getDutyById(draft.primaryDutyId);
  const secondaryLabels = draft.secondaryDutyIds
    .map((id) => SECONDARY_DUTY_POOL.find((s) => s.id === id)?.shortLabel)
    .filter(Boolean);

  let tugasTambahanText = 'Tidak Ada (0 Jam)';
  if (primary.id !== 'none' && secondaryLabels.length > 0) {
    tugasTambahanText = `${primary.nama.split('(')[0].trim()} & ${secondaryLabels.join(', ')} (${calc.jtmTugasTambahan} Jam)`;
  } else if (primary.id !== 'none') {
    tugasTambahanText = primary.nama;
  } else if (secondaryLabels.length > 0) {
    tugasTambahanText = `${secondaryLabels.join(' & ')} (${calc.jtmTugasTambahan} Jam)`;
  }

  const effectivePrimaryId =
    primary.id !== 'none' ? primary.id : draft.secondaryDutyIds[0] || 'none';

  return {
    id: draft.sourceGtkId || existingGtk?.id || `gtk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    nama: draft.nama.trim(),
    nipNuptk: draft.nipNuptk?.trim() || '-',
    jenisPtk: draft.jenisPtk || 'Guru Mapel',
    statusKepegawaian: draft.statusKepegawaian,
    mapelUtama: draft.mapelUtama.trim() || 'Umum',
    kodeSertifikasi:
      draft.kodeSertifikasi ||
      (draft.sertifikasi === 'Sudah Sertifikasi' ? `Serdik ${draft.mapelUtama}` : '-'),
    jpPerRombel: draft.jpPerRombel,
    jumlahRombel: draft.rombelCount,
    rombelList: draft.rombelList.length > 0 ? draft.rombelList : DAFTAR_30_ROMBEL.slice(0, draft.rombelCount),
    jtmTatapMuka: calc.jtmTatapMuka,
    jtmTugasTambahan: calc.jtmTugasTambahan,
    tugasTambahan: tugasTambahanText,
    tugasTambahanId: effectivePrimaryId,
    totalJtm: calc.totalJtm,
    statusInfoGtk: calc.isValidSktp ? 'Valid' : 'Belum Valid',
    sertifikasi: draft.sertifikasi,
    telepon: existingGtk?.telepon || '-'
  };
}

/**
 * Saran cepat AI untuk satu guru (digunakan langsung di Form Input/Edit GTK)
 */
export function getQuickAiDutySuggestions(
  jtmTatapMuka: number,
  currentDutyId: string = 'none'
): { dutyId: string; title: string; jam: number; resultingTotal: number; note: string }[] {
  const tm = Math.max(0, Number(jtmTatapMuka) || 0);
  const deficit = Math.max(0, 24 - tm);
  if (deficit === 0) return [];

  return DAPODIK_TUGAS_TAMBAHAN_LIST.filter((d) => {
    if (d.id === 'none' || d.id === currentDutyId || d.id === 'kepala_sekolah') return false;
    // Tugas 12 JP disarankan bila TM >= 12 JP
    if (d.jam >= 12 && tm < 12) return false;
    return d.jam > 0;
  })
    .map((d) => ({
      dutyId: d.id,
      title: d.nama,
      jam: d.jam,
      resultingTotal: tm + d.jam,
      note:
        tm + d.jam >= 24
          ? `Langsung Valid (${tm + d.jam} JP)`
          : `Tambah +${d.jam} JP (sisa kurang ${24 - (tm + d.jam)} JP)`
    }))
    .sort((a, b) => {
      const aValid = a.resultingTotal >= 24 ? 0 : 1;
      const bValid = b.resultingTotal >= 24 ? 0 : 1;
      if (aValid !== bValid) return aValid - bValid;
      return Math.abs(a.resultingTotal - 24) - Math.abs(b.resultingTotal - 24);
    })
    .slice(0, 4);
}

/**
 * Opsional: Meminta tinjauan naratif AI menggunakan Gemini API jika pengguna memasukkan API Key sendiri
 */
export async function fetchOptionalGeminiInsight(
  apiKey: string,
  result: AiSimulationResult,
  config: SimulationConfig
): Promise<string> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('API Key Gemini belum diisi.');
  }

  const compactSummary = result.drafts
    .filter((d) => d.sertifikasi === 'Sudah Sertifikasi')
    .map((d) => {
      const c = computeDraftTotals(d);
      return `- ${d.nama} (${d.mapelUtama}): ${c.jtmTatapMuka} TM (${d.rombelCount} rombel) + ${c.jtmTugasTambahan} TT = ${c.totalJtm} JP [${c.statusLabel}]`;
    })
    .join('\n');

  const prompt = `Anda adalah Konsultan Dapodik & Info GTK SMA Indonesia (Permendikdasmen No. 11 Tahun 2025 & Kepmendikdasmen No. 221/P/2025).
Sekolah memiliki ${config.totalRombelsSchool} rombel.
Berikut hasil simulasi beban kerja guru bersertifikasi:
${compactSummary || '(Belum ada data guru sertifikasi)'}

Berikan analisis singkat 3-4 poin dalam Bahasa Indonesia yang praktis bagi Operator Sekolah & Waka Kurikulum:
1) Evaluasi pemerataan jam & kelayakan SKTP,
2) Risiko validasi Info GTK jika ada jabatan ganda atau TM < 12 JP,
3) Saran konkrit sebelum data dimasukkan ke Master Data GTK.`;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(cleanKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { temperature: 0.35, maxOutputTokens: 600 }
      })
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal menghubungi Gemini (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error('Respons Gemini kosong.');
  }
  return text.trim();
}
