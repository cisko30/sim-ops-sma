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
  catatan?: string;
  statusBayar?: 'Sudah Dibayar' | 'Belum Dibayar';
  tanggalBayar?: string;
  metodeBayar?: 'Tunai Kas Sekolah' | 'Transfer Bank BNI' | 'Transfer Bank BRI';
}

export const DEFAULT_HONOR_TARIF: HonorTarifSettings = {
  honorPerJtm: 40000,
  transportPerHadir: 15000,
  hariEfektifDefault: 22,
  tunjanganWaka: 500000,
  tunjanganKepalaLabPerpus: 350000,
  tunjanganWaliKelas: 200000,
  tunjanganPembinaOsisEkskul: 150000,
  tunjanganOperator: 600000,
  tunjanganKepsek: 1500000,
  tunjanganYayasanGty: 150000,
  namaBendahara: 'Bendahara SMA NU Kaplongan',
  nipBendahara: '-',
  tanggalCetakDefault: ''
};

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
