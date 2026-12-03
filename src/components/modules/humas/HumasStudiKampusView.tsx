import React, { useMemo, useState } from 'react';
import { SchoolInfo } from '../../../types';
import { HumasStudiKampusEntry } from '../../../types/humas';
import { KopSuratSlip } from '../finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';
import { exportHumasCsv, formatIdDate } from './humasHelpers';

interface HumasStudiKampusViewProps {
  schoolInfo?: SchoolInfo;
  list: HumasStudiKampusEntry[];
  onUpdate: (items: HumasStudiKampusEntry[]) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
}

const STATUS_OPTIONS: HumasStudiKampusEntry['status'][] = [
  'Perencanaan',
  'Izin Terbit',
  'Berangkat / Terlaksana',
  'Selesai & Laporan'
];

export const HumasStudiKampusView: React.FC<HumasStudiKampusViewProps> = ({
  schoolInfo,
  list,
  onUpdate,
  onShowToast,
  onAddActivity
}) => {
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isPrintPreview, setIsPrintPreview] = useState(false);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('humas_kepsek');

  const today = new Date().toISOString().slice(0, 10);
  const defaultForm: Omit<HumasStudiKampusEntry, 'id'> = {
    namaProgram: '',
    kampusTujuan: '',
    kotaTujuan: 'Bandung / Yogyakarta',
    tanggalPelaksanaan: today,
    kelasSasaran: 'Kelas XII (Seluruh Rombel)',
    jumlahSiswa: 0,
    jumlahPendamping: 6,
    koordinator: schoolInfo?.humasName || 'Wakasek Bidang Humas',
    estimasiBiayaPerSiswa: 0,
    status: 'Perencanaan',
    catatan: ''
  };
  const [form, setForm] = useState<Omit<HumasStudiKampusEntry, 'id'>>(defaultForm);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((it) => {
      if (!q) return true;
      return (
        it.namaProgram.toLowerCase().includes(q) ||
        it.kampusTujuan.toLowerCase().includes(q) ||
        it.kotaTujuan.toLowerCase().includes(q) ||
        it.kelasSasaran.toLowerCase().includes(q)
      );
    });
  }, [list, search]);

  const totalSiswa = useMemo(() => list.reduce((acc, i) => acc + (Number(i.jumlahSiswa) || 0), 0), [list]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setForm(defaultForm);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: HumasStudiKampusEntry) => {
    setEditingId(item.id);
    setForm({
      namaProgram: item.namaProgram,
      kampusTujuan: item.kampusTujuan,
      kotaTujuan: item.kotaTujuan,
      tanggalPelaksanaan: item.tanggalPelaksanaan,
      kelasSasaran: item.kelasSasaran,
      jumlahSiswa: item.jumlahSiswa,
      jumlahPendamping: item.jumlahPendamping,
      koordinator: item.koordinator,
      estimasiBiayaPerSiswa: item.estimasiBiayaPerSiswa,
      status: item.status,
      catatan: item.catatan || ''
    });
    setIsModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      onUpdate(list.map((it) => (it.id === editingId ? { ...form, id: editingId } : it)));
      onShowToast(`Program Studi Kampus "${form.namaProgram}" diperbarui.`);
    } else {
      const created: HumasStudiKampusEntry = { ...form, id: `kampus-${Date.now()}` };
      onUpdate([created, ...list]);
      onAddActivity?.('Studi Kampus Humas', `${created.namaProgram} -> ${created.kampusTujuan}`);
      onShowToast(`Program Studi Kampus "${created.namaProgram}" ditambahkan.`);
    }
    setIsModalOpen(false);
  };

  if (isPrintPreview) {
    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setIsPrintPreview(false)}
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
            className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <span className="material-symbols-outlined text-base">print</span>
            <span>Cetak Rekap A4</span>
          </button>
        </div>

        <div className="bg-white text-slate-900 p-8 print:p-0 rounded-2xl shadow-lg print:shadow-none max-w-4xl mx-auto border border-slate-200 print:border-none text-xs">
          <KopSuratSlip schoolInfo={schoolInfo} />
          <div className="text-center space-y-0.5 mb-3">
            <h3 className="text-sm font-black uppercase underline">PROGRAM STUDI KAMPUS &amp; ORIENTASI PERGURUAN TINGGI</h3>
            <p className="text-[11px] font-semibold text-slate-600">
              {schoolInfo?.schoolName || 'SMA NU Kaplongan'} • Tahun Pelajaran {schoolInfo?.academicYear || '2026/2027'}
            </p>
          </div>
          <table className="w-full border-collapse border border-slate-800 text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-slate-700 py-1.5 px-1.5 w-8">No</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Nama Program &amp; Tanggal</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Kampus &amp; Kota Tujuan</th>
                <th className="border border-slate-700 py-1.5 px-2 text-center">Sasaran &amp; Peserta</th>
                <th className="border border-slate-700 py-1.5 px-2 text-right">Estimasi / Siswa</th>
                <th className="border border-slate-700 py-1.5 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-700 py-1.5 px-2">
                    <div className="font-bold">{item.namaProgram}</div>
                    <div className="text-slate-600">{formatIdDate(item.tanggalPelaksanaan)} • Koord: {item.koordinator}</div>
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2">
                    <div className="font-semibold">{item.kampusTujuan}</div>
                    <div className="text-slate-600">{item.kotaTujuan}</div>
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2 text-center">
                    <div>{item.kelasSasaran}</div>
                    <div className="text-slate-600">{item.jumlahSiswa} Siswa / {item.jumlahPendamping} Guru</div>
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2 text-right font-mono">
                    Rp {(Number(item.estimasiBiayaPerSiswa) || 0).toLocaleString('id-ID')}
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2 text-center font-bold">{item.status}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="border border-slate-700 py-6 text-center text-slate-500">
                    Belum ada agenda program studi kampus.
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
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-slate-500">Program Studi Kampus</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{list.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-primary dark:text-sky-400">Total Siswa Peserta</span>
          <div className="text-2xl font-black text-primary dark:text-sky-400 mt-1">{totalSiswa}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-emerald-600">Izin Terbit / Jalan</span>
          <div className="text-2xl font-black text-emerald-600 mt-1">
            {list.filter((i) => i.status === 'Izin Terbit' || i.status === 'Berangkat / Terlaksana').length}
          </div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-indigo-600">Selesai &amp; Laporan</span>
          <div className="text-2xl font-black text-indigo-600 mt-1">
            {list.filter((i) => i.status === 'Selesai & Laporan').length}
          </div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama program, universitas tujuan, atau kota..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                exportHumasCsv(
                  ['No', 'Program', 'Kampus Tujuan', 'Kota', 'Tanggal', 'Kelas Sasaran', 'Siswa', 'Pendamping', 'Biaya/Siswa', 'Status'],
                  filtered.map((i, idx) => [idx + 1, i.namaProgram, i.kampusTujuan, i.kotaTujuan, i.tanggalPelaksanaan, i.kelasSasaran, i.jumlahSiswa, i.jumlahPendamping, i.estimasiBiayaPerSiswa, i.status]),
                  `Studi_Kampus_Humas_${today}.csv`
                );
                onShowToast('Data Studi Kampus diunduh (.csv).');
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>Ekspor CSV</span>
            </button>
            <button
              type="button"
              onClick={() => setIsPrintPreview(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Cetak Program</span>
            </button>
            <button
              type="button"
              onClick={handleOpenAdd}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              <span>Tambah Studi Kampus</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          {filtered.map((item) => (
            <div key={item.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-2 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase text-indigo-600 dark:text-indigo-400">{item.kotaTujuan} • {item.tanggalPelaksanaan}</span>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.namaProgram}</h4>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    item.status === 'Selesai & Laporan'
                      ? 'bg-emerald-100 text-emerald-800'
                      : item.status === 'Izin Terbit' || item.status === 'Berangkat / Terlaksana'
                        ? 'bg-blue-100 text-blue-800'
                        : 'bg-amber-100 text-amber-800'
                  }`}>
                    {item.status}
                  </span>
                </div>
                <div className="font-semibold text-primary dark:text-sky-400">{item.kampusTujuan}</div>
                <div className="flex flex-wrap gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                  <span>Sasaran: <b>{item.kelasSasaran}</b> ({item.jumlahSiswa} siswa, {item.jumlahPendamping} pendamping)</span>
                  <span>Estimasi: <b>Rp {(Number(item.estimasiBiayaPerSiswa) || 0).toLocaleString('id-ID')}</b>/siswa</span>
                </div>
                {item.catatan && <p className="text-[11px] text-slate-500 italic">{item.catatan}</p>}
              </div>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-[11px]">
                <span className="text-slate-500">Koordinator: <b>{item.koordinator}</b></span>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => handleOpenEdit(item)} className="text-primary dark:text-sky-400 font-semibold hover:underline cursor-pointer">Edit</button>
                  <button type="button" onClick={() => { onUpdate(list.filter((i) => i.id !== item.id)); onShowToast('Agenda studi kampus dihapus.'); }} className="text-rose-600 font-semibold hover:underline cursor-pointer">Hapus</button>
                </div>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="md:col-span-2 py-8 text-center text-slate-500">
              Belum ada program Studi Kampus terdaftar. Klik <b>+ Tambah Studi Kampus</b> untuk menyusun rencana kunjungan kampus.
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden my-8">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">{editingId ? 'Edit Program Studi Kampus' : 'Tambah Program Studi Kampus'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-3 text-xs">
              <div>
                <label className="font-bold block mb-1">Nama Program *</label>
                <input type="text" required placeholder="Contoh: Kunjungan Kampus & EduFair Kelas XII 2026" value={form.namaProgram} onChange={(e) => setForm({ ...form, namaProgram: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Perguruan Tinggi Tujuan *</label>
                  <input type="text" required placeholder="ITB / UNPAD / UGM / UGJ" value={form.kampusTujuan} onChange={(e) => setForm({ ...form, kampusTujuan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Kota Tujuan</label>
                  <input type="text" required value={form.kotaTujuan} onChange={(e) => setForm({ ...form, kotaTujuan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Tanggal Pelaksanaan</label>
                  <input type="date" required value={form.tanggalPelaksanaan} onChange={(e) => setForm({ ...form, tanggalPelaksanaan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Kelas / Sasaran</label>
                  <input type="text" required value={form.kelasSasaran} onChange={(e) => setForm({ ...form, kelasSasaran: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold block mb-1">Jml Siswa</label>
                  <input type="number" min={0} value={form.jumlahSiswa} onChange={(e) => setForm({ ...form, jumlahSiswa: Number(e.target.value) })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Pendamping</label>
                  <input type="number" min={0} value={form.jumlahPendamping} onChange={(e) => setForm({ ...form, jumlahPendamping: Number(e.target.value) })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Biaya/Siswa (Rp)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.estimasiBiayaPerSiswa ? form.estimasiBiayaPerSiswa.toLocaleString('id-ID') : ''}
                    placeholder="0"
                    onChange={(e) => {
                      const d = e.target.value.replace(/[^0-9]/g, '');
                      setForm({ ...form, estimasiBiayaPerSiswa: d ? parseInt(d, 10) : 0 });
                    }}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Koordinator Lapangan</label>
                  <input type="text" required value={form.koordinator} onChange={(e) => setForm({ ...form, koordinator: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Status Program</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-semibold">
                    {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Catatan Tambahan</label>
                <input type="text" value={form.catatan || ''} onChange={(e) => setForm({ ...form, catatan: e.target.value })} placeholder="Misal: Termasuk surat permohonan audiensi PMB" className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="pt-3 flex justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button type="button" onClick={() => setIsModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer">Batal</button>
                <button type="submit" className="px-5 py-2 rounded-xl bg-primary text-white font-bold cursor-pointer">Simpan Program</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
