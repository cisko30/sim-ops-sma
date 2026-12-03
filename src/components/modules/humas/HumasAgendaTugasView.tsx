import React, { useMemo, useState } from 'react';
import { SchoolInfo } from '../../../types';
import { HumasAgendaEntry, HumasJurnalEntry } from '../../../types/humas';
import { KopSuratSlip } from '../finance/SlipHonorGuruView';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';
import { exportHumasCsv, formatIdDate } from './humasHelpers';

interface HumasAgendaTugasViewProps {
  schoolInfo?: SchoolInfo;
  list: HumasAgendaEntry[];
  onUpdate: (items: HumasAgendaEntry[]) => void;
  jurnalHumasList?: HumasJurnalEntry[];
  onUpdateJurnalHumas?: (items: HumasJurnalEntry[]) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
}

const KATEGORI_OPTIONS: HumasAgendaEntry['kategori'][] = [
  'Koordinasi Internal',
  'Kunjungan / Tamu',
  'Publikasi & Media',
  'Perizinan & Studi Kampus',
  'Kemitraan & Komite'
];

const STATUS_OPTIONS: HumasAgendaEntry['status'][] = [
  'Belum Mulai',
  'Sedang Dikerjakan',
  'Selesai'
];

export const HumasAgendaTugasView: React.FC<HumasAgendaTugasViewProps> = ({
  schoolInfo,
  list,
  onUpdate,
  jurnalHumasList = [],
  onUpdateJurnalHumas,
  onShowToast,
  onAddActivity
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('Semua');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isPrintPreview, setIsPrintPreview] = useState(false);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('humas_kepsek');

  const today = new Date().toISOString().slice(0, 10);
  const defaultForm: Omit<HumasAgendaEntry, 'id'> = {
    tanggal: today,
    waktu: '09:00',
    judulAgenda: '',
    kategori: 'Koordinasi Internal',
    penanggungJawab: schoolInfo?.humasName || 'Wakasek Humas',
    prioritas: 'Sedang',
    status: 'Belum Mulai',
    catatan: ''
  };
  const [form, setForm] = useState<Omit<HumasAgendaEntry, 'id'>>(defaultForm);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return list.filter((it) => {
      const mQ =
        !q ||
        it.judulAgenda.toLowerCase().includes(q) ||
        it.kategori.toLowerCase().includes(q) ||
        it.penanggungJawab.toLowerCase().includes(q);
      const mS = statusFilter === 'Semua' || it.status === statusFilter;
      return mQ && mS;
    });
  }, [list, search, statusFilter]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingId) {
      onUpdate(list.map((it) => (it.id === editingId ? { ...form, id: editingId } : it)));
      onShowToast(`Agenda "${form.judulAgenda}" diperbarui.`);
    } else {
      const item: HumasAgendaEntry = { ...form, id: `agenda-${Date.now()}` };
      onUpdate([item, ...list]);
      onAddActivity?.('Agenda & Tugas Humas', `${item.judulAgenda} (${item.tanggal})`);
      onShowToast(`Agenda "${item.judulAgenda}" ditambahkan.`);
    }
    setIsModalOpen(false);
  };

  const handleCycleStatus = (item: HumasAgendaEntry) => {
    const nextStatus = STATUS_OPTIONS[(STATUS_OPTIONS.indexOf(item.status) + 1) % STATUS_OPTIONS.length];
    onUpdate(list.map((it) => (it.id === item.id ? { ...it, status: nextStatus } : it)));
    onShowToast(`Status tugas "${item.judulAgenda}": ${nextStatus}`);
  };

  const handlePushToJurnal = (item: HumasAgendaEntry) => {
    if (!onUpdateJurnalHumas) return;
    const entry: HumasJurnalEntry = {
      id: `jh-${Date.now()}`,
      tanggal: item.tanggal,
      startTime: item.waktu || '08:00',
      endTime: '10:00',
      durationMinutes: 120,
      kategori: item.kategori,
      judulKegiatan: item.judulAgenda,
      uraian: item.catatan || `Pelaksanaan agenda Humas: ${item.judulAgenda} oleh ${item.penanggungJawab}.`,
      hasilOutput: `Agenda "${item.judulAgenda}" tercatat selesai dan terdokumentasi.`,
      status: 'Selesai'
    };
    onUpdateJurnalHumas([entry, ...jurnalHumasList]);
    if (item.status !== 'Selesai') {
      onUpdate(list.map((it) => (it.id === item.id ? { ...it, status: 'Selesai' } : it)));
    }
    onShowToast(`"${item.judulAgenda}" ditandai Selesai & masuk ke Jurnal Humas!`);
  };

  if (isPrintPreview) {
    return (
      <div className="space-y-4">
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button type="button" onClick={() => setIsPrintPreview(false)} className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer">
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
          <button type="button" onClick={() => window.print()} className="px-4 py-2 rounded-xl bg-primary text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer">
            <span className="material-symbols-outlined text-base">print</span>
            <span>Cetak Jadwal A4</span>
          </button>
        </div>

        <div className="bg-white text-slate-900 p-8 print:p-0 rounded-2xl shadow-lg print:shadow-none max-w-4xl mx-auto border border-slate-200 print:border-none text-xs">
          <KopSuratSlip schoolInfo={schoolInfo} />
          <div className="text-center space-y-0.5 mb-3">
            <h3 className="text-sm font-black uppercase underline">DAFTAR AGENDA &amp; TUGAS OPERASIONAL HUMAS</h3>
            <p className="text-[11px] font-semibold text-slate-600">{schoolInfo?.schoolName || 'SMA NU Kaplongan'}</p>
          </div>
          <table className="w-full border-collapse border border-slate-800 text-[10px]">
            <thead>
              <tr className="bg-slate-100 font-bold text-center">
                <th className="border border-slate-700 py-1.5 px-1.5 w-8">No</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Tanggal / Jam</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Agenda &amp; Kategori</th>
                <th className="border border-slate-700 py-1.5 px-2 text-left">Penanggung Jawab</th>
                <th className="border border-slate-700 py-1.5 px-2">Prioritas</th>
                <th className="border border-slate-700 py-1.5 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, idx) => (
                <tr key={item.id}>
                  <td className="border border-slate-700 py-1.5 px-1.5 text-center font-mono">{idx + 1}</td>
                  <td className="border border-slate-700 py-1.5 px-2 font-mono">{item.tanggal} ({item.waktu})</td>
                  <td className="border border-slate-700 py-1.5 px-2">
                    <div className="font-bold">{item.judulAgenda}</div>
                    <div className="text-slate-600">{item.kategori}{item.catatan ? ` • ${item.catatan}` : ''}</div>
                  </td>
                  <td className="border border-slate-700 py-1.5 px-2">{item.penanggungJawab}</td>
                  <td className="border border-slate-700 py-1.5 px-2 text-center font-bold">{item.prioritas}</td>
                  <td className="border border-slate-700 py-1.5 px-2 text-center font-bold">{item.status}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={6} className="border border-slate-700 py-6 text-center text-slate-500">Belum ada agenda dan tugas Humas.</td></tr>
              )}
            </tbody>
          </table>
          <DocumentSignatureBlock mode={sigMode} schoolInfo={schoolInfo} dateText={formatIdDate()} />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-slate-500">Total Agenda &amp; Tugas</span>
          <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{list.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-rose-600">Prioritas Tinggi</span>
          <div className="text-2xl font-black text-rose-600 mt-1">{list.filter((i) => i.prioritas === 'Tinggi').length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-amber-600">Aktif / Berjalan</span>
          <div className="text-2xl font-black text-amber-600 mt-1">{list.filter((i) => i.status !== 'Selesai').length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800">
          <span className="text-[11px] font-bold uppercase text-emerald-600">Selesai</span>
          <div className="text-2xl font-black text-emerald-600 mt-1">{list.filter((i) => i.status === 'Selesai').length}</div>
        </div>
      </div>

      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
              <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari agenda, kategori, atau PIC..." className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs" />
            </div>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold">
              <option value="Semua">Semua Status</option>
              {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => {
                exportHumasCsv(
                  ['No', 'Tanggal', 'Waktu', 'Judul Agenda', 'Kategori', 'PIC', 'Prioritas', 'Status', 'Catatan'],
                  filtered.map((i, idx) => [idx + 1, i.tanggal, i.waktu, i.judulAgenda, i.kategori, i.penanggungJawab, i.prioritas, i.status, i.catatan || '']),
                  `Agenda_Tugas_Humas_${today}.csv`
                );
                onShowToast('Agenda & tugas Humas diunduh (.csv).');
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>Ekspor CSV</span>
            </button>
            <button type="button" onClick={() => setIsPrintPreview(true)} className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer">
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Cetak Agenda</span>
            </button>
            <button
              type="button"
              onClick={() => { setEditingId(null); setForm(defaultForm); setIsModalOpen(true); }}
              className="px-4 py-2 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">add</span>
              <span>Tambah Agenda</span>
            </button>
          </div>
        </div>

        <div className="space-y-2.5 text-xs">
          {filtered.map((item) => (
            <div key={item.id} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-mono font-bold text-primary dark:text-sky-400">{item.tanggal} • {item.waktu}</span>
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-[10px] font-bold">{item.kategori}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    item.prioritas === 'Tinggi' ? 'bg-rose-100 text-rose-800' : item.prioritas === 'Sedang' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                  }`}>
                    Prioritas {item.prioritas}
                  </span>
                </div>
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">{item.judulAgenda}</h4>
                <div className="text-[11px] text-slate-500">PJ: <b>{item.penanggungJawab}</b>{item.catatan ? ` • ${item.catatan}` : ''}</div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => handleCycleStatus(item)}
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                    item.status === 'Selesai' ? 'bg-emerald-100 text-emerald-800' : item.status === 'Sedang Dikerjakan' ? 'bg-blue-100 text-blue-800' : 'bg-slate-200 text-slate-800'
                  }`}
                >
                  {item.status}
                </button>
                {onUpdateJurnalHumas && (
                  <button
                    type="button"
                    onClick={() => handlePushToJurnal(item)}
                    className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] hover:bg-emerald-100 cursor-pointer"
                    title="Tandai Selesai & Catat ke Jurnal Harian Humas"
                  >
                    Masuk Jurnal
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(item.id);
                    setForm({
                      tanggal: item.tanggal,
                      waktu: item.waktu,
                      judulAgenda: item.judulAgenda,
                      kategori: item.kategori,
                      penanggungJawab: item.penanggungJawab,
                      prioritas: item.prioritas,
                      status: item.status,
                      catatan: item.catatan || ''
                    });
                    setIsModalOpen(true);
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <span className="material-symbols-outlined text-base">edit</span>
                </button>
                <button type="button" onClick={() => { onUpdate(list.filter((i) => i.id !== item.id)); onShowToast('Agenda dihapus.'); }} className="p-1.5 rounded-lg hover:bg-rose-100 text-rose-600 cursor-pointer">
                  <span className="material-symbols-outlined text-base">delete</span>
                </button>
              </div>
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="py-8 text-center text-xs text-slate-500">
              Belum ada agenda atau tugas Humas. Klik <b>+ Tambah Agenda</b> untuk menjadwalkan tugas baru.
            </div>
          )}
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-bold text-sm">{editingId ? 'Edit Agenda & Tugas Humas' : 'Tambah Agenda & Tugas Humas'}</h3>
              <button type="button" onClick={() => setIsModalOpen(false)} className="text-slate-400 cursor-pointer"><span className="material-symbols-outlined">close</span></button>
            </div>
            <form onSubmit={handleSave} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Tanggal</label>
                  <input type="date" required value={form.tanggal} onChange={(e) => setForm({ ...form, tanggal: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
                <div>
                  <label className="font-bold block mb-1">Waktu</label>
                  <input type="time" required value={form.waktu} onChange={(e) => setForm({ ...form, waktu: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Judul Agenda / Tugas *</label>
                <input type="text" required placeholder="Misal: Rapat Koordinasi Promosi SPMB & Audiensi DUDI" value={form.judulAgenda} onChange={(e) => setForm({ ...form, judulAgenda: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Kategori</label>
                  <select value={form.kategori} onChange={(e) => setForm({ ...form, kategori: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {KATEGORI_OPTIONS.map((k) => <option key={k} value={k}>{k}</option>)}
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Penanggung Jawab</label>
                  <input type="text" required value={form.penanggungJawab} onChange={(e) => setForm({ ...form, penanggungJawab: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold block mb-1">Prioritas</label>
                  <select value={form.prioritas} onChange={(e) => setForm({ ...form, prioritas: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    <option value="Tinggi">Tinggi</option>
                    <option value="Sedang">Sedang</option>
                    <option value="Rendah">Rendah</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as any })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800">
                    {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-bold block mb-1">Catatan / Keterangan</label>
                <input type="text" value={form.catatan || ''} onChange={(e) => setForm({ ...form, catatan: e.target.value })} className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />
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
