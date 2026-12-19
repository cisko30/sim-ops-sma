import {
  GTKItem,
  SiswaItem,
  RombelItem,
  MapelItem,
  isValidRombelName,
  isBogusWaliKelas
} from '../data/modulesData';
import { SchoolInfo, ResiduItem } from '../types';
import { HonorTarifSettings, resolveBendaharaIdentity } from '../types/finance';
import { DEFAULT_WALI_MAP } from '../components/modules/BendaharaKeuanganView';

export interface ReconcileInput {
  gtkList: GTKItem[];
  siswaList: SiswaItem[];
  rombelList: RombelItem[];
  mapelList: MapelItem[];
  schoolInfo: SchoolInfo;
  honorSettings: HonorTarifSettings;
}

export interface ReconcileResult {
  gtkList: GTKItem[];
  siswaList: SiswaItem[];
  rombelList: RombelItem[];
  mapelList: MapelItem[];
  schoolInfo: SchoolInfo;
  honorSettings: HonorTarifSettings;
  changesCount: number;
}

function normalizeRombelGrade(namaRombel: string): 'X' | 'XI' | 'XII' {
  const clean = (namaRombel || '').trim().toUpperCase();
  if (clean.startsWith('XII')) return 'XII';
  if (clean.startsWith('XI')) return 'XI';
  return 'X';
}

/**
 * Merekonsiliasi populasi L/P/Total pada Data Rombel dari Siswa aktif,
 * membuat rombel baru yang muncul pada Siswa bila belum terdaftar,
 * serta menyinkronkan Wali Kelas ke setiap Siswa.
 */
export function reconcileSiswaAndRombel(
  siswaList: SiswaItem[],
  rombelList: RombelItem[]
): { siswaList: SiswaItem[]; rombelList: RombelItem[]; changesCount: number } {
  let changesCount = 0;

  const rombelMap = new Map<string, RombelItem>();
  rombelList.forEach((r) => {
    rombelMap.set(r.namaRombel.trim(), { ...r });
  });

  // Pastikan rombel baru dari siswa ditambahkan bila belum ada di Master Rombel (tolak token korup seperti L/P/Agama)
  siswaList.forEach((s) => {
    const rbName = (s.rombel || '').trim();
    if (!isValidRombelName(rbName)) return;
    if (!rombelMap.has(rbName)) {
      changesCount++;
      const cleanWali = !isBogusWaliKelas(s.waliKelas)
        ? s.waliKelas.trim()
        : DEFAULT_WALI_MAP[rbName] || 'Belum Diatur';
      rombelMap.set(rbName, {
        id: `rom-sync-${rbName.toLowerCase().replace(/[^a-z0-9]/g, '-')}-${Date.now().toString().slice(-4)}`,
        namaRombel: rbName,
        tingkat: normalizeRombelGrade(rbName),
        kurikulum: 'Kurikulum Merdeka',
        waliKelas: cleanWali,
        jumlahSiswaL: 0,
        jumlahSiswaP: 0,
        totalSiswa: 0,
        ruang: `R. ${rbName}`
      });
    }
  });

  // Hitung populasi riil tiap rombel dari siswaList
  const countsByRombel = new Map<string, { l: number; p: number; total: number }>();
  siswaList.forEach((s) => {
    const rbName = (s.rombel || '').trim();
    if (!rbName) return;
    const cur = countsByRombel.get(rbName) || { l: 0, p: 0, total: 0 };
    if (s.jenisKelamin === 'P') cur.p += 1;
    else cur.l += 1;
    cur.total += 1;
    countsByRombel.set(rbName, cur);
  });

  const nextRombelList: RombelItem[] = Array.from(rombelMap.values()).map((r) => {
    const counts = countsByRombel.get(r.namaRombel.trim()) || { l: 0, p: 0, total: 0 };
    const resolvedWali = !isBogusWaliKelas(r.waliKelas)
      ? r.waliKelas.trim()
      : DEFAULT_WALI_MAP[r.namaRombel.trim()] || 'Belum Diatur';

    if (
      counts.l !== r.jumlahSiswaL ||
      counts.p !== r.jumlahSiswaP ||
      counts.total !== r.totalSiswa ||
      resolvedWali !== r.waliKelas
    ) {
      changesCount++;
    }

    return {
      ...r,
      waliKelas: resolvedWali,
      jumlahSiswaL: counts.l,
      jumlahSiswaP: counts.p,
      totalSiswa: counts.total
    };
  });

  const waliByRombel = new Map<string, string>();
  nextRombelList.forEach((r) => waliByRombel.set(r.namaRombel.trim(), r.waliKelas));

  const nextSiswaList: SiswaItem[] = siswaList.map((s) => {
    const rbName = (s.rombel || '').trim();
    const expectedWali = waliByRombel.get(rbName) || DEFAULT_WALI_MAP[rbName] || s.waliKelas;
    if (expectedWali && expectedWali !== s.waliKelas) {
      changesCount++;
      return { ...s, waliKelas: expectedWali };
    }
    return s;
  });

  return { siswaList: nextSiswaList, rombelList: nextRombelList, changesCount };
}

/**
 * Menyinkronkan relasi lintas modul secara deterministik:
 * 1) GTK: hitung ulang totalJtm & statusInfoGtk
 * 2) Siswa <-> Rombel: pastikan rombel tersedia, hitung ulang L/P/Total per rombel, sinkronkan Wali Kelas
 * 3) Mapel <-> GTK: tautkan guru pengampu aktif bila masih placeholder
 * 4) Identitas Bendahara: samakan antara schoolInfo dan honorSettings
 */
export function reconcileAllMasterData(input: ReconcileInput): ReconcileResult {
  let changesCount = 0;

  // 1. GTK JTM & Status Validasi Info GTK
  const nextGtkList: GTKItem[] = input.gtkList.map((g) => {
    const tm = Number(g.jtmTatapMuka) || 0;
    const tt = Number(g.jtmTugasTambahan) || 0;
    const total = tm + tt;
    const nextStatus: GTKItem['statusInfoGtk'] =
      g.jenisPtk === 'Tenaga Kependidikan' || total >= 24 ? 'Valid' : 'Belum Valid';

    if (total !== g.totalJtm || nextStatus !== g.statusInfoGtk) {
      changesCount++;
    }
    return {
      ...g,
      jtmTatapMuka: tm,
      jtmTugasTambahan: tt,
      totalJtm: total,
      statusInfoGtk: nextStatus
    };
  });

  // 2 & 3. Rekonsiliasi Siswa <-> Rombel & Wali Kelas
  const srResult = reconcileSiswaAndRombel(input.siswaList, input.rombelList);
  const nextSiswaList = srResult.siswaList;
  const nextRombelList = srResult.rombelList;
  changesCount += srResult.changesCount;

  // 4. Sinkronkan guruPengampu di Mapel dengan Master GTK aktif
  const nextMapelList: MapelItem[] = input.mapelList.map((m) => {
    const mapelKey = m.namaMapel.toLowerCase().split('&')[0].trim();
    const matchedTeacher = nextGtkList.find((g) => {
      const gMapel = (g.mapelUtama || '').toLowerCase();
      return gMapel === m.namaMapel.toLowerCase() || (mapelKey.length >= 4 && gMapel.includes(mapelKey));
    });
    const pengampuClean = (m.guruPengampu || '').trim().toLowerCase();
    const isGeneric =
      !pengampuClean ||
      /^guru\s+/i.test(pengampuClean) ||
      pengampuClean === 'belum ditentukan' ||
      pengampuClean === 'belum diatur';
    if (matchedTeacher && isGeneric && m.guruPengampu !== matchedTeacher.nama) {
      changesCount++;
      return { ...m, guruPengampu: matchedTeacher.nama };
    }
    return m;
  });

  // 5. Sinkronkan identitas Bendahara antara SchoolInfo & HonorTarifSettings
  const bendahara = resolveBendaharaIdentity(input.honorSettings, input.schoolInfo);
  const nextSchoolInfo: SchoolInfo = {
    ...input.schoolInfo,
    treasurerName: bendahara.isDefaultPlaceholder ? (input.schoolInfo.treasurerName || '') : bendahara.name,
    treasurerNip: bendahara.nip || '-'
  };
  const nextHonorSettings: HonorTarifSettings = {
    ...input.honorSettings,
    namaBendahara: bendahara.name,
    nipBendahara: bendahara.nip || '-'
  };

  return {
    gtkList: nextGtkList,
    siswaList: nextSiswaList,
    rombelList: nextRombelList,
    mapelList: nextMapelList,
    schoolInfo: nextSchoolInfo,
    honorSettings: nextHonorSettings,
    changesCount
  };
}

/**
 * Menghitung daftar residu riil dari data Peserta Didik & GTK yang tersimpan
 */
export function computeLiveResiduItems(siswaList: SiswaItem[], gtkList: GTKItem[]): ResiduItem[] {
  const items: ResiduItem[] = [];

  siswaList.forEach((s) => {
    if (s.nikStatus !== 'Valid') {
      items.push({
        id: `res-siswa-${s.id}`,
        kategori: 'Peserta Didik',
        nama: `${s.nama} (${s.rombel || '-'})`,
        keterangan: `Status Dukcapil: ${s.nikStatus} • NISN: ${s.nisn || '-'}`,
        status: s.nikStatus === 'Residu Dukcapil' ? 'Kritis' : 'Perbaikan'
      });
    }
  });

  gtkList.forEach((g) => {
    if (g.jenisPtk !== 'Tenaga Kependidikan' && (g.totalJtm < 24 || g.statusInfoGtk !== 'Valid')) {
      items.push({
        id: `res-gtk-${g.id}`,
        kategori: 'GTK',
        nama: `${g.nama} (${g.mapelUtama})`,
        keterangan: `Beban JTM saat ini ${g.totalJtm} JP (< 24 JP wajib Info GTK).`,
        status: g.sertifikasi === 'Sudah Sertifikasi' ? 'Kritis' : 'Peringatan'
      });
    }
  });

  return items;
}
