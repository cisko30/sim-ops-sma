import React, { useState } from 'react';
import { SchoolInfo } from '../../../types';
import {
  HumasPerizinanEntry,
  HumasStudiKampusEntry,
  HumasKemitraanEntry,
  HumasAgendaEntry,
  HumasPublikasiEntry,
  HumasTamuEntry,
  HumasJurnalEntry
} from '../../../types/humas';
import { KopSuratSlip } from '../finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';
import { exportHumasCsv, formatIdDate } from './humasHelpers';

interface HumasLaporanViewProps {
  schoolInfo?: SchoolInfo;
  perizinanList: HumasPerizinanEntry[];
  studiKampusList: HumasStudiKampusEntry[];
  kemitraanList: HumasKemitraanEntry[];
  agendaList: HumasAgendaEntry[];
  publikasiList: HumasPublikasiEntry[];
  tamuList: HumasTamuEntry[];
  jurnalHumasList: HumasJurnalEntry[];
  onNavigateTab?: (path: string) => void;
  onShowToast: (msg: string) => void;
}

export const HumasLaporanView: React.FC<HumasLaporanViewProps> = ({
  schoolInfo,
  perizinanList,
  studiKampusList,
  kemitraanList,
  agendaList,
  publikasiList,
  tamuList,
  jurnalHumasList,
  onNavigateTab,
  onShowToast
}) => {
  const [isPrintPreview, setIsPrintPreview] = useState(false);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('humas_kepsek');

  const summaryRows = [
    {
      label: 'Perizinan Kegiatan',
      path: 'humas-perizinan',
      icon: 'assignment_turned_in',
      total: perizinanList.length,
      detail: `${perizinanList.filter((i) => i.statusIzin === 'Disetujui Kepsek' || i.statusIzin === 'Selesai Terlaksana').length} disetujui/terlaksana`
    },
    {
      label: 'Studi Kampus',
      path: 'humas-studi-kampus',
      icon: 'school',
      total: studiKampusList.length,
      detail: `${studiKampusList.reduce((a, b) => a + (Number(b.jumlahSiswa) || 0), 0)} total siswa peserta`
    },
    {
      label: 'Kerja Sama & Mitra',
      path: 'humas-kemitraan',
      icon: 'handshake',
      total: kemitraanList.length,
      detail: `${kemitraanList.filter((i) => i.status === 'Aktif').length} MoU/kemitraan aktif`
    },
    {
      label: 'Agenda & Tugas Humas',
      path: 'humas-agenda',
      icon: 'event_available',
      total: agendaList.length,
      detail: `${agendaList.filter((i) => i.status === 'Selesai').length} tugas selesai`
    },
    {
      label: 'Publikasi & Berita',
      path: 'humas-publikasi',
      icon: 'campaign',
      total: publikasiList.length,
      detail: `${publikasiList.filter((i) => i.status === 'Sudah Tayang').length} rilis sudah tayang`
    },
    {
      label: 'Buku Tamu Kedinasan',
      path: 'humas-buku-tamu',
      icon: 'menu_book',
      total: tamuList.length,
      detail: `${tamuList.filter((i) => i.status === 'Perlu Tindak Lanjut').length} perlu tindak lanjut`
    },
    {
      label: 'Jurnal Harian Humas',
      path: 'humas-jurnal',
      icon: 'edit_calendar',
      total: jurnalHumasList.length,
      detail: `${Math.round(jurnalHumasList.reduce((a, b) => a + (b.durationMinutes || 0), 0) / 60)} jam kerja tercatat`
    }
  ];

  const handleExportSummary = () => {
    exportHumasCsv(
      ['No', 'Bidang / Sub-Menu Humas', 'Jumlah Data', 'Keterangan Ringkas'],
      summaryRows.map((r, idx) => [idx + 1, r.label, r.total, r.detail]),
      `Laporan_Terpadu_Humas_${new Date().toISOString().slice(0, 10)}.csv`
    );
    onShowToast('Rekap Laporan Humas berhasil diunduh (.csv).');
  };

  if (isPrintPreview) {
    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => setIsPrintPreview(false)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
              <span className="material-symbols-outlined text-base">arrow_back</span>
              <span>Kembali ke Ringkasan</span>
            </button>
            <SignatureFormatSelector
              value={sigMode}
              onChange={setSigMode}
              allowedModes={['humas_kepsek', 'kepsek_only', 'ops_kepsek']}
              compact
            />
          </div>
          <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <span className="material-symbols-outlined text-base">print</span>
            <span>Cetak Laporan A4 / PDF</span>
          </button>
        </div>

        <div className="bg-white text-slate-900 p-8 print:p-0 rounded-2xl shadow-lg print:shadow-none max-w-4xl mx-auto border border-slate-200 print:border-none text-xs space-y-4">
          <KopSuratSlip schoolInfo={schoolInfo} />
          <div className="text-center space-y-0.5">
            <h3 className="text-sm font-black uppercase underline tracking-wide">
              LAPORAN TERPADU KEGIATAN &amp; KEMITRAAN BIDANG KEHUMASAN
            </h3>
            <p className="text-[11px] font-bold text-slate-700">
              {schoolInfo?.schoolName || 'SMA NU Kaplongan'} • Tahun Pelajaran {schoolInfo?.academicYear || '2026/2027'}
            </p>
          </div>

          <table className="w-full border-collapse border border-slate-800 text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-slate-700 py-1.5 px-1.5 w-8">No</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Sub-Bidang Kehumasan</th>
                <th className="border border-slate-700 py-1.5 px-2 text-center w-24">Total Entri</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Status &amp; Capaian Kinerja</th>
              </tr>
            </thead>
            <tbody>
              {summaryRows.map((row, idx) => (
                <tr key={row.label}>
                  <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-700 py-1.5 px-2 font-bold">{row.label}</td>
                  <td className="border border-slate-700 py-1.5 px-2 text-center font-mono font-bold">{row.total}</td>
                  <td className="border border-slate-700 py-1.5 px-2">{row.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>

          {jurnalHumasList.length > 0 && (
            <div className="space-y-1.5">
              <div className="font-bold text-[11px] uppercase text-slate-800">Lampiran Log Harian Humas Terkini</div>
              <table className="w-full border-collapse border border-slate-800 text-[9.5px]">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="border border-slate-700 py-1 px-1.5 w-8 text-center">No</th>
                    <th className="border border-slate-700 py-1 px-2 text-left">Tanggal / Jam</th>
                    <th className="border border-slate-700 py-1 px-2 text-left">Kegiatan</th>
                    <th className="border border-slate-700 py-1 px-2 text-left">Hasil / Output</th>
                  </tr>
                </thead>
                <tbody>
                  {jurnalHumasList.slice(0, 10).map((j, idx) => (
                    <tr key={j.id}>
                      <td className="border border-slate-700 py-1 px-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-700 py-1 px-2 font-mono">{j.tanggal} ({j.startTime})</td>
                      <td className="border border-slate-700 py-1 px-2 font-semibold">{j.judulKegiatan}</td>
                      <td className="border border-slate-700 py-1 px-2">{j.hasilOutput}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <DocumentSignatureBlock mode={sigMode} schoolInfo={schoolInfo} dateText={formatIdDate()} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span className="material-symbols-outlined text-primary dark:text-sky-400">bar_chart</span>
            <span>Pusat Laporan &amp; Dokumentasi Terpadu Humas</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Rekapitulasi menyeluruh Perizinan, Studi Kampus, Mitra, Agenda, Publikasi, Buku Tamu, dan Jurnal Humas.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onNavigateTab && (
            <>
              <button type="button" onClick={() => onNavigateTab('humas-surat')} className="px-3 py-2 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 text-xs font-bold flex items-center gap-1 cursor-pointer">
                <span className="material-symbols-outlined text-sm">mail</span>
                <span>Surat Edaran</span>
              </button>
              <button type="button" onClick={() => onNavigateTab('humas-spmb')} className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1 cursor-pointer">
                <span className="material-symbols-outlined text-sm">share</span>
                <span>Broadcast WA</span>
              </button>
              <button type="button" onClick={() => onNavigateTab('humas-jurnal')} className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1 cursor-pointer">
                <span className="material-symbols-outlined text-sm">edit_calendar</span>
                <span>Jurnal Harian</span>
              </button>
            </>
          )}
          <button type="button" onClick={handleExportSummary} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer">
            <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
            <span>Ekspor CSV</span>
          </button>
          <button type="button" onClick={() => setIsPrintPreview(true)} className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer">
            <span className="material-symbols-outlined text-sm">print</span>
            <span>Cetak Laporan Humas A4</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {summaryRows.map((row) => (
          <button
            key={row.path}
            type="button"
            onClick={() => onNavigateTab?.(row.path)}
            className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 hover:border-primary/40 text-left transition-all flex items-start justify-between gap-3 cursor-pointer"
          >
            <div>
              <div className="text-xs font-bold text-slate-600 dark:text-slate-300">{row.label}</div>
              <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{row.total}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">{row.detail}</div>
            </div>
            <span className="material-symbols-outlined text-2xl text-primary/80 dark:text-sky-400">{row.icon}</span>
          </button>
        ))}
      </div>
    </div>
  );
};
