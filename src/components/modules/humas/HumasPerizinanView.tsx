import React, { useMemo, useState } from 'react';
import { SchoolInfo } from '../../../types';
import { HumasPerizinanEntry } from '../../../types/humas';
import { KopSuratSlip } from '../finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';
import { exportHumasCsv, formatIdDate } from './humasHelpers';

interface HumasPerizinanViewProps {
  schoolInfo?: SchoolInfo;
  list: HumasPerizinanEntry[];
  onUpdate: (items: HumasPerizinanEntry[]) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
}

const STATUS_OPTIONS: HumasPerizinanEntry['statusIzin'][] = [
  'Menunggu Persetujuan',
  'Disetujui Kepsek',
  'Perlu Revisi',
  'Selesai Terlaksana'
];

export const HumasPerizinanView: React.FC<HumasPerizinanViewProps> = ({
  schoolInfo,
  list,
  onUpdate,
  onShowToast,
  onAddActivity
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [printMode, setPrintMode] = useState<'rekap' | 'surat' | null>(null);
  const [activeLetterItem, setActiveLetterItem] = useState<HumasPerizinanEntry | null>(null);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('humas_kepsek');

  const today = new Date().toISOString().slice(0, 10);
  const defaultForm: Omit<HumasPerizinanEntry, 'id'> = {
    nomorSurat: `421.3/${String(list.length + 101)}/IZIN-SMANU/${new Date().getFullYear()}`,
    tanggalPengajuan: today,
    tanggalKegiatan: today,
    namaKegiatan: '',
    penyelenggara: 'OSIS / Panitia Kegiatan Sekolah',
    lokasi: 'Lingkungan SMA NU Kaplongan',
    penanggungJawab: schoolInfo?.humasName || 'Wakasek Bidang Humas',
    pesertaSasaran: 'Siswa & Pembina Kegiatan',
    statusIzin: 'Menunggu Persetujuan',
    catatanDisposisi: ''
  };
  const [form, setForm] = useState<Omit<HumasPerizinanEntry, 'id'>>(defaultForm);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((item) => {
      const matchSearch =
        !q ||
        item.namaKegiatan.toLowerCase().includes(q) ||
        item.nomorSurat.toLowerCase().includes(q) ||
        item.penyelenggara.toLowerCase().includes(q) ||
        item.lokasi.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'Semua' || item.statusIzin === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [list, search, statusFilter]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setForm(defaultForm);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (entry: HumasPerizinanEntry) => {
    setEditingId(entry.id);
    setForm({
      nomorSurat: entry.nomorSurat,
      tanggalPengajuan: entry.tanggalPengajuan,
      tanggalKegiatan: entry.tanggalKegiatan,
      namaKegiatan: entry.namaKegiatan,
      penyelenggara: entry.penyelenggara,
      lokasi: entry.lokasi,
      penanggungJawab: entry.penanggungJawab,
      pesertaSasaran: entry.pesertaSasaran,
      statusIzin: entry.statusIzin,
      catatanDisposisi: entry.catatanDisposisi || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      onUpdate(list.map((it) => (it.id === editingId ? { ...form, id: editingId } : it)));
      onShowToast(`Perizinan "${form.namaKegiatan}" diperbarui.`);
    } else {
      const newItem: HumasPerizinanEntry = { ...form, id: `izin-${Date.now()}` };
      onUpdate([newItem, ...list]);
      onAddActivity?.('Perizinan Kegiatan Humas', `${newItem.namaKegiatan} (${newItem.statusIzin})`);
      onShowToast(`Pengajuan izin "${newItem.namaKegiatan}" dicatat.`);
    }
    setIsModalOpen(false);
  };

  const handleCycleStatus = (entry: HumasPerizinanEntry) => {
    const nextIdx = (STATUS_OPTIONS.indexOf(entry.statusIzin) + 1) % STATUS_OPTIONS.length;
    const nextStatus = STATUS_OPTIONS[nextIdx];
    onUpdate(list.map((it) => (it.id === entry.id ? { ...it, statusIzin: nextStatus } : it)));
    onShowToast(`Status izin "${entry.namaKegiatan}": ${nextStatus}`);
  };

  if (printMode !== null) {
    const letterItem = activeLetterItem || filtered[0] || list[0];
    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setPrintMode(null)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">arrow_back</span>
              <span>Kembali</span>
            </button>
            <SignatureFormatSelector
              value={sigMode}
              onChange={setSigMode}
              allowedModes={['humas_kepsek', 'kepsek_only', 'ops_kepsek']}
              compact
            />
          </div>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">print</span>
            <span>Cetak A4 / PDF</span>
          </button>
        </div>

        <div className="bg-white text-slate-900 p-8 print:p-0 rounded-2xl shadow-lg print:shadow-none max-w-4xl mx-auto border border-slate-200 print:border-none">
          <KopSuratSlip schoolInfo={schoolInfo} />

          {printMode === 'surat' && letterItem ? (
            <div className="text-xs leading-relaxed space-y-4">
              <div className="text-center space-y-0.5 mb-3">
                <h3 className="text-sm font-black uppercase underline tracking-wide">
                  SURAT PERIZINAN &amp; REKOMENDASI KEGIATAN SEKOLAH
                </h3>
                <p className="text-[11px] font-mono font-bold text-slate-700">Nomor: {letterItem.nomorSurat}</p>
              </div>
              <p className="text-justify">
                Yang bertanda tangan di bawah ini, Pimpinan <b>{schoolInfo?.schoolName || 'SMA NU Kaplongan'}</b>{' '}
                memberikan persetujuan dan izin pelaksanaan kegiatan operasional/ekstrakurikuler dengan rincian sebagai berikut:
              </p>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-300 space-y-1.5">
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Nama Kegiatan</span>
                  <span className="col-span-2 font-bold text-slate-900">: {letterItem.namaKegiatan}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Penyelenggara</span>
                  <span className="col-span-2 font-semibold">: {letterItem.penyelenggara}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Tanggal Pelaksanaan</span>
                  <span className="col-span-2 font-semibold">: {formatIdDate(letterItem.tanggalKegiatan)}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Tempat / Lokasi</span>
                  <span className="col-span-2 font-semibold">: {letterItem.lokasi}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Peserta / Sasaran</span>
                  <span className="col-span-2">: {letterItem.pesertaSasaran}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Penanggung Jawab</span>
                  <span className="col-span-2 font-semibold">: {letterItem.penanggungJawab}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <span className="font-semibold text-slate-600">Status Disposisi</span>
                  <span className="col-span-2 font-bold uppercase text-emerald-800">: {letterItem.statusIzin}</span>
                </div>
                {letterItem.catatanDisposisi && (
                  <div className="grid grid-cols-3 gap-2">
                    <span className="font-semibold text-slate-600">Catatan Pimpinan</span>
                    <span className="col-span-2 italic">: {letterItem.catatanDisposisi}</span>
                  </div>
                )}
              </div>
              <p className="text-justify">
                Demikian surat izin kegiatan ini diterbitkan untuk dilaksanakan dengan penuh tanggung jawab sesuai tata tertib sekolah dan melaporkan hasil kegiatannya kepada Bidang Kehumasan dan Kepala Sekolah.
              </p>
              <DocumentSignatureBlock
                mode={sigMode}
                schoolInfo={schoolInfo}
                dateText={formatIdDate()}
              />
            </div>
          ) : (
            <div className="space-y-3 text-xs">
              <div className="text-center space-y-0.5 mb-2">
                <h3 className="text-sm font-black uppercase underline">REKAPITULASI PERIZINAN KEGIATAN SEKOLAH</h3>
                <p className="text-[11px] font-semibold text-slate-600">
                  Bidang Kehumasan • {schoolInfo?.schoolName || 'SMA NU Kaplongan'}
                </p>
              </div>
              <table className="w-full border-collapse border border-slate-800 text-[10px]">
                <thead>
                  <tr className="bg-slate-100 font-bold text-center">
                    <th className="border border-slate-700 py-1.5 px-1.5 w-8">No</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left">Nomor &amp; Tgl Kegiatan</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left">Nama Kegiatan &amp; Sasaran</th>
                    <th className="border border-slate-700 py-1.5 px-2 text-left">Lokasi &amp; PJ</th>
                    <th className="border border-slate-700 py-1.5 px-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((item, idx) => (
                    <tr key={item.id}>
                      <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                      <td className="border border-slate-700 py-1.5 px-2">
                        <div className="font-mono font-bold">{item.nomorSurat}</div>
                        <div className="text-slate-600">{formatIdDate(item.tanggalKegiatan)}</div>
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2">
                        <div className="font-bold">{item.namaKegiatan}</div>
                        <div className="text-slate-600">{item.penyelenggara} • {item.pesertaSasaran}</div>
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2">
                        <div>{item.lokasi}</div>
                        <div className="text-slate-600">PJ: {item.penanggungJawab}</div>
                      </td>
                      <td className="border border-slate-700 py-1.5 px-2 text-center font-bold">{item.statusIzin}</td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="border border-slate-700 py-6 text-center text-slate-500">
                        Belum ada data perizinan kegiatan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              <DocumentSignatureBlock
                mode={sigMode}
                schoolInfo={schoolInfo}
                dateText={formatIdDate()}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Pengajuan Izin</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{list.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-amber-600">Menunggu Persetujuan</span>
          <div className="text-2xl font-black text-amber-600 mt-1">
            {list.filter((i) => i.statusIzin === 'Menunggu Persetujuan').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-emerald-600">Disetujui Kepsek</span>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {list.filter((i) => i.statusIzin === 'Disetujui Kepsek').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-blue-600">Selesai Terlaksana</span>
          <div className="text-2xl font-black text-blue-600 mt-1">
            {list.filter((i) => i.statusIzin === 'Selesai Terlaksana').length}
          </div>
        </div>
      </div>

      {/* Main Card */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kegiatan, nomor surat, penyelenggara, atau lokasi..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
            >
              <option value="Semua">Semua Status</option>
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                exportHumasCsv(
                  ['No', 'Nomor Surat', 'Tgl Pengajuan', 'Tgl Kegiatan', 'Nama Kegiatan', 'Penyelenggara', 'Lokasi', 'Peserta', 'Penanggung Jawab', 'Status'],
                  filtered.map((i, idx) => [idx + 1, i.nomorSurat, i.tanggalPengajuan, i.tanggalKegiatan, i.namaKegiatan, i.penyelenggara, i.lokasi, i.pesertaSasaran, i.penanggungJawab, i.statusIzin]),
                  `Perizinan_Kegiatan_Humas_${today}.csv`
                );
                onShowToast('Rekap perizinan berhasil diunduh (.csv).');
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setPrintMode('rekap')}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Cetak Rekap</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              <span>Ajukan Izin Kegiatan</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-100 dark:bg-slate-800/80 font-bold text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700">
                <th className="py-2.5 px-3">No. Surat &amp; Jadwal</th>
                <th className="py-2.5 px-3">Kegiatan &amp; Penyelenggara</th>
                <th className="py-2.5 px-3">Lokasi &amp; Sasaran</th>
                <th className="py-2.5 px-3 text-center">Status Izin</th>
                <th className="py-2.5 px-3 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
              {filtered.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="py-2.5 px-3">
                    <div className="font-mono font-bold text-primary dark:text-sky-400">{item.nomorSurat}</div>
                    <div className="text-[11px] text-slate-500">Pelaksanaan: {item.tanggalKegiatan}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div className="font-bold text-slate-900 dark:text-white">{item.namaKegiatan}</div>
                    <div className="text-[11px] text-slate-500">{item.penyelenggara} • PJ: {item.penanggungJawab}</div>
                  </td>
                  <td className="py-2.5 px-3">
                    <div>{item.lokasi}</div>
                    <div className="text-[11px] text-slate-500">{item.pesertaSasaran}</div>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => handleCycleStatus(item)}
                      title="Klik untuk ubah status persetujuan"
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                        item.statusIzin === 'Disetujui Kepsek'
                          ? 'bg-emerald-100 text-emerald-800'
                          : item.statusIzin === 'Selesai Terlaksana'
                            ? 'bg-blue-100 text-blue-800'
                            : item.statusIzin === 'Perlu Revisi'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.statusIzin}
                    </button>
                  </td>
                  <td className="py-2.5 px-3 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveLetterItem(item);
                          setPrintMode('surat');
                        }}
                        className="px-2 py-1 rounded-lg bg-primary/10 text-primary dark:text-sky-300 font-bold text-[11px] hover:bg-primary hover:text-white cursor-pointer"
                        title="Cetak Surat Izin Resmi"
                      >
                        Surat Izin
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                        title="Edit"
                      >
                        <span className="material-symbols-outlined text-base">edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdate(list.filter((i) => i.id !== item.id));
                          onShowToast('Perizinan dihapus.');
                        }}
                        className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer"
                        title="Hapus"
                      >
                        <span className="material-symbols-outlined text-base">delete</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Belum ada data perizinan kegiatan. Klik <b>+ Ajukan Izin Kegiatan</b> untuk mencatat pengajuan izin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Perizinan */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">{editingId ? 'Edit Perizinan Kegiatan' : 'Ajukan Perizinan Kegiatan'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 cursor-pointer">
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Nomor Surat Izin</label>
                  <input type="text" required value={form.nomorSurat} onChange={(e) => setForm({ ...form, nomorSurat: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-mono" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Tanggal Kegiatan</label>
                  <input type="date" required value={form.tanggalKegiatan} onChange={(e) => setForm({ ...form, tanggalKegiatan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Nama Kegiatan *</label>
                <input type="text" required placeholder="Misal: Pelantikan Pengurus OSIS / Studi Lapangan Biologi" value={form.namaKegiatan} onChange={(e) => setForm({ ...form, namaKegiatan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Penyelenggara / Unit</label>
                  <input type="text" required value={form.penyelenggara} onChange={(e) => setForm({ ...form, penyelenggara: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Penanggung Jawab</label>
                  <input type="text" required value={form.penanggungJawab} onChange={(e) => setForm({ ...form, penanggungJawab: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Lokasi Kegiatan</label>
                  <input type="text" required value={form.lokasi} onChange={(e) => setForm({ ...form, lokasi: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Peserta / Sasaran</label>
                  <input type="text" required value={form.pesertaSasaran} onChange={(e) => setForm({ ...form, pesertaSasaran: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Status Izin</label>
                  <select value={form.statusIzin} onChange={(e) => setForm({ ...form, statusIzin: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                    {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Catatan Disposisi (Opsional)</label>
                  <input type="text" value={form.catatanDisposisi || ''} onChange={(e) => setForm({ ...form, catatanDisposisi: e.target.value })} placeholder="Arahan Kepala Sekolah / Humas" className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Simpan</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
