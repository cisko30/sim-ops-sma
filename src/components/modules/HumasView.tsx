import React, { useState, useMemo } from 'react';
import { SchoolInfo } from '../../types';
import {
  HumasTamuEntry,
  HumasKemitraanEntry,
  HumasPublikasiEntry,
  HumasJurnalEntry,
  HumasPerizinanEntry,
  HumasStudiKampusEntry,
  HumasAgendaEntry,
  KATEGORI_KEGIATAN_HUMAS
} from '../../types/humas';
import { KopSuratSlip } from './finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../common/DocumentSignatureBlock';
import { HumasPerizinanView } from './humas/HumasPerizinanView';
import { HumasStudiKampusView } from './humas/HumasStudiKampusView';
import { HumasAgendaTugasView } from './humas/HumasAgendaTugasView';
import { HumasLaporanView } from './humas/HumasLaporanView';

export type HumasSubType =
  | 'humas-perizinan'
  | 'humas-studi-kampus'
  | 'humas-kemitraan'
  | 'humas-agenda'
  | 'humas-publikasi'
  | 'humas-buku-tamu'
  | 'humas-laporan'
  | 'humas-spmb'
  | 'humas-surat'
  | 'humas-jurnal';

interface HumasViewProps {
  subType: HumasSubType;
  schoolInfo?: SchoolInfo;
  tamuList?: HumasTamuEntry[];
  kemitraanList?: HumasKemitraanEntry[];
  publikasiList?: HumasPublikasiEntry[];
  jurnalHumasList?: HumasJurnalEntry[];
  perizinanList?: HumasPerizinanEntry[];
  studiKampusList?: HumasStudiKampusEntry[];
  agendaList?: HumasAgendaEntry[];
  onUpdateTamu?: (items: HumasTamuEntry[]) => void;
  onUpdateKemitraan?: (items: HumasKemitraanEntry[]) => void;
  onUpdatePublikasi?: (items: HumasPublikasiEntry[]) => void;
  onUpdateJurnalHumas?: (items: HumasJurnalEntry[]) => void;
  onUpdatePerizinan?: (items: HumasPerizinanEntry[]) => void;
  onUpdateStudiKampus?: (items: HumasStudiKampusEntry[]) => void;
  onUpdateAgenda?: (items: HumasAgendaEntry[]) => void;
  onNavigateTab?: (path: string) => void;
  onUpdateSchoolInfo?: (updated: SchoolInfo) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
}

const PRESET_JURNAL_HUMAS: Omit<HumasJurnalEntry, 'id' | 'tanggal'>[] = [
  {
    startTime: '08:00',
    endTime: '09:30',
    durationMinutes: 90,
    kategori: 'Penerimaan Tamu & Kunjungan Dinas',
    judulKegiatan: 'Layanan Tamu Kedinasan & Koordinasi Pengawas Pembina SMA',
    uraian: 'Menyambut kunjungan tamu eksternal dan mendokumentasikan agenda konsultasi pembinaan administrasi sekolah di buku tamu resmi.',
    hasilOutput: 'Agenda kunjungan tercatat di Buku Tamu & disposisi Kepala Sekolah diteruskan.',
    status: 'Selesai'
  },
  {
    startTime: '10:00',
    endTime: '11:30',
    durationMinutes: 90,
    kategori: 'Publikasi & Dokumentasi Media Sekolah',
    judulKegiatan: 'Penyusunan Rilis Berita & Konten Informasi Akademik SMA NU Kaplongan',
    uraian: 'Mengumpulkan dokumentasi kegiatan belajar, ekstrakurikuler, serta menyiapkan rilis informasi untuk website sekolah dan media sosial resmi.',
    hasilOutput: 'Materi publikasi terjadwal tayang pada kanal informasi resmi sekolah.',
    status: 'Selesai'
  },
  {
    startTime: '13:00',
    endTime: '14:30',
    durationMinutes: 90,
    kategori: 'Komunikasi Komite & Wali Murid',
    judulKegiatan: 'Penyebaran Surat Edaran & Koordinasi Informasi kepada Wali Murid',
    uraian: 'Menyiapkan surat pemberitahuan kedinasan, koordinasi agenda rapat Komite Sekolah, serta layanan informasi orang tua siswa.',
    hasilOutput: 'Surat edaran tersampaikan dan respons wali murid terkelola.',
    status: 'Selesai'
  }
];

export const HumasView: React.FC<HumasViewProps> = ({
  subType,
  schoolInfo,
  tamuList = [],
  kemitraanList = [],
  publikasiList = [],
  jurnalHumasList = [],
  perizinanList = [],
  studiKampusList = [],
  agendaList = [],
  onUpdateTamu,
  onUpdateKemitraan,
  onUpdatePublikasi,
  onUpdateJurnalHumas,
  onUpdatePerizinan,
  onUpdateStudiKampus,
  onUpdateAgenda,
  onNavigateTab,
  onUpdateSchoolInfo,
  onShowToast,
  onAddActivity
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isPrintPreview, setIsPrintPreview] = useState(false);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('humas_kepsek');

  // Identitas Wakasek Humas (bisa diset langsung atau disimpan ke schoolInfo)
  const [humasLeaderDraft, setHumasLeaderDraft] = useState(schoolInfo?.humasName || '');
  const [humasNipDraft, setHumasNipDraft] = useState(schoolInfo?.humasNip || '-');
  const [isHumasModalOpen, setIsHumasModalOpen] = useState(false);

  // State Modal Buku Tamu
  const [isTamuModalOpen, setIsTamuModalOpen] = useState(false);
  const [tamuForm, setTamuForm] = useState<Omit<HumasTamuEntry, 'id'>>({
    tanggal: new Date().toISOString().slice(0, 10),
    waktuMasuk: '09:00',
    namaTamu: '',
    instansiAsal: '',
    jabatan: '',
    noHp: '',
    keperluan: '',
    penerimaTamu: schoolInfo?.humasName || 'Wakasek Humas / Kepala Sekolah',
    catatanTindakLanjut: '',
    status: 'Selesai'
  });

  // State Modal Kemitraan
  const [isMitraModalOpen, setIsMitraModalOpen] = useState(false);
  const [mitraForm, setMitraForm] = useState<Omit<HumasKemitraanEntry, 'id'>>({
    namaInstansi: '',
    kategori: 'DUDI / Perusahaan',
    bidangKerjasama: '',
    penanggungJawab: '',
    telepon: '',
    nomorMou: '',
    masaBerlaku: '2026 - 2027',
    status: 'Aktif'
  });

  // State Modal Publikasi
  const [isPubModalOpen, setIsPubModalOpen] = useState(false);
  const [pubForm, setPubForm] = useState<Omit<HumasPublikasiEntry, 'id'>>({
    tanggal: new Date().toISOString().slice(0, 10),
    judul: '',
    kanal: 'Instagram / TikTok',
    kategori: 'Berita Kegiatan',
    ringkasanKonten: '',
    penanggungJawab: schoolInfo?.humasName || 'Tim Humas SMA NU Kaplongan',
    status: 'Sudah Tayang'
  });

  // State Modal Jurnal Humas
  const [isJurnalModalOpen, setIsJurnalModalOpen] = useState(false);
  const [jurnalForm, setJurnalForm] = useState<Omit<HumasJurnalEntry, 'id'>>({
    tanggal: new Date().toISOString().slice(0, 10),
    startTime: '08:00',
    endTime: '09:30',
    durationMinutes: 90,
    kategori: KATEGORI_KEGIATAN_HUMAS[0],
    judulKegiatan: '',
    uraian: '',
    hasilOutput: '',
    status: 'Selesai'
  });

  // State Generator Broadcast SPMB / Pengumuman WA
  const [spmbTemplate, setSpmbTemplate] = useState<'spmb' | 'rapat-komite' | 'agenda-tka-abm' | 'prestasi'>('spmb');
  const [spmbYear, setSpmbYear] = useState(schoolInfo?.academicYear || '2026/2027');
  const [spmbJadwalInfo, setSpmbJadwalInfo] = useState('Gelombang I: 1 Februari - 30 April 2027 • Sekretariat Kampus SMA NU Kaplongan');
  const [spmbKontak, setSpmbKontak] = useState(schoolInfo?.phone || '(0234) 5742111');

  const broadcastText = useMemo(() => {
    const namaSekolah = schoolInfo?.schoolName || 'SMA NU Kaplongan';
    if (spmbTemplate === 'spmb') {
      return `*INFORMASI PENERIMAAN MURID BARU (SPMB / PPDB)*
*${namaSekolah.toUpperCase()} (${schoolInfo?.accreditation ? `TERAKREDITASI "${schoolInfo.accreditation}"` : 'TERAKREDITASI "A"'})*
Tahun Pelajaran ${spmbYear}

Assalamu'alaikum Warahmatullahi Wabarakatuh.
Mengundang putra-putri terbaik lulusan SMP/MTs untuk bergabung bersama *${namaSekolah}* (Aswaja An-Nahdliyah, Kurikulum Merdeka & Prestasi Akademik/Vokasi).

*Jadwal Pendaftaran:*
${spmbJadwalInfo}

*Keunggulan & Program:*
• Pembinaan Aswaja & Karakter Santri/Pelajar NU
• Persiapan Perguruan Tinggi (SNBP via Ledger Resmi & SNBT) serta TKA/ABM Pusmendik
• Beasiswa Program Indonesia Pintar (PIP) & Berprestasi

Info & Pendaftaran: ${spmbKontak}
Alamat: ${schoolInfo?.address || 'Jl. Raya Kaplongan No. 28, Karangampel, Indramayu'}

Wassalamu'alaikum Warahmatullahi Wabarakatuh.
_Bidang Kehumasan ${namaSekolah}_`;
    }
    if (spmbTemplate === 'rapat-komite') {
      return `*PEMBERITAHUAN & UNDANGAN WALI MURID / KOMITE*
*${namaSekolah.toUpperCase()}*

Assalamu'alaikum Warahmatullahi Wabarakatuh.
Dengan hormat, kami mengundang Bapak/Ibu Wali Murid & Pengurus Komite ${namaSekolah} untuk menghadiri agenda silaturahmi & musyawarah program semester pada:
${spmbJadwalInfo}

Mohon kehadiran tepat waktu demi kelancaran komunikasi sekolah dan orang tua.
Konfirmasi: ${spmbKontak}
_Bidang Kehumasan ${namaSekolah}_`;
    }
    if (spmbTemplate === 'agenda-tka-abm') {
      return `*INFO AKADEMIK & ASESMEN PUSMENDIK*
*${namaSekolah.toUpperCase()}*

Assalamu'alaikum Warahmatullahi Wabarakatuh.
Diberitahukan kepada seluruh peserta didik dan wali murid mengenai persiapan pelaksanaan *Tes Kemampuan Akademik (TKA)* & *Asesmen Bakat Murid (ABM)*:
${spmbJadwalInfo}

Mohon dukungan Bapak/Ibu dalam mendampingi kesiapan belajar putra-putrinya di rumah.
_Bidang Kehumasan ${namaSekolah}_`;
    }
    return `*KABAR PRESTASI & KEGIATAN SEKOLAH*
*${namaSekolah.toUpperCase()}*

Alhamdulillah! Segenap keluarga besar ${namaSekolah} mengucapkan selamat & apresiasi atas capaian peserta didik pada agenda terbaru:
${spmbJadwalInfo}

Mari terus doakan dan dukung generasi unggul berakhlakul karimah.
_${namaSekolah} • ${spmbKontak}_`;
  }, [spmbTemplate, spmbYear, spmbJadwalInfo, spmbKontak, schoolInfo]);

  // State Generator Surat Humas
  const [suratJenis, setSuratJenis] = useState<'undangan-wali' | 'undangan-komite' | 'edaran-resmi' | 'permohonan-mitra'>('undangan-wali');
  const [suratNomor, setSuratNomor] = useState('421.3/112/HUMAS-SMANU/XII/2026');
  const [suratKepada, setSuratKepada] = useState('Bapak/Ibu Orang Tua / Wali Peserta Didik SMA NU Kaplongan');
  const [suratTempat, setSuratTempat] = useState('Aula Gedung Utama SMA NU Kaplongan');
  const [suratWaktu, setSuratWaktu] = useState('Sabtu, 12 Desember 2026 • Pukul 08.30 WIB s.d. Selesai');
  const [suratIsi, setSuratIsi] = useState(
    'Sehubungan dengan persiapan evaluasi akhir Semester Ganjil Tahun Pelajaran 2026/2027 serta koordinasi program kemitraan dan kegiatan siswa, dengan ini kami mengharap kehadiran Bapak/Ibu dalam rapat koordinasi tersebut.'
  );
  const [suratSigMode, setSuratSigMode] = useState<SignatureFormatMode>('kepsek_only');

  const handleSaveHumasLeader = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSchoolInfo || !schoolInfo) {
      setIsHumasModalOpen(false);
      return;
    }
    onUpdateSchoolInfo({
      ...schoolInfo,
      humasName: humasLeaderDraft.trim(),
      humasNip: humasNipDraft.trim() || '-'
    });
    setIsHumasModalOpen(false);
    onShowToast(`Identitas Wakasek Humas "${humasLeaderDraft.trim() || 'Wakasek Humas'}" disimpan!`);
  };

  const humasLeaderModal = isHumasModalOpen ? (
    <div className="no-print print:hidden fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">Atur Identitas Wakasek Humas</h3>
          <button type="button" onClick={() => setIsHumasModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>
        <form onSubmit={handleSaveHumasLeader} className="p-4 space-y-3 text-xs">
          <div>
            <label className="font-bold block mb-1">Nama Lengkap &amp; Gelar Wakasek Humas</label>
            <input
              type="text"
              required
              autoFocus
              value={humasLeaderDraft}
              onChange={(e) => setHumasLeaderDraft(e.target.value)}
              placeholder="Contoh: H. Abdul Ghofur, S.Ag"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
            />
          </div>
          <div>
            <label className="font-bold block mb-1">NIP / NUPTK</label>
            <input
              type="text"
              value={humasNipDraft}
              onChange={(e) => setHumasNipDraft(e.target.value)}
              placeholder="-"
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono"
            />
          </div>
          <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
            <button type="button" onClick={() => setIsHumasModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">
              Batal
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">
              Simpan Identitas
            </button>
          </div>
        </form>
      </div>
    </div>
  ) : null;

  // CSV Export Helper
  const downloadCsv = (headers: string[], rows: (string | number)[][], filename: string) => {
    const csv =
      '\uFEFF' +
      [headers.join(','), ...rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))].join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // ==================== HANDLERS CRUD ====================
  const handleSaveTamu = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTamu) return;
    const entry: HumasTamuEntry = { ...tamuForm, id: `tamu-${Date.now()}` };
    onUpdateTamu([entry, ...tamuList]);
    onAddActivity?.('Buku Tamu Humas', `${entry.namaTamu} (${entry.instansiAsal}) - ${entry.keperluan}`);
    onShowToast(`Kunjungan tamu "${entry.namaTamu}" berhasil dicatat.`);
    setIsTamuModalOpen(false);
    setTamuForm({ ...tamuForm, namaTamu: '', instansiAsal: '', jabatan: '', noHp: '', keperluan: '', catatanTindakLanjut: '' });
  };

  const handleSaveMitra = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateKemitraan) return;
    const entry: HumasKemitraanEntry = { ...mitraForm, id: `mitra-${Date.now()}` };
    onUpdateKemitraan([entry, ...kemitraanList]);
    onAddActivity?.('Kemitraan Eksternal Humas', `Menambahkan mitra ${entry.namaInstansi} (${entry.kategori})`);
    onShowToast(`Mitra "${entry.namaInstansi}" berhasil ditambahkan.`);
    setIsMitraModalOpen(false);
    setMitraForm({ ...mitraForm, namaInstansi: '', bidangKerjasama: '', penanggungJawab: '', telepon: '', nomorMou: '' });
  };

  const handleSavePublikasi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdatePublikasi) return;
    const entry: HumasPublikasiEntry = { ...pubForm, id: `pub-${Date.now()}` };
    onUpdatePublikasi([entry, ...publikasiList]);
    onAddActivity?.('Publikasi Humas', `${entry.judul} via ${entry.kanal}`);
    onShowToast(`Konten publikasi "${entry.judul}" berhasil disimpan.`);
    setIsPubModalOpen(false);
    setPubForm({ ...pubForm, judul: '', ringkasanKonten: '' });
  };

  const handleSaveJurnal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateJurnalHumas) return;
    const [sh, sm] = jurnalForm.startTime.split(':').map(Number);
    const [eh, em] = jurnalForm.endTime.split(':').map(Number);
    const dur = Math.max(30, eh * 60 + em - (sh * 60 + sm));
    const entry: HumasJurnalEntry = { ...jurnalForm, durationMinutes: dur, id: `jhum-${Date.now()}` };
    onUpdateJurnalHumas([entry, ...jurnalHumasList]);
    onAddActivity?.('Jurnal Harian Humas', entry.judulKegiatan);
    onShowToast(`Kegiatan Humas "${entry.judulKegiatan}" dicatat.`);
    setIsJurnalModalOpen(false);
    setJurnalForm({ ...jurnalForm, judulKegiatan: '', uraian: '', hasilOutput: '' });
  };

  const handleAutoGenerateJurnal = () => {
    if (!onUpdateJurnalHumas) return;
    const today = new Date().toISOString().slice(0, 10);
    const created: HumasJurnalEntry[] = PRESET_JURNAL_HUMAS.map((p, i) => ({
      ...p,
      id: `jhum-auto-${Date.now()}-${i}`,
      tanggal: today
    }));
    onUpdateJurnalHumas([...created, ...jurnalHumasList]);
    onShowToast(`${created.length} log kegiatan harian Humas berhasil dibuat otomatis!`);
  };

  // ==================== PRINT PREVIEW (BUKU TAMU / MITRA / JURNAL HUMAS) ====================
  if (isPrintPreview && (subType === 'humas-buku-tamu' || subType === 'humas-jurnal' || subType === 'humas-kemitraan')) {
    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsPrintPreview(false)}
            className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">arrow_back</span>
            <span>Kembali ke Humas</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <SignatureFormatSelector
              value={sigMode}
              onChange={setSigMode}
              allowedModes={['humas_kepsek', 'kepsek_only', 'ops_kepsek']}
              compact
            />
            {onUpdateSchoolInfo && (
              <button
                type="button"
                onClick={() => {
                  setHumasLeaderDraft(schoolInfo?.humasName || '');
                  setHumasNipDraft(schoolInfo?.humasNip || '-');
                  setIsHumasModalOpen(true);
                }}
                className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 text-amber-800 dark:text-amber-300 text-xs font-bold cursor-pointer"
              >
                {schoolInfo?.humasName ? `Humas: ${schoolInfo.humasName}` : 'Isi Nama Wakasek Humas'}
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

        {humasLeaderModal}

        <div id="printable-humas" className="bg-white text-slate-900 rounded-2xl border border-surface-container shadow-md p-6 print:shadow-none print:border-none print:p-0 text-xs">
          <KopSuratSlip schoolInfo={schoolInfo} />

          <div className="text-center space-y-0.5 mb-3">
            <h3 className="text-sm font-black uppercase tracking-wide underline">
              {subType === 'humas-buku-tamu' && 'BUKU TAMU & REKAP KUNJUNGAN KEDINASAN BIDANG HUMAS'}
              {subType === 'humas-kemitraan' && 'DAFTAR KEMITRAAN EKSTERNAL, DUDI, KOMITE & ALUMNI'}
              {subType === 'humas-jurnal' && 'LAPORAN KINERJA & JURNAL KERJA HARIAN WAKASEK HUMAS'}
            </h3>
            <p className="text-[11px] font-bold text-slate-700">
              Tahun Pelajaran {schoolInfo?.academicYear || '2026/2027'} • {schoolInfo?.schoolName || 'SMA NU Kaplongan'}
            </p>
          </div>

          {subType === 'humas-buku-tamu' && (
            <table className="w-full text-left border-collapse border border-slate-800 text-[10px] print:text-[7.5pt]">
              <thead>
                <tr className="bg-slate-100 font-bold border-b-2 border-slate-800">
                  <th className="border border-slate-700 py-1.5 px-1.5 text-center w-7">No</th>
                  <th className="border border-slate-700 py-1.5 px-2">Tanggal &amp; Jam</th>
                  <th className="border border-slate-700 py-1.5 px-2">Nama Tamu &amp; Jabatan</th>
                  <th className="border border-slate-700 py-1.5 px-2">Instansi Asal</th>
                  <th className="border border-slate-700 py-1.5 px-2">Keperluan / Agenda</th>
                  <th className="border border-slate-700 py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {tamuList.length === 0 ? (
                  <tr><td colSpan={6} className="border border-slate-700 py-4 text-center text-slate-500">Belum ada data kunjungan tamu.</td></tr>
                ) : tamuList.map((t, i) => (
                  <tr key={t.id}>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{i + 1}</td>
                    <td className="border border-slate-700 py-1.5 px-2 font-mono">{t.tanggal} ({t.waktuMasuk})</td>
                    <td className="border border-slate-700 py-1.5 px-2"><div className="font-bold">{t.namaTamu}</div><div className="text-[9px]">{t.jabatan} • {t.noHp}</div></td>
                    <td className="border border-slate-700 py-1.5 px-2">{t.instansiAsal}</td>
                    <td className="border border-slate-700 py-1.5 px-2">{t.keperluan}</td>
                    <td className="border border-slate-700 py-1.5 px-2 text-center font-semibold">{t.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {subType === 'humas-kemitraan' && (
            <table className="w-full text-left border-collapse border border-slate-800 text-[10px] print:text-[7.5pt]">
              <thead>
                <tr className="bg-slate-100 font-bold border-b-2 border-slate-800">
                  <th className="border border-slate-700 py-1.5 px-1.5 text-center w-7">No</th>
                  <th className="border border-slate-700 py-1.5 px-2">Instansi / Mitra</th>
                  <th className="border border-slate-700 py-1.5 px-2">Kategori</th>
                  <th className="border border-slate-700 py-1.5 px-2">Bidang Kerjasama</th>
                  <th className="border border-slate-700 py-1.5 px-2">No. MoU / Masa Berlaku</th>
                  <th className="border border-slate-700 py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {kemitraanList.length === 0 ? (
                  <tr><td colSpan={6} className="border border-slate-700 py-4 text-center text-slate-500">Belum ada daftar kemitraan.</td></tr>
                ) : kemitraanList.map((m, i) => (
                  <tr key={m.id}>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{i + 1}</td>
                    <td className="border border-slate-700 py-1.5 px-2"><div className="font-bold">{m.namaInstansi}</div><div className="text-[9px]">PIC: {m.penanggungJawab} ({m.telepon})</div></td>
                    <td className="border border-slate-700 py-1.5 px-2">{m.kategori}</td>
                    <td className="border border-slate-700 py-1.5 px-2">{m.bidangKerjasama}</td>
                    <td className="border border-slate-700 py-1.5 px-2 font-mono">{m.nomorMou || '-'} ({m.masaBerlaku})</td>
                    <td className="border border-slate-700 py-1.5 px-2 text-center font-semibold">{m.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {subType === 'humas-jurnal' && (
            <table className="w-full text-left border-collapse border border-slate-800 text-[10px] print:text-[7.5pt]">
              <thead>
                <tr className="bg-slate-100 font-bold border-b-2 border-slate-800">
                  <th className="border border-slate-700 py-1.5 px-1.5 text-center w-7">No</th>
                  <th className="border border-slate-700 py-1.5 px-2">Tanggal &amp; Jam</th>
                  <th className="border border-slate-700 py-1.5 px-2">Kegiatan Humas</th>
                  <th className="border border-slate-700 py-1.5 px-2">Uraian Pelaksanaan</th>
                  <th className="border border-slate-700 py-1.5 px-2">Hasil / Output</th>
                  <th className="border border-slate-700 py-1.5 px-2 text-center">Status</th>
                </tr>
              </thead>
              <tbody>
                {jurnalHumasList.length === 0 ? (
                  <tr><td colSpan={6} className="border border-slate-700 py-4 text-center text-slate-500">Belum ada log kegiatan Humas.</td></tr>
                ) : jurnalHumasList.map((j, i) => (
                  <tr key={j.id}>
                    <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{i + 1}</td>
                    <td className="border border-slate-700 py-1.5 px-2 font-mono whitespace-nowrap">{j.tanggal}<br />{j.startTime}-{j.endTime}</td>
                    <td className="border border-slate-700 py-1.5 px-2"><div className="font-bold">{j.judulKegiatan}</div><div className="text-[9px] text-slate-600">{j.kategori}</div></td>
                    <td className="border border-slate-700 py-1.5 px-2">{j.uraian}</td>
                    <td className="border border-slate-700 py-1.5 px-2">{j.hasilOutput}</td>
                    <td className="border border-slate-700 py-1.5 px-2 text-center font-semibold">{j.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          <DocumentSignatureBlock mode={sigMode} schoolInfo={schoolInfo} className="slip-signatures" />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {humasLeaderModal}

      {subType === 'humas-perizinan' && (
        <HumasPerizinanView
          schoolInfo={schoolInfo}
          list={perizinanList}
          onUpdate={(items) => onUpdatePerizinan?.(items)}
          onShowToast={onShowToast}
          onAddActivity={onAddActivity}
        />
      )}

      {subType === 'humas-studi-kampus' && (
        <HumasStudiKampusView
          schoolInfo={schoolInfo}
          list={studiKampusList}
          onUpdate={(items) => onUpdateStudiKampus?.(items)}
          onShowToast={onShowToast}
          onAddActivity={onAddActivity}
        />
      )}

      {subType === 'humas-agenda' && (
        <HumasAgendaTugasView
          schoolInfo={schoolInfo}
          list={agendaList}
          onUpdate={(items) => onUpdateAgenda?.(items)}
          jurnalHumasList={jurnalHumasList}
          onUpdateJurnalHumas={onUpdateJurnalHumas}
          onShowToast={onShowToast}
          onAddActivity={onAddActivity}
        />
      )}

      {subType === 'humas-laporan' && (
        <HumasLaporanView
          schoolInfo={schoolInfo}
          perizinanList={perizinanList}
          studiKampusList={studiKampusList}
          kemitraanList={kemitraanList}
          agendaList={agendaList}
          publikasiList={publikasiList}
          tamuList={tamuList}
          jurnalHumasList={jurnalHumasList}
          onNavigateTab={onNavigateTab}
          onShowToast={onShowToast}
        />
      )}

      {/* 1. BUKU TAMU & KUNJUNGAN DINAS */}
      {subType === 'humas-buku-tamu' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Total Kunjungan Tamu</span>
              <div className="text-2xl font-black text-primary mt-1">{tamuList.length} Tamu</div>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Selesai Dilayani</span>
              <div className="text-2xl font-black text-emerald-600 mt-1">{tamuList.filter((t) => t.status === 'Selesai').length} Kunjungan</div>
            </div>
            <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs">
              <span className="text-xs font-bold text-slate-500 uppercase">Perlu Tindak Lanjut</span>
              <div className="text-2xl font-black text-amber-600 mt-1">{tamuList.filter((t) => t.status !== 'Selesai').length} Agenda</div>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama tamu, instansi, atau keperluan..."
                className="flex-1 min-w-[220px] max-w-md px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      ['Tanggal', 'Jam', 'Nama Tamu', 'Instansi', 'Jabatan', 'HP', 'Keperluan', 'Status'],
                      tamuList.map((t) => [t.tanggal, t.waktuMasuk, t.namaTamu, t.instansiAsal, t.jabatan, t.noHp, t.keperluan, t.status]),
                      `Buku_Tamu_Humas_${new Date().toISOString().slice(0, 10)}.csv`
                    )
                  }
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                >
                  Ekspor CSV
                </button>
                <button
                  type="button"
                  onClick={() => setIsPrintPreview(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">print</span>
                  <span>Cetak Buku Tamu A4</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsTamuModalOpen(true)}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">person_add</span>
                  <span>+ Catat Tamu</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold border-b border-slate-200 dark:border-slate-700">
                    <th className="py-2.5 px-3">Tanggal &amp; Jam</th>
                    <th className="py-2.5 px-3">Nama Tamu</th>
                    <th className="py-2.5 px-3">Instansi Asal</th>
                    <th className="py-2.5 px-3">Keperluan</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                  {tamuList
                    .filter((t) => `${t.namaTamu} ${t.instansiAsal} ${t.keperluan}`.toLowerCase().includes(searchQuery.toLowerCase()))
                    .map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">{t.tanggal} • {t.waktuMasuk}</td>
                        <td className="py-2.5 px-3"><div className="font-bold text-primary dark:text-sky-400">{t.namaTamu}</div><div className="text-[10.5px] text-slate-500">{t.jabatan} ({t.noHp || '-'})</div></td>
                        <td className="py-2.5 px-3">{t.instansiAsal}</td>
                        <td className="py-2.5 px-3">{t.keperluan}</td>
                        <td className="py-2.5 px-3 text-center">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${t.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                            {t.status}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => onUpdateTamu?.(tamuList.filter((i) => i.id !== t.id))}
                            className="text-rose-600 hover:underline text-[11px] font-semibold cursor-pointer"
                          >
                            Hapus
                          </button>
                        </td>
                      </tr>
                    ))}
                  {tamuList.length === 0 && (
                    <tr><td colSpan={6} className="py-8 text-center text-slate-500">Belum ada kunjungan tamu tercatat. Klik <strong>+ Catat Tamu</strong> untuk memulai.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {isTamuModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="font-bold text-sm">Catat Tamu &amp; Kunjungan Kedinasan</h3>
                  <button type="button" onClick={() => setIsTamuModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleSaveTamu} className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Tanggal</label>
                      <input type="date" required value={tamuForm.tanggal} onChange={(e) => setTamuForm({ ...tamuForm, tanggal: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Jam Kedatangan</label>
                      <input type="time" required value={tamuForm.waktuMasuk} onChange={(e) => setTamuForm({ ...tamuForm, waktuMasuk: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Nama Lengkap Tamu</label>
                      <input type="text" required value={tamuForm.namaTamu} onChange={(e) => setTamuForm({ ...tamuForm, namaTamu: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Instansi / Asal</label>
                      <input type="text" required value={tamuForm.instansiAsal} onChange={(e) => setTamuForm({ ...tamuForm, instansiAsal: e.target.value })} placeholder="Contoh: KCD Wilayah IX Jabar" className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Jabatan / Status</label>
                      <input type="text" value={tamuForm.jabatan} onChange={(e) => setTamuForm({ ...tamuForm, jabatan: e.target.value })} placeholder="Pengawas / Wali Murid / Mitra" className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">No. HP / WhatsApp</label>
                      <input type="text" value={tamuForm.noHp} onChange={(e) => setTamuForm({ ...tamuForm, noHp: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Keperluan Kunjungan</label>
                    <textarea rows={2} required value={tamuForm.keperluan} onChange={(e) => setTamuForm({ ...tamuForm, keperluan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setIsTamuModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-rose-600 text-white font-bold cursor-pointer">Simpan Tamu</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. MITRA EKSTERNAL, DUDI, KOMITE & ALUMNI */}
      {subType === 'humas-kemitraan' && (
        <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-base text-primary dark:text-sky-400">Jejaring Kemitraan Eksternal, DUDI, Perguruan Tinggi &amp; Alumni</h3>
              <p className="text-xs text-slate-500">Arsip MoU kerjasama, komite sekolah, media partner, dan ikatan alumni SMA NU Kaplongan</p>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setIsPrintPreview(true)} className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">print</span>
                <span>Cetak Daftar Mitra A4</span>
              </button>
              <button type="button" onClick={() => setIsMitraModalOpen(true)} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-base">add_business</span>
                <span>+ Tambah Mitra</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {kemitraanList.map((m) => (
              <div key={m.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold">{m.kategori}</span>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5">{m.namaInstansi}</h4>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${m.status === 'Aktif' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>{m.status}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-300">{m.bidangKerjasama}</p>
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span>PIC: {m.penanggungJawab} ({m.telepon || '-'})</span>
                  <button type="button" onClick={() => onUpdateKemitraan?.(kemitraanList.filter((i) => i.id !== m.id))} className="text-rose-600 hover:underline font-semibold cursor-pointer">Hapus</button>
                </div>
              </div>
            ))}
            {kemitraanList.length === 0 && (
              <div className="col-span-full py-8 text-center text-xs text-slate-500">Belum ada daftar kemitraan terdaftar. Klik <strong>+ Tambah Mitra</strong> untuk menambahkan.</div>
            )}
          </div>

          {isMitraModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="font-bold text-sm">Tambah Mitra / Instansi Kerjasama</h3>
                  <button type="button" onClick={() => setIsMitraModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleSaveMitra} className="p-4 space-y-3 text-xs">
                  <div>
                    <label className="font-bold block mb-1">Nama Instansi / Lembaga / Komite</label>
                    <input type="text" required value={mitraForm.namaInstansi} onChange={(e) => setMitraForm({ ...mitraForm, namaInstansi: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Kategori Mitra</label>
                      <select value={mitraForm.kategori} onChange={(e) => setMitraForm({ ...mitraForm, kategori: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                        <option value="DUDI / Perusahaan">DUDI / Perusahaan</option>
                        <option value="Perguruan Tinggi">Perguruan Tinggi</option>
                        <option value="Instansi Pemerintah / Dinas">Instansi Pemerintah / Dinas</option>
                        <option value="Komite & Orang Tua">Komite &amp; Orang Tua</option>
                        <option value="Ikatan Alumni">Ikatan Alumni</option>
                        <option value="Media Massa">Media Massa</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Status Kerjasama</label>
                      <select value={mitraForm.status} onChange={(e) => setMitraForm({ ...mitraForm, status: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                        <option value="Aktif">Aktif</option>
                        <option value="Dalam Penjajakan">Dalam Penjajakan</option>
                        <option value="Perlu Perpanjangan">Perlu Perpanjangan</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Bidang Kerjasama / Bentuk MoU</label>
                    <input type="text" required value={mitraForm.bidangKerjasama} onChange={(e) => setMitraForm({ ...mitraForm, bidangKerjasama: e.target.value })} placeholder="Contoh: Sosialisasi Masuk PTN & Beasiswa KIP Kuliah" className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold block mb-1">PIC Mitra</label>
                      <input type="text" required value={mitraForm.penanggungJawab} onChange={(e) => setMitraForm({ ...mitraForm, penanggungJawab: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">No. Telepon</label>
                      <input type="text" value={mitraForm.telepon} onChange={(e) => setMitraForm({ ...mitraForm, telepon: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">No. MoU</label>
                      <input type="text" value={mitraForm.nomorMou} onChange={(e) => setMitraForm({ ...mitraForm, nomorMou: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setIsMitraModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Simpan Mitra</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3. PUBLIKASI & DOKUMENTASI KEGIATAN */}
      {subType === 'humas-publikasi' && (
        <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-base text-primary dark:text-sky-400">Agenda Berita, Dokumentasi &amp; Kanal Publikasi Sekolah</h3>
              <p className="text-xs text-slate-500">Catat jadwal rilis konten website, media sosial resmi, dan liputan kegiatan SMA NU Kaplongan</p>
            </div>
            <button type="button" onClick={() => setIsPubModalOpen(true)} className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-base">post_add</span>
              <span>+ Tambah Publikasi</span>
            </button>
          </div>

          <div className="space-y-3">
            {publikasiList.map((p) => (
              <div key={p.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[11px] text-slate-500">{p.tanggal}</span>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-800 text-[10px] font-bold">{p.kanal}</span>
                    <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">{p.kategori}</span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{p.judul}</h4>
                  <p className="text-slate-600 dark:text-slate-300">{p.ringkasanKonten}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(`*${p.judul}*\n\n${p.ringkasanKonten}\n\n— ${schoolInfo?.schoolName || 'SMA NU Kaplongan'}`);
                      onShowToast('Teks publikasi disalin ke clipboard!');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold cursor-pointer"
                  >
                    Salin Caption
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdatePublikasi?.(publikasiList.filter((i) => i.id !== p.id))}
                    className="text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    Hapus
                  </button>
                </div>
              </div>
            ))}
            {publikasiList.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">Belum ada daftar rilis berita/publikasi. Klik <strong>+ Tambah Publikasi</strong> untuk mencatat konten Humas.</div>
            )}
          </div>

          {isPubModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="font-bold text-sm">Tambah Agenda / Berita Publikasi</h3>
                  <button type="button" onClick={() => setIsPubModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleSavePublikasi} className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="font-bold block mb-1">Tanggal Tayang</label>
                      <input type="date" required value={pubForm.tanggal} onChange={(e) => setPubForm({ ...pubForm, tanggal: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Kanal Publikasi</label>
                      <select value={pubForm.kanal} onChange={(e) => setPubForm({ ...pubForm, kanal: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                        <option value="Instagram / TikTok">Instagram / TikTok</option>
                        <option value="Website Sekolah">Website Sekolah</option>
                        <option value="WhatsApp Wali Murid">WhatsApp Wali Murid</option>
                        <option value="Media Massa Lokal">Media Massa Lokal</option>
                        <option value="Papan Pengumuman">Papan Pengumuman</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Judul Berita / Konten</label>
                    <input type="text" required value={pubForm.judul} onChange={(e) => setPubForm({ ...pubForm, judul: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold" />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Ringkasan Isi / Caption</label>
                    <textarea rows={3} required value={pubForm.ringkasanKonten} onChange={(e) => setPubForm({ ...pubForm, ringkasanKonten: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setIsPubModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-cyan-600 text-white font-bold cursor-pointer">Simpan Konten</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 4. INFO SPMB & BROADCAST WA */}
      {subType === 'humas-spmb' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-3 text-xs">
            <h3 className="font-bold text-base text-primary dark:text-sky-400">Generator Broadcast Info SPMB &amp; Pengumuman</h3>
            <div>
              <label className="font-bold block mb-1">Jenis Pesan Pengumuman</label>
              <select value={spmbTemplate} onChange={(e) => setSpmbTemplate(e.target.value as any)} className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold">
                <option value="spmb">Info Pendaftaran Murid Baru (SPMB / PPDB)</option>
                <option value="rapat-komite">Undangan Rapat Wali Murid &amp; Komite</option>
                <option value="agenda-tka-abm">Pemberitahuan Asesmen TKA &amp; ABM Pusmendik</option>
                <option value="prestasi">Syiar &amp; Ucapan Prestasi Siswa</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Tahun Pelajaran</label>
              <input type="text" value={spmbYear} onChange={(e) => setSpmbYear(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="font-bold block mb-1">Rincian Jadwal / Waktu / Tempat</label>
              <textarea rows={3} value={spmbJadwalInfo} onChange={(e) => setSpmbJadwalInfo(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="font-bold block mb-1">Kontak Narahubung Humas / Panitia</label>
              <input type="text" value={spmbKontak} onChange={(e) => setSpmbKontak(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
          </div>

          <div className="lg:col-span-7 p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-emerald-700 dark:text-emerald-400">Pratinjau Pesan Siap Kirim WhatsApp</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(broadcastText);
                    onShowToast('Format broadcast WhatsApp Humas berhasil disalin!');
                  }}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 font-bold cursor-pointer"
                >
                  Salin Teks WA
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(broadcastText)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">send</span>
                  <span>Buka WhatsApp</span>
                </a>
              </div>
            </div>
            <pre className="p-4 rounded-xl bg-emerald-50/60 dark:bg-slate-800 border border-emerald-200 dark:border-slate-700 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-800 dark:text-slate-100">
              {broadcastText}
            </pre>
          </div>
        </div>
      )}

      {/* 5. SURAT EDARAN & UNDANGAN HUMAS (CETAK A4) */}
      {subType === 'humas-surat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="no-print lg:col-span-5 p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
              <h3 className="font-bold text-sm text-primary dark:text-sky-400">Konfigurasi Surat Humas</h3>
              {onUpdateSchoolInfo && (
                <button type="button" onClick={() => setIsHumasModalOpen(true)} className="text-[11px] font-bold text-primary hover:underline cursor-pointer">
                  Atur Nama Humas
                </button>
              )}
            </div>
            <div>
              <label className="font-bold block mb-1">Jenis Surat Kedinasan Humas</label>
              <select value={suratJenis} onChange={(e) => setSuratJenis(e.target.value as any)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold">
                <option value="undangan-wali">Surat Undangan Orang Tua / Wali Murid</option>
                <option value="undangan-komite">Surat Undangan Rapat Komite Sekolah</option>
                <option value="edaran-resmi">Surat Edaran Kedinasan Sekolah</option>
                <option value="permohonan-mitra">Surat Permohonan Kemitraan / Kunjungan Mitra</option>
              </select>
            </div>
            <div>
              <label className="font-bold block mb-1">Nomor Surat Resmi</label>
              <input type="text" value={suratNomor} onChange={(e) => setSuratNomor(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono font-bold" />
            </div>
            <div>
              <label className="font-bold block mb-1">Kepada Yth.</label>
              <input type="text" value={suratKepada} onChange={(e) => setSuratKepada(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="font-bold block mb-1">Hari / Tanggal / Waktu Acara</label>
              <input type="text" value={suratWaktu} onChange={(e) => setSuratWaktu(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="font-bold block mb-1">Tempat Kegiatan</label>
              <input type="text" value={suratTempat} onChange={(e) => setSuratTempat(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div>
              <label className="font-bold block mb-1">Isi Pokok Surat</label>
              <textarea rows={3} value={suratIsi} onChange={(e) => setSuratIsi(e.target.value)} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
            </div>
            <div className="pt-1">
              <SignatureFormatSelector value={suratSigMode} onChange={setSuratSigMode} allowedModes={['kepsek_only', 'humas_kepsek', 'ops_kepsek']} compact />
            </div>
            <button type="button" onClick={() => window.print()} className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-base">print</span>
              <span>Cetak Surat A4 Resmi</span>
            </button>
          </div>

          <div id="printable-humas" className="lg:col-span-7 p-6 sm:p-8 rounded-2xl bg-white text-black border border-surface-container shadow-md print:shadow-none print:border-none print:p-0 text-xs space-y-4">
            <KopSuratSlip schoolInfo={schoolInfo} />
            <div className="space-y-1 text-[11px]">
              <div><span className="inline-block w-20 font-semibold">Nomor</span>: <span className="font-mono font-bold">{suratNomor}</span></div>
              <div><span className="inline-block w-20 font-semibold">Lampiran</span>: -</div>
              <div>
                <span className="inline-block w-20 font-semibold">Perihal</span>:{' '}
                <strong className="underline">
                  {suratJenis === 'undangan-wali' && 'Undangan Pertemuan Wali Murid'}
                  {suratJenis === 'undangan-komite' && 'Undangan Musyawarah Komite Sekolah'}
                  {suratJenis === 'edaran-resmi' && 'Surat Edaran Resmi Kedinasan'}
                  {suratJenis === 'permohonan-mitra' && 'Permohonan Kunjungan / Kemitraan Lembaga'}
                </strong>
              </div>
            </div>
            <div className="text-[11px]">
              <p>Kepada Yth.</p>
              <p className="font-bold">{suratKepada}</p>
              <p>di Tempat</p>
            </div>
            <p className="text-[11px] leading-relaxed text-justify">
              <i>Assalamu’alaikum Warahmatullahi Wabarakatuh.</i><br />
              Dengan hormat, {suratIsi}
            </p>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-300 text-[11px] space-y-1">
              <div><span className="inline-block w-24 font-semibold">Hari / Waktu</span>: <strong>{suratWaktu}</strong></div>
              <div><span className="inline-block w-24 font-semibold">Tempat</span>: <strong>{suratTempat}</strong></div>
            </div>
            <p className="text-[11px] leading-relaxed text-justify">
              Demikian surat ini kami sampaikan. Atas perhatian dan kehadirannya kami ucapkan terima kasih.<br />
              <i>Wassalamu’alaikum Warahmatullahi Wabarakatuh.</i>
            </p>
            <DocumentSignatureBlock mode={suratSigMode} schoolInfo={schoolInfo} compact className="slip-signatures !mt-6 !pt-4 border-slate-300" />
          </div>
        </div>
      )}

      {/* 6. JURNAL HARIAN HUMAS */}
      {subType === 'humas-jurnal' && (
        <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h3 className="font-bold text-base text-primary dark:text-sky-400">Jurnal Kerja Harian Bidang Humas</h3>
              <p className="text-xs text-slate-500">Rekam jejak kegiatan komunikasi, kemitraan, pelayanan tamu, dan publikasi sekolah</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={handleAutoGenerateJurnal} className="px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">auto_awesome</span>
                <span>Auto-Generate Log Humas</span>
              </button>
              <button type="button" onClick={() => setIsPrintPreview(true)} className="px-3.5 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-sm">print</span>
                <span>Cetak Laporan A4</span>
              </button>
              <button type="button" onClick={() => setIsJurnalModalOpen(true)} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
                <span className="material-symbols-outlined text-base">add</span>
                <span>+ Input Kegiatan Humas</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {jurnalHumasList.map((j) => (
              <div key={j.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-start justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono font-bold text-primary dark:text-sky-400">{j.tanggal} ({j.startTime} - {j.endTime})</span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-bold">{j.kategori}</span>
                  </div>
                  <h4 className="font-bold text-sm text-slate-900 dark:text-white">{j.judulKegiatan}</h4>
                  <p className="text-slate-600 dark:text-slate-300">{j.uraian}</p>
                  <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">Output: {j.hasilOutput}</p>
                </div>
                <button type="button" onClick={() => onUpdateJurnalHumas?.(jurnalHumasList.filter((i) => i.id !== j.id))} className="text-rose-600 hover:underline font-semibold shrink-0 cursor-pointer">
                  Hapus
                </button>
              </div>
            ))}
            {jurnalHumasList.length === 0 && (
              <div className="py-8 text-center text-xs text-slate-500">Belum ada jurnal harian Humas. Klik <strong>Auto-Generate Log Humas</strong> atau <strong>+ Input Kegiatan Humas</strong>.</div>
            )}
          </div>

          {isJurnalModalOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
              <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                  <h3 className="font-bold text-sm">Input Kegiatan Harian Humas</h3>
                  <button type="button" onClick={() => setIsJurnalModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
                </div>
                <form onSubmit={handleSaveJurnal} className="p-4 space-y-3 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="font-bold block mb-1">Tanggal</label>
                      <input type="date" required value={jurnalForm.tanggal} onChange={(e) => setJurnalForm({ ...jurnalForm, tanggal: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Mulai</label>
                      <input type="time" required value={jurnalForm.startTime} onChange={(e) => setJurnalForm({ ...jurnalForm, startTime: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                    <div>
                      <label className="font-bold block mb-1">Selesai</label>
                      <input type="time" required value={jurnalForm.endTime} onChange={(e) => setJurnalForm({ ...jurnalForm, endTime: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                    </div>
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Kategori Tugas Humas</label>
                    <select value={jurnalForm.kategori} onChange={(e) => setJurnalForm({ ...jurnalForm, kategori: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                      {KATEGORI_KEGIATAN_HUMAS.map((k) => <option key={k} value={k}>{k}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Judul Kegiatan</label>
                    <input type="text" required value={jurnalForm.judulKegiatan} onChange={(e) => setJurnalForm({ ...jurnalForm, judulKegiatan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Uraian Pelaksanaan</label>
                    <textarea rows={2} required value={jurnalForm.uraian} onChange={(e) => setJurnalForm({ ...jurnalForm, uraian: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div>
                    <label className="font-bold block mb-1">Hasil / Output</label>
                    <input type="text" required value={jurnalForm.hasilOutput} onChange={(e) => setJurnalForm({ ...jurnalForm, hasilOutput: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                  </div>
                  <div className="pt-2 flex justify-end gap-2">
                    <button type="button" onClick={() => setIsJurnalModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                    <button type="submit" className="px-5 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Simpan Jurnal</button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
