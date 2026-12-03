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

export interface HumasPerizinanEntry {
  id: string;
  nomorSurat: string;
  tanggalPengajuan: string;
  tanggalKegiatan: string;
  namaKegiatan: string;
  penyelenggara: string;
  lokasi: string;
  penanggungJawab: string;
  pesertaSasaran: string;
  statusIzin: 'Menunggu Persetujuan' | 'Disetujui Kepsek' | 'Perlu Revisi' | 'Selesai Terlaksana';
  catatanDisposisi?: string;
}

export interface HumasStudiKampusEntry {
  id: string;
  namaProgram: string;
  kampusTujuan: string;
  kotaTujuan: string;
  tanggalPelaksanaan: string;
  kelasSasaran: string;
  jumlahSiswa: number;
  jumlahPendamping: number;
  koordinator: string;
  estimasiBiayaPerSiswa: number;
  status: 'Perencanaan' | 'Izin Terbit' | 'Berangkat / Terlaksana' | 'Selesai & Laporan';
  catatan?: string;
}

export interface HumasAgendaEntry {
  id: string;
  tanggal: string;
  waktu: string;
  judulAgenda: string;
  kategori: 'Koordinasi Internal' | 'Kunjungan / Tamu' | 'Publikasi & Media' | 'Perizinan & Studi Kampus' | 'Kemitraan & Komite';
  penanggungJawab: string;
  prioritas: 'Tinggi' | 'Sedang' | 'Rendah';
  status: 'Belum Mulai' | 'Sedang Dikerjakan' | 'Selesai';
  catatan?: string;
}

export const KATEGORI_KEGIATAN_HUMAS: string[] = [
  'Penerimaan Tamu & Kunjungan Dinas',
  'Perizinan Kegiatan & Studi Kampus',
  'Publikasi & Dokumentasi Media Sekolah',
  'Kemitraan Eksternal / DUDI / Perguruan Tinggi',
  'Komunikasi Komite & Wali Murid',
  'Sosialisasi SPMB / PPDB & Alumni',
  'Pembuatan Surat Edaran & Undangan Resmi'
];
