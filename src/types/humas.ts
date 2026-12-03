export interface HumasTamuEntry {
  id: string;
  tanggal: string;
  waktuMasuk: string;
  namaTamu: string;
  instansiAsal: string;
  jabatan: string;
  noHp: string;
  keperluan: string;
  penerimaTamu: string;
  catatanTindakLanjut?: string;
  status: 'Selesai' | 'Perlu Tindak Lanjut';
}

export interface HumasKemitraanEntry {
  id: string;
  namaInstansi: string;
  kategori: 'DUDI / Perusahaan' | 'Perguruan Tinggi' | 'Instansi Pemerintah / Dinas' | 'Komite & Orang Tua' | 'Ikatan Alumni' | 'Media Massa';
  bidangKerjasama: string;
  penanggungJawab: string;
  telepon: string;
  nomorMou?: string;
  masaBerlaku: string;
  status: 'Aktif' | 'Dalam Penjajakan' | 'Perlu Perpanjangan';
}

export interface HumasPublikasiEntry {
  id: string;
  tanggal: string;
  judul: string;
  kanal: 'Website Sekolah' | 'Instagram / TikTok' | 'WhatsApp Wali Murid' | 'Media Massa Lokal' | 'Papan Pengumuman';
  kategori: 'Berita Kegiatan' | 'Prestasi Siswa' | 'Info SPMB / PPDB' | 'Pengumuman Kedinasan' | 'Kolaborasi Mitra';
  ringkasanKonten: string;
  penanggungJawab: string;
  status: 'Sudah Tayang' | 'Terjadwal' | 'Draf';
}

export interface HumasJurnalEntry {
  id: string;
  tanggal: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  kategori: string;
  judulKegiatan: string;
  uraian: string;
  hasilOutput: string;
  status: 'Selesai' | 'Dalam Proses';
}

export const KATEGORI_KEGIATAN_HUMAS: string[] = [
  'Penerimaan Tamu & Kunjungan Dinas',
  'Publikasi & Dokumentasi Media Sekolah',
  'Kemitraan Eksternal / DUDI / Perguruan Tinggi',
  'Komunikasi Komite & Wali Murid',
  'Sosialisasi SPMB / PPDB & Alumni',
  'Pembuatan Surat Edaran & Undangan Resmi'
];
