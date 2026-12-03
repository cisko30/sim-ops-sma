import React, { useMemo, useState } from 'react';
import { GTKItem, SiswaItem } from '../../data/modulesData';
import { ResiduItem } from '../../types';
import { computeLiveResiduItems } from '../../utils/dataSyncEngine';

interface ResiduModalProps {
  isOpen: boolean;
  onClose: () => void;
  siswaList?: SiswaItem[];
  gtkList?: GTKItem[];
  onFixIssue?: (kategori: ResiduItem['kategori']) => void;
}

export const ResiduModal: React.FC<ResiduModalProps> = ({
  isOpen,
  onClose,
  siswaList = [],
  gtkList = [],
  onFixIssue
}) => {
  const [filter, setFilter] = useState<'Semua' | 'Peserta Didik' | 'GTK' | 'Sarpras'>('Semua');

  const allResidu = useMemo(() => computeLiveResiduItems(siswaList, gtkList), [siswaList, gtkList]);

  if (!isOpen) return null;

  const filteredItems = filter === 'Semua'
    ? allResidu
    : allResidu.filter(item => item.kategori === filter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className="bg-surface-container-lowest w-full max-w-2xl rounded-2xl shadow-2xl border border-surface-container overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-space-lg bg-surface-container-low border-b border-surface-container">
          <div className="flex items-center gap-2">
            <span className={`material-symbols-outlined text-2xl ${allResidu.length > 0 ? 'text-error' : 'text-emerald-600'}`}>
              {allResidu.length > 0 ? 'error' : 'verified'}
            </span>
            <div>
              <h3 className="font-headline-sm text-headline-sm text-primary">Daftar Residu &amp; Validasi Data</h3>
              <p className="font-label-sm text-label-sm text-on-surface-variant">
                {allResidu.length > 0
                  ? `${allResidu.length} data residu riil terdeteksi dari Master GTK & Peserta Didik`
                  : 'Seluruh data GTK & Peserta Didik yang tersimpan berstatus valid (0 residu)'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-on-surface-variant hover:bg-surface-container transition-colors"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Filter Pills */}
        <div className="px-space-lg py-2 bg-surface-container-low/50 border-b border-surface-container flex items-center gap-2">
          {(['Semua', 'Peserta Didik', 'GTK', 'Sarpras'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3 py-1 rounded-full font-label-sm text-label-sm font-semibold transition-all ${
                filter === tab
                  ? 'bg-primary text-on-primary shadow-sm'
                  : 'bg-surface-container text-on-surface-variant hover:text-on-surface'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* Residu List */}
        <div className="p-space-lg overflow-y-auto space-y-space-sm flex-1">
          {filteredItems.length === 0 ? (
            <div className="p-8 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 text-center space-y-2">
              <span className="material-symbols-outlined text-4xl text-emerald-600">task_alt</span>
              <p className="text-sm font-bold text-emerald-800 dark:text-emerald-300">
                Tidak Ada Residu pada Kategori Ini
              </p>
              <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
                {siswaList.length === 0 && gtkList.length === 0
                  ? 'Database saat ini masih kosong. Tambahkan data GTK atau Siswa untuk memulai pemantauan validasi otomatis.'
                  : 'Semua entri pada kategori ini sudah memenuhi validasi Dukcapil & beban JTM minimal.'}
              </p>
            </div>
          ) : (
            filteredItems.map((item) => {
              let badgeStyle = 'bg-amber-100 text-amber-800 border-amber-200';
              if (item.status === 'Kritis') badgeStyle = 'bg-error-container text-on-error-container border-error/20';
              if (item.status === 'Perbaikan') badgeStyle = 'bg-blue-100 text-blue-800 border-blue-200';

              return (
                <div
                  key={item.id}
                  className="p-space-md rounded-xl bg-surface-container-low border border-surface-container flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-container-high/40 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-headline-sm text-body-sm font-bold text-on-surface">
                        {item.nama}
                      </span>
                      <span className="font-label-sm text-label-sm text-on-surface-variant px-2 py-0.5 rounded bg-surface-container">
                        {item.kategori}
                      </span>
                    </div>
                    <p className="font-body-sm text-body-sm text-on-surface-variant">
                      {item.keterangan}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-auto">
                    <span className={`px-2.5 py-1 rounded-full font-label-sm text-label-sm font-bold border ${badgeStyle}`}>
                      {item.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        if (onFixIssue) onFixIssue(item.kategori);
                        onClose();
                      }}
                      className="px-3 py-1 rounded-lg bg-surface-container-lowest text-primary hover:bg-primary hover:text-on-primary font-label-md text-label-md font-bold border border-surface-container transition-all"
                    >
                      Perbaiki
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-space-md bg-surface-container-low border-t border-surface-container flex justify-between items-center">
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            Menampilkan {filteredItems.length} dari {allResidu.length} entri residu
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-primary-container text-on-primary font-headline-sm text-body-sm hover:bg-primary transition-all"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};

