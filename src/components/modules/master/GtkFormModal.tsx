import React, { useState, useEffect, useMemo } from 'react';
import {
  GTKItem,
  MapelItem,
  DAPODIK_TUGAS_TAMBAHAN_LIST,
  STANDARD_MAPEL_OPTIONS,
  isDateLikeText
} from '../../../data/modulesData';
import { getQuickAiDutySuggestions } from '../../../utils/aiJtmSimulator';

interface GtkFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (gtk: GTKItem) => void;
  initialData?: GTKItem | null;
  mapelList?: MapelItem[];
}

export const GtkFormModal: React.FC<GtkFormModalProps> = ({
  isOpen,
  onClose,
  onSave,
  initialData,
  mapelList = []
}) => {
  const [formData, setFormData] = useState<Partial<GTKItem>>({
    nama: '',
    nipNuptk: '',
    jenisPtk: 'Guru Mapel',
    statusKepegawaian: 'GTY',
    mapelUtama: '',
    kodeSertifikasi: '',
    jtmTatapMuka: 24,
    tugasTambahanId: 'none',
    tugasTambahan: 'Tidak Ada',
    jtmTugasTambahan: 0,
    sertifikasi: 'Belum',
    telepon: ''
  });

  const [useCustomMapel, setUseCustomMapel] = useState(false);

  const mapelOptions = useMemo(() => {
    const seen = new Set<string>();
    const options: string[] = [];
    [...mapelList.map((m) => m.namaMapel), ...STANDARD_MAPEL_OPTIONS].forEach((raw) => {
      const clean = (raw || '').trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        options.push(clean);
      }
    });
    return options;
  }, [mapelList]);

  useEffect(() => {
    if (initialData) {
      const normalizedJenis = /^[LP]$/i.test((initialData.jenisPtk || '').trim())
        ? 'Guru Mapel'
        : initialData.jenisPtk || 'Guru Mapel';
      setFormData({
        ...initialData,
        jenisPtk: normalizedJenis
      });
      const current = (initialData.mapelUtama || '').trim();
      const inList = mapelOptions.some((opt) => opt.toLowerCase() === current.toLowerCase());
      const isEmptyOrPlaceholder = !current || current === 'Belum Diatur' || current === 'Umum' || isDateLikeText(current);
      setUseCustomMapel(!isEmptyOrPlaceholder && !inList);
    } else {
      setFormData({
        nama: '',
        nipNuptk: '',
        jenisPtk: 'Guru Mapel',
        statusKepegawaian: 'GTY',
        mapelUtama: '',
        kodeSertifikasi: '',
        jtmTatapMuka: 24,
        tugasTambahanId: 'none',
        tugasTambahan: 'Tidak Ada',
        jtmTugasTambahan: 0,
        sertifikasi: 'Belum',
        telepon: ''
      });
      setUseCustomMapel(false);
    }
  }, [initialData, isOpen, mapelOptions]);

  if (!isOpen) return null;

  // Selected tugas tambahan jam
  const selectedTugas = DAPODIK_TUGAS_TAMBAHAN_LIST.find(t => t.id === formData.tugasTambahanId);
  const jtmTugasTambahan = selectedTugas ? selectedTugas.jam : 0;
  const jtmTatapMuka = Number(formData.jtmTatapMuka) || 0;
  const totalJtm = jtmTatapMuka + jtmTugasTambahan;
  const statusInfoGtk = totalJtm >= 24 ? 'Valid' : 'Belum Valid';
  const aiQuickSuggestions =
    totalJtm < 24 && formData.jenisPtk !== 'Tenaga Kependidikan'
      ? getQuickAiDutySuggestions(jtmTatapMuka, formData.tugasTambahanId || 'none')
      : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.nama?.trim()) return;

    const rawJenisSubmit = (formData.jenisPtk || '').trim();
    const cleanJenisSubmit = /^[LP]$/i.test(rawJenisSubmit) ? 'Guru Mapel' : (rawJenisSubmit || 'Guru Mapel');
    const rawMapelSubmit = (formData.mapelUtama || '').trim();
    const cleanMapelSubmit = !rawMapelSubmit || isDateLikeText(rawMapelSubmit) ? 'Belum Diatur' : rawMapelSubmit;

    const newGtk: GTKItem = {
      id: initialData?.id || `gtk-${Date.now()}`,
      nama: formData.nama.trim(),
      nipNuptk: formData.nipNuptk?.trim() || '-',
      jenisPtk: cleanJenisSubmit,
      statusKepegawaian: formData.statusKepegawaian || 'GTY',
      mapelUtama: cleanMapelSubmit,
      kodeSertifikasi: formData.kodeSertifikasi?.trim() || (formData.sertifikasi === 'Sudah Sertifikasi' ? 'Bersertifikat' : '-'),
      jpPerRombel: 3,
      jumlahRombel: jtmTatapMuka > 0 ? Math.ceil(jtmTatapMuka / 3) : 0,
      rombelList: ['X-1', 'XI-1'],
      jtmTatapMuka: jtmTatapMuka,
      jtmTugasTambahan: jtmTugasTambahan,
      tugasTambahan: selectedTugas && selectedTugas.id !== 'none' ? selectedTugas.nama : 'Tidak Ada',
      tugasTambahanId: selectedTugas ? selectedTugas.id : 'none',
      totalJtm: totalJtm,
      statusInfoGtk: statusInfoGtk,
      sertifikasi: formData.sertifikasi || 'Belum',
      telepon: formData.telepon?.trim() || '-'
    };

    onSave(newGtk);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div 
        className="w-full max-w-2xl bg-surface rounded-2xl border border-surface-container shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">
                {initialData ? 'badge' : 'person_add'}
              </span>
            </div>
            <div>
              <h3 className="font-bold text-base text-primary">
                {initialData ? 'Edit Data PTK / Guru' : 'Tambah GTK Baru'}
              </h3>
              <p className="text-xs text-on-surface-variant">
                Master Data Pendidik &amp; Tenaga Kependidikan SMA NU Kaplongan
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-surface-container flex items-center justify-center text-outline"
          >
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Nama Lengkap &amp; Gelar <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.nama || ''}
                onChange={(e) => setFormData({ ...formData, nama: e.target.value })}
                placeholder="Contoh: Drs. H. Toufik Zaenal Mustofa, M.Pd.I"
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                NIP / NUPTK / NIPD
              </label>
              <input
                type="text"
                value={formData.nipNuptk || ''}
                onChange={(e) => setFormData({ ...formData, nipNuptk: e.target.value })}
                placeholder="Contoh: 197903152006041011"
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Nomor Telepon / WhatsApp
              </label>
              <input
                type="text"
                value={formData.telepon || ''}
                onChange={(e) => setFormData({ ...formData, telepon: e.target.value })}
                placeholder="081234567890"
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Jenis PTK
              </label>
              <select
                value={formData.jenisPtk}
                onChange={(e) => setFormData({ ...formData, jenisPtk: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="Guru Mapel">Guru Mapel</option>
                <option value="Guru BK">Guru BK / Konselor</option>
                <option value="Kepala Sekolah">Kepala Sekolah</option>
                <option value="Tenaga Kependidikan">Tenaga Kependidikan / TU</option>
                <option value="Laboran">Laboran</option>
                <option value="Pustakawan">Pustakawan</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Status Kepegawaian
              </label>
              <select
                value={formData.statusKepegawaian}
                onChange={(e) => setFormData({ ...formData, statusKepegawaian: e.target.value as any })}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="GTY">GTY (Guru Tetap Yayasan)</option>
                <option value="PNS">PNS (Pegawai Negeri Sipil)</option>
                <option value="PPPK">PPPK</option>
                <option value="Honor Sekolah">Honor Sekolah</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Mata Pelajaran Utama / Bidang Tugas
              </label>
              {(() => {
                const rawVal = (formData.mapelUtama || '').trim();
                const dateDetected = isDateLikeText(rawVal);
                const matchedOption = mapelOptions.find((opt) => opt.toLowerCase() === rawVal.toLowerCase());
                const selectValue = useCustomMapel
                  ? '__CUSTOM__'
                  : matchedOption || '';
                return (
                  <div className="space-y-1.5">
                    <select
                      value={selectValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setUseCustomMapel(true);
                          if (dateDetected || rawVal === 'Belum Diatur') {
                            setFormData({ ...formData, mapelUtama: '' });
                          }
                        } else {
                          setUseCustomMapel(false);
                          setFormData({ ...formData, mapelUtama: val });
                        }
                      }}
                      className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
                    >
                      <option value="">-- Pilih Mata Pelajaran --</option>
                      {mapelOptions.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                      <option value="__CUSTOM__">Lainnya / Ketik Manual...</option>
                    </select>
                    {useCustomMapel && (
                      <input
                        type="text"
                        list="gtk-mapel-options"
                        value={formData.mapelUtama || ''}
                        onChange={(e) => setFormData({ ...formData, mapelUtama: e.target.value })}
                        placeholder="Contoh: Bahasa Indonesia, Staf TU"
                        className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                    )}
                    <datalist id="gtk-mapel-options">
                      {mapelOptions.map((opt) => (
                        <option key={opt} value={opt} />
                      ))}
                    </datalist>
                    {dateDetected && (
                      <p className="text-[10.5px] text-amber-700 font-semibold">
                        Nilai lama &ldquo;{rawVal}&rdquo; terdeteksi seperti tanggal lahir hasil import. Silakan pilih mata pelajaran yang benar.
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Sertifikasi Pendidik
              </label>
              <select
                value={formData.sertifikasi}
                onChange={(e) => setFormData({ ...formData, sertifikasi: e.target.value as any })}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="Sudah Sertifikasi">Sudah Sertifikasi (SKTP Aktif)</option>
                <option value="Belum">Belum Sertifikasi</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Tugas Tambahan Resmi Dapodik (Aturan 2025)
              </label>
              <select
                value={formData.tugasTambahanId}
                onChange={(e) => setFormData({ ...formData, tugasTambahanId: e.target.value })}
                className="w-full px-3.5 py-2.5 rounded-xl bg-surface-container-low border border-surface-container text-xs font-semibold text-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {DAPODIK_TUGAS_TAMBAHAN_LIST.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nama}
                  </option>
                ))}
              </select>
              {selectedTugas && (
                <p className="text-[11px] text-on-surface-variant mt-1">
                  Regulasi: <strong className="text-primary">{selectedTugas.nomorRegulasi}</strong> • Ekuivalensi: <strong>+{selectedTugas.jam} Jam</strong>
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-on-surface-variant mb-1">
                Jam Tatap Muka Reguler (JP/Minggu)
              </label>
              <input
                type="number"
                min="0"
                max="60"
                value={formData.jtmTatapMuka ?? 24}
                onChange={(e) => setFormData({ ...formData, jtmTatapMuka: Number(e.target.value) })}
                className="w-full px-3.5 py-2 rounded-xl bg-surface-container-low border border-surface-container text-xs font-bold focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>

            {/* Calculated JTM Summary Card */}
            <div className="p-3 rounded-xl bg-surface-container-low border border-surface-container flex flex-col justify-center">
              <span className="text-[11px] text-on-surface-variant font-medium">Kalkulasi Total Beban Kerja (JTM):</span>
              <div className="flex items-center justify-between mt-1">
                <span className="text-xs">
                  {jtmTatapMuka} TM + {jtmTugasTambahan} TT = <strong className="text-base text-primary font-bold">{totalJtm} Jam</strong>
                </span>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                  totalJtm >= 24 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'
                }`}>
                  {totalJtm >= 24 ? '✓ Info GTK Valid (24+ JP)' : '⚠ Kurang Jam Tatap Muka'}
                </span>
              </div>
            </div>

            {aiQuickSuggestions.length > 0 && (
              <div className="sm:col-span-2 p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-indigo-900 flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm text-indigo-600">auto_awesome</span>
                    <span>Rekomendasi AI Penuhi 24+ JP (Kepmendikdasmen 221/P/2025):</span>
                  </span>
                  <span className="text-[10px] font-bold text-rose-700">Kurang {24 - totalJtm} JP</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {aiQuickSuggestions.map((sug) => (
                    <button
                      key={sug.dutyId}
                      type="button"
                      onClick={() => setFormData({ ...formData, tugasTambahanId: sug.dutyId })}
                      className="px-2.5 py-1 rounded-lg bg-white hover:bg-indigo-600 hover:text-white border border-indigo-200 text-[10.5px] font-semibold text-indigo-950 transition-colors cursor-pointer"
                    >
                      + {sug.title.split('(')[0].trim()} (+{sug.jam} JP → {sug.resultingTotal} JP)
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Action Footer */}
          <div className="pt-4 border-t border-surface-container flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container flex items-center gap-1.5 shadow-sm"
            >
              <span className="material-symbols-outlined text-base">check</span>
              <span>{initialData ? 'Simpan Perubahan' : 'Tambahkan GTK'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

