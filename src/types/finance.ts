export type KategoriPosKeuangan =
  | 'Syahriyah / SPP Bulanan'
  | 'SPP Bulanan'
  | 'Tunggakan Tahun Lalu'
  | 'Daftar Ulang'
  | 'Tunggakan Lain-lain'
  | 'DSP / Uang Gedung'
  | 'Praktik & Ujian'
  | 'Seragam & Buku'
  | 'Lainnya';

export interface PembayaranItem {
  id: string;
  siswaId: string;
  nisn: string;
  nipd: string;
  nama: string;
  jenisKelamin?: 'L' | 'P';
  rombel: string;
  waliKelas: string;
  pipStatus: 'Penerima Aktif' | 'Nominasi' | 'Bukan Penerima';
  nominalPip: number;

  // 1. Tunggakan Tahun Lalu
  tagihanTahunLalu: number;
  terbayarTahunLalu: number;
  sisaTahunLalu: number;

  // 2. Daftar Ulang
  tagihanDaftarUlang: number;
  terbayarDaftarUlang: number;
  sisaDaftarUlang: number;

  // 3. Syahriyah / SPP Bulanan
  sppBulanan: number;
  bulanMenunggak: string[];
  totalTagihanSPP: number;
  totalTagihanSyahriyah: number;
  terbayarSyahriyah: number;
  sisaSyahriyah: number;

  // 4. Tunggakan Lain-lain
  tagihanLainLain: number;
  terbayarLainLain: number;
  sisaLainLain: number;

  // Kompatibilitas DSP & Ujian
  tagihanDSP: number;
  terbayarDSP: number;
  tagihanUjian: number;
  terbayarUjian: number;

  // Total Akumulasi
  totalTagihan: number;
  totalTerbayar: number;
  sisaTunggakan: number; // JUMLAH (sisaTahunLalu + sisaDaftarUlang + sisaSyahriyah + sisaLainLain)
  status: 'Lunas' | 'Mencicil' | 'Menunggak' | 'Keringanan';
  terakhirBayar?: string;
  catatan?: string;
}

export interface TransaksiKwitansi {
  id: string;
  nomorKwitansi: string;
  tanggal: string;
  siswaId: string;
  namaSiswa: string;
  nisn: string;
  rombel: string;
  kategori: KategoriPosKeuangan;
  bulanDibayar?: string[];
  jumlah: number;
  metode: 'Tunai Kasir' | 'Transfer Bank BNI' | 'Alokasi Dana PIP';
  keterangan: string;
  penerima: string;
}

export interface TarifKategori {
  rombel: string;
  sppPerBulan: number;
  daftarUlang: number;
  tunggakanTahunLaluDefault?: number;
  tunggakanLainLainDefault?: number;
  dspGedung: number;
  biayaUjian: number;
}

export interface HonorTarifSettings {
  honorPerJtm: number;
  transportPerHadir: number;
  hariEfektifDefault: number;
  tunjanganWaka: number;
  tunjanganKepalaLabPerpus: number;
  tunjanganWaliKelas: number;
  tunjanganPembinaOsisEkskul: number;
  tunjanganOperator: number;
  tunjanganKepsek: number;
  tunjanganYayasanGty: number;
  potonganDansosDefault?: number;
  potonganBajuDefault?: number;
  namaBendahara: string;
  nipBendahara: string;
  tanggalCetakDefault: string;
}

export interface HonorTeacherOverride {
  gtkId: string;
  periode: string;
  jtmDibayar?: number;
  jumlahHadir?: number;
  honorMengajarCustom?: number;
  tunjanganJabatan?: number;
  tunjanganYayasan?: number;
  tunjanganKinerjaBonus?: number;
  potonganAbsensi?: number;
  potonganKoperasi?: number;
  potonganBpjsLain?: number;
  potonganDansos?: number;
  potonganBaju?: number;
  catatan?: string;
  statusBayar?: 'Sudah Dibayar' | 'Belum Dibayar';
  tanggalBayar?: string;
  metodeBayar?: 'Tunai Kas Sekolah' | 'Transfer Bank BNI' | 'Transfer Bank BRI';
}

export const DEFAULT_HONOR_TARIF: HonorTarifSettings = {
  honorPerJtm: 51500,
  transportPerHadir: 15000,
  hariEfektifDefault: 22,
  tunjanganWaka: 500000,
  tunjanganKepalaLabPerpus: 350000,
  tunjanganWaliKelas: 200000,
  tunjanganPembinaOsisEkskul: 150000,
  tunjanganOperator: 600000,
  tunjanganKepsek: 1500000,
  tunjanganYayasanGty: 150000,
  potonganDansosDefault: 0,
  potonganBajuDefault: 0,
  namaBendahara: 'Bendahara SMA NU Kaplongan',
  nipBendahara: '-',
  tanggalCetakDefault: ''
};

export interface BendaharaIdentity {
  name: string;
  nip: string;
  isDefaultPlaceholder: boolean;
}

const DEFAULT_BENDAHARA_PLACEHOLDER = 'Bendahara SMA NU Kaplongan';

/**
 * Mengambil identitas Bendahara aktif dengan prioritas:
 * 1) Pengaturan khusus Slip/Jurnal (bila sudah diisi nama selain placeholder bawaan)
 * 2) Identitas Bendahara di Profil Sekolah (`schoolInfo.treasurerName`)
 * 3) Fallback nama/NIP yang tersedia
 */
export function resolveBendaharaIdentity(
  honorSettings?: Partial<HonorTarifSettings>,
  schoolInfo?: { treasurerName?: string; treasurerNip?: string }
): BendaharaIdentity {
  const honorName = (honorSettings?.namaBendahara || '').trim();
  const honorNip = (honorSettings?.nipBendahara || '').trim();
  const schoolName = (schoolInfo?.treasurerName || '').trim();
  const schoolNip = (schoolInfo?.treasurerNip || '').trim();

  const hasCustomHonorName =
    Boolean(honorName) && honorName.toLowerCase() !== DEFAULT_BENDAHARA_PLACEHOLDER.toLowerCase();
  const hasCustomSchoolName =
    Boolean(schoolName) && schoolName.toLowerCase() !== DEFAULT_BENDAHARA_PLACEHOLDER.toLowerCase();

  const resolvedName = hasCustomHonorName
    ? honorName
    : hasCustomSchoolName
      ? schoolName
      : honorName || schoolName || DEFAULT_BENDAHARA_PLACEHOLDER;

  const isValidNip = (val: string) => Boolean(val) && val !== '-';
  const resolvedNip = isValidNip(honorNip)
    ? honorNip
    : isValidNip(schoolNip)
      ? schoolNip
      : honorNip || schoolNip || '-';

  return {
    name: resolvedName,
    nip: resolvedNip,
    isDefaultPlaceholder: resolvedName.toLowerCase() === DEFAULT_BENDAHARA_PLACEHOLDER.toLowerCase(),
  };
}

/**
 * Mengonversi angka rupiah ke teks Terbilang bahasa Indonesia.
 */
export function formatTerbilang(n: number): string {
  const num = Math.max(0, Math.floor(n));
  if (num === 0) return 'Nol';

  const convert = (val: number): string => {
    const bilangan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
    if (val < 12) return bilangan[val];
    if (val < 20) return convert(val - 10) + ' Belas';
    if (val < 100) return convert(Math.floor(val / 10)) + ' Puluh ' + convert(val % 10);
    if (val < 200) return 'Seratus ' + convert(val - 100);
    if (val < 1000) return convert(Math.floor(val / 100)) + ' Ratus ' + convert(val % 100);
    if (val < 2000) return 'Seribu ' + convert(val - 1000);
    if (val < 1000000) return convert(Math.floor(val / 1000)) + ' Ribu ' + convert(val % 1000);
    if (val < 1000000000) return convert(Math.floor(val / 1000000)) + ' Juta ' + convert(val % 1000000);
    return val.toString();
  };

  return convert(num).replace(/\s+/g, ' ').trim();
}

export const KATEGORI_JURNAL_KAS_MASUK = [
  'Syahriyah / SPP & Daftar Ulang',
  'Dana BOS / Pemerintah',
  'Bantuan Yayasan / Komite',
  'Penerimaan Lainnya'
] as const;

export const KATEGORI_JURNAL_KAS_KELUAR = [
  'Honorarium Guru & Tendik',
  'Operasional & ATK Kantor',
  'Listrik, Air & Internet',
  'Sarpras & Pemeliharaan',
  'Kegiatan Siswa / TKA & ABM',
  'Belanja Lainnya'
] as const;

export const KATEGORI_KERJA_BENDAHARA = [
  'Penerimaan SPP & Syahriyah',
  'Penggajian & Slip Honor GTK',
  'Pengelolaan BOS / ARKAS',
  'Pembukuan BKU & Pajak',
  'Penyusunan SPJ Keuangan',
  'Rekonsiliasi Bank & PIP',
  'Koordinasi Komite & Wali Kelas',
  'Lainnya'
] as const;

export interface JurnalKasEntry {
  id: string;
  tanggal: string; // YYYY-MM-DD
  nomorBukti: string;
  jenis: 'Pemasukan' | 'Pengeluaran';
  kategori: string;
  uraian: string;
  nominal: number;
  metode: 'Tunai Kas' | 'Rekening Bank BNI' | 'Rekening BOS';
  penanggungJawab: string;
  catatan?: string;
}

export interface JurnalKerjaBendaharaEntry {
  id: string;
  tanggal: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  durationMinutes: number;
  kategori: string;
  judulKegiatan: string;
  uraian: string;
  hasilOutput: string;
  kendala?: string;
  status: 'Selesai' | 'Dalam Proses';
}

export function resolveHonorJabatan(
  jenisPtk: string,
  tugasTambahanId: string | undefined,
  tugasTambahan: string | undefined,
  jtmTugasTambahan: number | undefined,
  tarif: HonorTarifSettings
): { label: string; amount: number } {
  const tId = (tugasTambahanId || '').toLowerCase();
  const tDesc = (tugasTambahan || '').toLowerCase();
  const jenis = (jenisPtk || '').toLowerCase();

  if (tId === 'kepala_sekolah' || jenis.includes('kepala sekolah')) {
    return { label: 'Tunjangan Kepala Sekolah', amount: tarif.tunjanganKepsek };
  }
  if (tId === 'operator_sekolah' || jenis.includes('tenaga kependidikan')) {
    return { label: 'Honor Pokok Operator & Tendik', amount: tarif.tunjanganOperator };
  }
  if (tId.startsWith('waka_') || tDesc.includes('wakil kepala')) {
    return { label: 'Tunjangan Wakil Kepala Sekolah (12 JP)', amount: tarif.tunjanganWaka };
  }
  if (tId === 'kepala_lab' || tId === 'kepala_perpus' || tDesc.includes('kepala lab') || tDesc.includes('kepala perpus')) {
    return { label: 'Tunjangan Kepala Lab / Perpustakaan (12 JP)', amount: tarif.tunjanganKepalaLabPerpus };
  }
  if (tId === 'wali_kelas' || tDesc.includes('wali kelas')) {
    return { label: 'Tunjangan Wali Kelas (2 JP)', amount: tarif.tunjanganWaliKelas };
  }
  if ((jtmTugasTambahan || 0) > 0 && !tDesc.includes('tidak ada')) {
    return { label: 'Tunjangan Tugas Tambahan', amount: tarif.tunjanganPembinaOsisEkskul };
  }
  return { label: 'Tunjangan Jabatan / Tugas Tambahan', amount: 0 };
}

export function computeSingleHonorTotals(
  gtk: {
    jtmTatapMuka: number;
    jtmTugasTambahan?: number;
    jenisPtk: string;
    statusKepegawaian: string;
    tugasTambahanId?: string;
    tugasTambahan?: string;
  },
  tarif: HonorTarifSettings,
  ov: Partial<HonorTeacherOverride> = {}
) {
  const defaultJab = resolveHonorJabatan(
    gtk.jenisPtk,
    gtk.tugasTambahanId,
    gtk.tugasTambahan,
    gtk.jtmTugasTambahan,
    tarif
  );
  const jtmDibayar = ov.jtmDibayar !== undefined ? ov.jtmDibayar : (Number(gtk.jtmTatapMuka) || 0);
  const jumlahHadir = ov.jumlahHadir !== undefined ? ov.jumlahHadir : tarif.hariEfektifDefault;
  const honorMengajar = ov.honorMengajarCustom !== undefined ? ov.honorMengajarCustom : jtmDibayar * tarif.honorPerJtm;
  const tunjanganJabatan = ov.tunjanganJabatan !== undefined ? ov.tunjanganJabatan : defaultJab.amount;
  const tunjanganYayasan =
    ov.tunjanganYayasan !== undefined ? ov.tunjanganYayasan : (gtk.statusKepegawaian === 'GTY' ? tarif.tunjanganYayasanGty : 0);
  const uangTransport = jumlahHadir * tarif.transportPerHadir;
  const insentifTambahan = ov.tunjanganKinerjaBonus || 0;
  const totalPenerimaan = honorMengajar + tunjanganJabatan + tunjanganYayasan + uangTransport + insentifTambahan;

  const potonganAbsensi = ov.potonganAbsensi || 0;
  const potonganKoperasi = ov.potonganKoperasi || 0;
  const potonganBpjsLain = ov.potonganBpjsLain || 0;
  const potonganDansos = ov.potonganDansos !== undefined ? ov.potonganDansos : (tarif.potonganDansosDefault || 0);
  const potonganBaju = ov.potonganBaju !== undefined ? ov.potonganBaju : (tarif.potonganBajuDefault || 0);
  const totalPotongan = potonganAbsensi + potonganKoperasi + potonganBpjsLain + potonganDansos + potonganBaju;
  const honorBersih = Math.max(0, totalPenerimaan - totalPotongan);

  return {
    jabatanLabel: defaultJab.label,
    jtmDibayar,
    jumlahHadir,
    honorMengajar,
    tunjanganJabatan,
    tunjanganYayasan,
    uangTransport,
    insentifTambahan,
    totalPenerimaan,
    potonganAbsensi,
    potonganKoperasi,
    potonganBpjsLain,
    potonganDansos,
    potonganBaju,
    totalPotongan,
    honorBersih
  };
}
