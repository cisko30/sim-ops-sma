import React, { useState, useMemo } from 'react';
import { GTKItem } from '../../../data/modulesData';
import { SchoolInfo, UserRole } from '../../../types';
import {
  HonorTarifSettings,
  HonorTeacherOverride,
  DEFAULT_HONOR_TARIF,
  formatTerbilang,
  computeSingleHonorTotals,
  resolveBendaharaIdentity
} from '../../../types/finance';
import {
  DocumentSignatureBlock,
  SignatureFormatMode,
  SignatureFormatSelector
} from '../../common/DocumentSignatureBlock';
import { sanitizeCsvCell } from '../../../utils/security';

export interface HonorSlipItem {
  gtk: GTKItem;
  periode: string;
  nomorSlip: string;
  jtmDibayar: number;
  jumlahHadir: number;
  jabatanLabel: string;
  honorMengajar: number;
  tunjanganJabatan: number;
  tunjanganYayasan: number;
  uangTransport: number;
  insentifTambahan: number;
  totalPenerimaan: number;
  potonganAbsensi: number;
  potonganKoperasi: number;
  potonganBpjsLain: number;
  potonganDansos: number;
  potonganBaju: number;
  totalPotongan: number;
  honorBersih: number;
  statusBayar: 'Sudah Dibayar' | 'Belum Dibayar';
  metodeBayar: 'Tunai Kas Sekolah' | 'Transfer Bank BNI' | 'Transfer Bank BRI';
  tanggalBayar: string;
  catatan: string;
}

interface SlipHonorGuruViewProps {
  schoolInfo?: SchoolInfo;
  gtkList?: GTKItem[];
  honorSettings?: HonorTarifSettings;
  honorOverrides?: Record<string, Partial<HonorTeacherOverride>>;
  onUpdateHonorSettings?: (settings: HonorTarifSettings) => void;
  onUpdateHonorOverrides?: (overrides: Record<string, Partial<HonorTeacherOverride>>) => void;
  onShowToast: (msg: string) => void;
  onAddActivity?: (title: string, desc: string) => void;
  activeRole?: UserRole;
}

const PERIODE_BULAN_OPTIONS = [
  'Desember 2026',
  'November 2026',
  'Oktober 2026',
  'September 2026',
  'Agustus 2026',
  'Juli 2026',
  'Januari 2027',
  'Februari 2027',
  'Maret 2027',
  'April 2027',
  'Mei 2027',
  'Juni 2027'
];

function getPeriodCode(periode: string): string {
  const map: Record<string, string> = {
    Januari: '01', Februari: '02', Maret: '03', April: '04', Mei: '05', Juni: '06',
    Juli: '07', Agustus: '08', September: '09', Oktober: '10', November: '11', Desember: '12'
  };
  const parts = periode.split(' ');
  const mCode = map[parts[0]] || '12';
  const yr = (parts[1] || '2026').slice(-2);
  return `${yr}${mCode}`;
}

export function formatRupiah(val: number): string {
  return `Rp ${Math.round(val).toLocaleString('id-ID')}`;
}

/**
 * Input nominal Rupiah dengan pemformatan ribuan otomatis (mis. 51.500)
 * agar input angka pecahan ratusan seperti 51.500 dapat diketik langsung
 * tanpa terblokir validasi HTML input[type=number] step.
 */
const RupiahInput: React.FC<{
  value: number;
  onChange: (val: number) => void;
  className?: string;
  placeholder?: string;
}> = ({ value, onChange, className = '', placeholder = '0' }) => {
  const numeric = Number.isFinite(value) ? Math.max(0, Math.round(value)) : 0;
  return (
    <input
      type="text"
      inputMode="numeric"
      value={numeric === 0 ? '' : numeric.toLocaleString('id-ID')}
      placeholder={placeholder}
      onChange={(e) => {
        const digits = e.target.value.replace(/[^0-9]/g, '');
        onChange(digits ? parseInt(digits, 10) : 0);
      }}
      className={className}
    />
  );
};

/**
 * Kop Surat Resmi SMA NU Kaplongan untuk Dokumen Slip & Rekap Keuangan
 */
export const KopSuratSlip: React.FC<{ schoolInfo?: SchoolInfo; compact?: boolean }> = ({ schoolInfo, compact = false }) => {
  const institution = schoolInfo?.institution || "Lembaga Pendidikan Ma'arif Nahdlatul Ulama";
  const schoolName = schoolInfo?.schoolName || 'SMA NU KAPLONGAN';
  const subdistrict = schoolInfo?.subdistrict || 'Karangampel Kabupaten Indramayu';
  const accreditation = schoolInfo?.accreditation || 'A';
  const npsn = schoolInfo?.npsn || '20216007';
  const address = schoolInfo?.address || 'Jl. Raya Kaplongan No. 28 Karangampel Kab. Indramayu 45283';
  const phone = schoolInfo?.phone || '(0234) 486009';
  const email = schoolInfo?.email || 'smanukplngn@gmail.com';
  const logoUrl = schoolInfo?.logoUrl || '/logo-sma-nu.png?v=3';

  return (
    <div className={compact ? 'pb-1.5 mb-2 border-b-[3px] border-double border-slate-900' : 'pb-2.5 mb-3 border-b-[3px] border-double border-slate-900'}>
      <div className="flex items-center justify-center gap-3 text-center">
        <img
          src={logoUrl}
          alt="Logo SMA NU Kaplongan"
          className={`${compact ? 'w-12 h-12' : 'w-16 h-16'} object-contain shrink-0`}
        />
        <div className="flex-1 min-w-0">
          <div className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-extrabold uppercase tracking-wider text-slate-900 leading-tight`}>
            {institution}
          </div>
          <div className={`${compact ? 'text-sm' : 'text-lg'} font-black uppercase tracking-wide text-[#0f5927] font-serif leading-tight`}>
            {schoolName}
          </div>
          <div className={`${compact ? 'text-[8.5px]' : 'text-[10px]'} font-bold uppercase text-slate-800 leading-tight`}>
            {subdistrict} • TERAKREDITASI &ldquo;{accreditation}&rdquo; • NPSN {npsn}
          </div>
          <div className={`${compact ? 'text-[8px]' : 'text-[9.5px]'} text-slate-600 leading-tight mt-0.5`}>
            {address} • Telp. {phone} • E-mail: {email}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Kartu Slip Honorarium Resmi per PTK (digunakan pada mode Cetak Individu maupun Cetak Semua / Batch)
 */
const SlipHonorCard: React.FC<{
  item: HonorSlipItem;
  schoolInfo?: SchoolInfo;
  tarif: HonorTarifSettings;
  tanggalCetak: string;
  compact?: boolean;
  sigMode?: SignatureFormatMode;
}> = ({ item, schoolInfo, tarif, tanggalCetak, compact = false, sigMode = 'bendahara_kepsek' }) => {
  const bendaharaIdentity = resolveBendaharaIdentity(tarif, schoolInfo);
  const principalName = schoolInfo?.principalName || 'Drs. H. Toufik Zaenal Mustofa, M.Pd.I';

  return (
    <div className={`honor-slip-card bg-white text-slate-900 border-2 border-slate-800 rounded-xl ${compact ? 'p-3.5 text-[10px]' : 'p-6 text-xs'}`}>
      <KopSuratSlip schoolInfo={schoolInfo} compact={compact} />

      {/* Title & Nomor Slip */}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${compact ? 'mb-2' : 'mb-3'}`}>
        <div>
          <h3 className={`${compact ? 'text-xs' : 'text-sm'} font-black uppercase tracking-wide text-slate-900 underline`}>
            SLIP PEMBAYARAN HONORARIUM GURU &amp; TENDIK
          </h3>
          <p className={`${compact ? 'text-[9px]' : 'text-[11px]'} text-slate-600 font-semibold`}>
            Periode Pembayaran: <span className="text-slate-900 font-bold uppercase">{item.periode}</span>
          </p>
        </div>
        <div className="text-right font-mono">
          <div className={`${compact ? 'text-[9px]' : 'text-[11px]'} font-bold text-slate-800`}>
            No: {item.nomorSlip}
          </div>
          <div className={`${compact ? 'text-[8.5px]' : 'text-[10px]'} text-slate-600`}>
            Metode: {item.metodeBayar}
          </div>
        </div>
      </div>

      {/* Identitas PTK */}
      <div className={`grid grid-cols-2 gap-x-4 gap-y-1 bg-slate-50 border border-slate-300 rounded-lg ${compact ? 'p-2 mb-2 text-[9.5px]' : 'p-3 mb-3 text-[11px]'}`}>
        <div className="flex gap-1.5">
          <span className="text-slate-600 w-24 shrink-0">Nama PTK</span>
          <span className="font-bold text-slate-900 truncate">: {item.gtk.nama}</span>
        </div>
        <div className="flex gap-1.5">
          <span className="text-slate-600 w-24 shrink-0">Status / Jenis</span>
          <span className="font-semibold text-slate-800 truncate">: {item.gtk.statusKepegawaian} ({item.gtk.jenisPtk})</span>
        </div>
        <div className="flex gap-1.5">
          <span className="text-slate-600 w-24 shrink-0">NIP / NUPTK</span>
          <span className="font-mono font-semibold text-slate-800 truncate">: {item.gtk.nipNuptk || '-'}</span>
        </div>
        <div className="flex gap-1.5">
          <span className="text-slate-600 w-24 shrink-0">Mapel / Tugas</span>
          <span className="font-semibold text-slate-800 truncate">: {item.gtk.mapelUtama}</span>
        </div>
      </div>

      {/* Side-by-side Rincian Penerimaan & Potongan */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 ${compact ? 'gap-2.5 mb-2' : 'gap-4 mb-3'}`}>
        {/* Kolom A: Penerimaan */}
        <div className="border border-slate-400 rounded-lg overflow-hidden">
          <div className={`bg-slate-100 border-b border-slate-400 font-black uppercase text-slate-800 ${compact ? 'px-2 py-1 text-[9px]' : 'px-3 py-1.5 text-[11px]'}`}>
            A. Rincian Penerimaan
          </div>
          <table className="w-full border-collapse">
            <tbody className="divide-y divide-slate-200">
              <tr>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>
                  Honor Mengajar ({item.jtmDibayar} JP × Rp {tarif.honorPerJtm.toLocaleString('id-ID')})
                </td>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                  {formatRupiah(item.honorMengajar)}
                </td>
              </tr>
              <tr>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>
                  {item.jabatanLabel}
                </td>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                  {formatRupiah(item.tunjanganJabatan)}
                </td>
              </tr>
              <tr>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>
                  Tunjangan Yayasan / GTY
                </td>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                  {formatRupiah(item.tunjanganYayasan)}
                </td>
              </tr>
              <tr>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>
                  Transport Hadir ({item.jumlahHadir} hr × Rp {tarif.transportPerHadir.toLocaleString('id-ID')})
                </td>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                  {formatRupiah(item.uangTransport)}
                </td>
              </tr>
              <tr>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>
                  Insentif / Tambahan Kegiatan
                </td>
                <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                  {formatRupiah(item.insentifTambahan)}
                </td>
              </tr>
              <tr className="bg-slate-100 font-bold border-t border-slate-400">
                <td className={`${compact ? 'px-2 py-1' : 'px-3 py-1.5'} text-slate-900`}>Subtotal Penerimaan</td>
                <td className={`${compact ? 'px-2 py-1' : 'px-3 py-1.5'} text-right font-mono text-slate-950 whitespace-nowrap`}>
                  {formatRupiah(item.totalPenerimaan)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Kolom B: Potongan & Ringkasan Bersih */}
        <div className="flex flex-col justify-between gap-2">
          <div className="border border-slate-400 rounded-lg overflow-hidden">
            <div className={`bg-slate-100 border-b border-slate-400 font-black uppercase text-slate-800 ${compact ? 'px-2 py-1 text-[9px]' : 'px-3 py-1.5 text-[11px]'}`}>
              B. Rincian Potongan
            </div>
            <table className="w-full border-collapse">
              <tbody className="divide-y divide-slate-200">
                <tr>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>Potongan Koperasi / Kasbon</td>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                    {formatRupiah(item.potonganKoperasi)}
                  </td>
                </tr>
                <tr>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>BPJS / Infaq / Lainnya</td>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                    {formatRupiah(item.potonganBpjsLain)}
                  </td>
                </tr>
                <tr>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>Potongan Dansos (Dana Sosial)</td>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                    {formatRupiah(item.potonganDansos)}
                  </td>
                </tr>
                <tr>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>Potongan Baju / Seragam</td>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                    {formatRupiah(item.potonganBaju)}
                  </td>
                </tr>
                <tr>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-slate-700`}>Potongan Ketidakhadiran</td>
                  <td className={`${compact ? 'px-2 py-0.5' : 'px-3 py-1.5'} text-right font-mono font-semibold text-slate-900 whitespace-nowrap`}>
                    {formatRupiah(item.potonganAbsensi)}
                  </td>
                </tr>
                <tr className="bg-slate-100 font-bold border-t border-slate-400">
                  <td className={`${compact ? 'px-2 py-1' : 'px-3 py-1.5'} text-slate-900`}>Subtotal Potongan</td>
                  <td className={`${compact ? 'px-2 py-1' : 'px-3 py-1.5'} text-right font-mono text-rose-700 whitespace-nowrap`}>
                    ({formatRupiah(item.totalPotongan)})
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Total Honor Bersih Box */}
          <div className={`border-2 border-slate-900 bg-emerald-50 rounded-lg ${compact ? 'p-2' : 'p-2.5'}`}>
            <div className="flex items-center justify-between gap-2">
              <span className={`${compact ? 'text-[9.5px]' : 'text-[11px]'} font-black uppercase text-slate-800`}>
                TOTAL DITERIMA BERSIH
              </span>
              <span className={`${compact ? 'text-sm' : 'text-base'} font-black font-mono text-slate-950 whitespace-nowrap`}>
                {formatRupiah(item.honorBersih)}
              </span>
            </div>
            <div className={`${compact ? 'text-[8.5px]' : 'text-[10px]'} italic font-semibold text-slate-700 mt-0.5 border-t border-slate-300 pt-0.5`}>
              Terbilang: # {formatTerbilang(item.honorBersih)} Rupiah #
            </div>
            {item.catatan && (
              <div className={`${compact ? 'text-[8px]' : 'text-[9.5px]'} text-slate-600 mt-0.5`}>
                Catatan: {item.catatan}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Signatures */}
      <div
        className={`slip-signatures grid ${
          sigMode === 'bendahara_kepsek' ? 'grid-cols-3' : 'grid-cols-2'
        } gap-3 text-center border-t border-slate-300 ${compact ? 'pt-2 text-[9px]' : 'pt-3 text-[11px]'}`}
      >
        <div>
          <div className="text-slate-600">Penerima Honor,</div>
          <div className={compact ? 'h-9' : 'h-12'}></div>
          <div className="font-bold underline text-slate-900 truncate">{item.gtk.nama}</div>
          <div className="text-[8.5px] text-slate-500">NIP/NUPTK: {item.gtk.nipNuptk || '-'}</div>
        </div>
        {sigMode !== 'bendahara_only' && (
          <div>
            <div className="text-slate-600">Mengetahui,</div>
            <div className="font-semibold text-slate-800">Kepala SMA NU Kaplongan</div>
            <div className={compact ? 'h-6' : 'h-9'}></div>
            <div className="font-bold underline text-slate-900 truncate">{principalName}</div>
          </div>
        )}
        {sigMode !== 'kepsek_only' && (
          <div>
            <div className="text-slate-600">Kaplongan, {tanggalCetak}</div>
            <div className="font-semibold text-slate-800">Bendahara Sekolah</div>
            <div className={compact ? 'h-6' : 'h-9'}></div>
            <div className="font-bold underline text-slate-900 truncate">{bendaharaIdentity.name}</div>
            {bendaharaIdentity.nip && bendaharaIdentity.nip !== '-' && (
              <div className="text-[8.5px] text-slate-500">NIP: {bendaharaIdentity.nip}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const SlipHonorGuruView: React.FC<SlipHonorGuruViewProps> = ({
  schoolInfo,
  gtkList = [],
  honorSettings,
  honorOverrides = {},
  onUpdateHonorSettings,
  onUpdateHonorOverrides,
  onShowToast,
  onAddActivity,
  activeRole = 'OPS'
}) => {
  const isWaliKelas = activeRole === 'Wali Kelas';
  const tarif: HonorTarifSettings = honorSettings || DEFAULT_HONOR_TARIF;
  const bendaharaIdentity = resolveBendaharaIdentity(honorSettings, schoolInfo);

  const [selectedPeriode, setSelectedPeriode] = useState<string>('Desember 2026');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterKepegawaian, setFilterKepegawaian] = useState<string>('Semua');
  const [filterBayar, setFilterBayar] = useState<string>('Semua');

  // Preview / Print mode: null (manage table), 'single' (1 guru), 'batch' (all filtered slips), 'rekap' (A4 table)
  const [printMode, setPrintMode] = useState<'single' | 'batch' | 'rekap' | null>(null);
  const [activeSlipGtkId, setActiveSlipGtkId] = useState<string | null>(null);
  const [sigMode, setSigMode] = useState<SignatureFormatMode>('bendahara_kepsek');

  // Modals: Tariff Config & Edit Single Guru Honor
  const [isTarifModalOpen, setIsTarifModalOpen] = useState(false);
  const [draftTarif, setDraftTarif] = useState<HonorTarifSettings>(tarif);
  const [editingGtkItem, setEditingGtkItem] = useState<HonorSlipItem | null>(null);
  const [draftOverride, setDraftOverride] = useState<Partial<HonorTeacherOverride>>({});

  const tanggalCetak = useMemo(() => {
    if (tarif.tanggalCetakDefault && tarif.tanggalCetakDefault.trim()) {
      return tarif.tanggalCetakDefault;
    }
    return new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
  }, [tarif.tanggalCetakDefault]);

  const overrideKey = (periode: string, gtkId: string) => `${periode}::${gtkId}`;

  // Build computed payroll items from gtkList
  const honorItems: HonorSlipItem[] = useMemo(() => {
    const pCode = getPeriodCode(selectedPeriode);
    return gtkList.map((gtk, idx) => {
      const ov = honorOverrides[overrideKey(selectedPeriode, gtk.id)] || {};
      const totals = computeSingleHonorTotals(gtk, tarif, ov);

      return {
        gtk,
        periode: selectedPeriode,
        nomorSlip: `SLIP/${pCode}/${String(idx + 1).padStart(3, '0')}`,
        ...totals,
        statusBayar: ov.statusBayar || 'Belum Dibayar',
        metodeBayar: ov.metodeBayar || 'Tunai Kas Sekolah',
        tanggalBayar: ov.tanggalBayar || '-',
        catatan: ov.catatan || ''
      };
    });
  }, [gtkList, honorOverrides, selectedPeriode, tarif]);

  const filteredItems = useMemo(() => {
    return honorItems.filter((item) => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        item.gtk.nama.toLowerCase().includes(q) ||
        item.gtk.nipNuptk.toLowerCase().includes(q) ||
        item.gtk.mapelUtama.toLowerCase().includes(q);
      const matchKep = filterKepegawaian === 'Semua' || item.gtk.statusKepegawaian === filterKepegawaian;
      const matchBayar = filterBayar === 'Semua' || item.statusBayar === filterBayar;
      return matchSearch && matchKep && matchBayar;
    });
  }, [honorItems, searchQuery, filterKepegawaian, filterBayar]);

  const metrics = useMemo(() => {
    const totalBruto = honorItems.reduce((acc, i) => acc + i.totalPenerimaan, 0);
    const totalPotongan = honorItems.reduce((acc, i) => acc + i.totalPotongan, 0);
    const totalBersih = honorItems.reduce((acc, i) => acc + i.honorBersih, 0);
    const paidItems = honorItems.filter(i => i.statusBayar === 'Sudah Dibayar');
    const totalTerbayar = paidItems.reduce((acc, i) => acc + i.honorBersih, 0);
    const totalBelumBayar = Math.max(0, totalBersih - totalTerbayar);

    return {
      totalGtk: honorItems.length,
      totalBruto,
      totalPotongan,
      totalBersih,
      paidCount: paidItems.length,
      totalTerbayar,
      totalBelumBayar
    };
  }, [honorItems]);

  const activeSingleItem = useMemo(() => {
    if (!filteredItems.length) return honorItems[0] || null;
    if (activeSlipGtkId) {
      const found = honorItems.find(i => i.gtk.id === activeSlipGtkId);
      if (found) return found;
    }
    return filteredItems[0];
  }, [activeSlipGtkId, filteredItems, honorItems]);

  if (isWaliKelas) {
    return (
      <div className="p-6 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800/60 flex items-center gap-4 text-amber-900 dark:text-amber-200">
        <span className="material-symbols-outlined text-3xl text-amber-600">lock</span>
        <div>
          <h4 className="font-bold text-sm">Akses Dibatasi untuk Wali Kelas</h4>
          <p className="text-xs mt-1 text-amber-800 dark:text-amber-300">
            Fitur Cetak Slip Honor &amp; Penggajian Guru bersifat rahasia administrasi keuangan dan hanya dapat diakses oleh Bendahara Sekolah, Koordinator Operator (OPS), dan Kepala Sekolah.
          </p>
        </div>
      </div>
    );
  }

  const updateSingleOverride = (gtkId: string, patch: Partial<HonorTeacherOverride>) => {
    if (!onUpdateHonorOverrides) return;
    const key = overrideKey(selectedPeriode, gtkId);
    const prev = honorOverrides[key] || {};
    onUpdateHonorOverrides({
      ...honorOverrides,
      [key]: {
        ...prev,
        ...patch,
        gtkId,
        periode: selectedPeriode
      }
    });
  };

  const handleTogglePaidStatus = (item: HonorSlipItem) => {
    const nextStatus = item.statusBayar === 'Sudah Dibayar' ? 'Belum Dibayar' : 'Sudah Dibayar';
    updateSingleOverride(item.gtk.id, {
      statusBayar: nextStatus,
      tanggalBayar: nextStatus === 'Sudah Dibayar' ? new Date().toISOString().slice(0, 10) : '-'
    });
    onShowToast(`Status honor ${item.gtk.nama} (${selectedPeriode}): ${nextStatus}`);
  };

  const handleMarkAllPaid = () => {
    if (!onUpdateHonorOverrides || honorItems.length === 0) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const updated = { ...honorOverrides };
    honorItems.forEach((item) => {
      const key = overrideKey(selectedPeriode, item.gtk.id);
      updated[key] = {
        ...(updated[key] || {}),
        gtkId: item.gtk.id,
        periode: selectedPeriode,
        statusBayar: 'Sudah Dibayar',
        tanggalBayar: todayStr
      };
    });
    onUpdateHonorOverrides(updated);
    onAddActivity?.(
      `Pembayaran Honorarium ${selectedPeriode}`,
      `Bendahara menandai ${honorItems.length} PTK telah menerima honorarium (${formatRupiah(metrics.totalBersih)})`
    );
    onShowToast(`Seluruh ${honorItems.length} GTK ditandai Sudah Dibayar untuk ${selectedPeriode}.`);
  };

  const handleSaveTarifModal = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedTarif: HonorTarifSettings = {
      ...draftTarif,
      namaBendahara: draftTarif.namaBendahara.trim() || 'Bendahara SMA NU Kaplongan',
      nipBendahara: draftTarif.nipBendahara.trim() || '-'
    };
    onUpdateHonorSettings?.(normalizedTarif);
    setIsTarifModalOpen(false);
    onShowToast('Tarif honorarium standar & identitas Bendahara berhasil disimpan!');
  };

  const handleOpenEditGuru = (item: HonorSlipItem) => {
    const ov = honorOverrides[overrideKey(selectedPeriode, item.gtk.id)] || {};
    setEditingGtkItem(item);
    setDraftOverride({
      jtmDibayar: item.jtmDibayar,
      jumlahHadir: item.jumlahHadir,
      tunjanganJabatan: item.tunjanganJabatan,
      tunjanganYayasan: item.tunjanganYayasan,
      tunjanganKinerjaBonus: item.insentifTambahan,
      potonganAbsensi: item.potonganAbsensi,
      potonganKoperasi: item.potonganKoperasi,
      potonganBpjsLain: item.potonganBpjsLain,
      potonganDansos: item.potonganDansos,
      potonganBaju: item.potonganBaju,
      statusBayar: ov.statusBayar || item.statusBayar,
      metodeBayar: ov.metodeBayar || item.metodeBayar,
      catatan: ov.catatan || item.catatan
    });
  };

  const handleSaveEditGuru = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGtkItem) return;
    const prevOv = honorOverrides[overrideKey(selectedPeriode, editingGtkItem.gtk.id)] || {};
    const gtkDefaultJtm = Number(editingGtkItem.gtk.jtmTatapMuka) || 0;
    const customJtm = draftOverride.jtmDibayar === gtkDefaultJtm ? undefined : draftOverride.jtmDibayar;

    // Jika belum pernah di-override & nilainya masih sama dengan default tarif global, biarkan undefined agar mengikuti perubahan tarif standar
    const defaultDansos = tarif.potonganDansosDefault || 0;
    const defaultBaju = tarif.potonganBajuDefault || 0;
    const customDansos =
      prevOv.potonganDansos === undefined && draftOverride.potonganDansos === defaultDansos
        ? undefined
        : draftOverride.potonganDansos;
    const customBaju =
      prevOv.potonganBaju === undefined && draftOverride.potonganBaju === defaultBaju
        ? undefined
        : draftOverride.potonganBaju;

    updateSingleOverride(editingGtkItem.gtk.id, {
      ...draftOverride,
      jtmDibayar: customJtm,
      potonganDansos: customDansos,
      potonganBaju: customBaju,
      tanggalBayar: draftOverride.statusBayar === 'Sudah Dibayar' ? new Date().toISOString().slice(0, 10) : '-'
    });
    onShowToast(`Rincian honor "${editingGtkItem.gtk.nama}" disimpan! (Jam Data Master GTK tetap ${gtkDefaultJtm} JP)`);
    setEditingGtkItem(null);
  };

  const handleExportCSV = () => {
    if (filteredItems.length === 0) {
      onShowToast('Tidak ada data honor guru untuk diekspor.');
      return;
    }
    const headers = [
      'No', 'No Slip', 'Periode', 'Nama PTK', 'NIP/NUPTK', 'Status', 'JTM Dibayar',
      'Hari Hadir', 'Honor Mengajar', 'Tunjangan Jabatan', 'Tunjangan Yayasan',
      'Uang Transport', 'Insentif/Bonus', 'Total Bruto', 'Potongan Koperasi',
      'Potongan BPJS/Lain', 'Potongan Dansos', 'Potongan Baju', 'Potongan Absensi', 'Total Potongan', 'Honor Bersih',
      'Status Bayar', 'Metode'
    ];
    const safeRows = filteredItems.map((i, idx) => [
      idx + 1,
      i.nomorSlip,
      i.periode,
      i.gtk.nama,
      i.gtk.nipNuptk || '-',
      i.gtk.statusKepegawaian,
      i.jtmDibayar,
      i.jumlahHadir,
      i.honorMengajar,
      i.tunjanganJabatan,
      i.tunjanganYayasan,
      i.uangTransport,
      i.insentifTambahan,
      i.totalPenerimaan,
      i.potonganKoperasi,
      i.potonganBpjsLain,
      i.potonganDansos,
      i.potonganBaju,
      i.potonganAbsensi,
      i.totalPotongan,
      i.honorBersih,
      i.statusBayar,
      i.metodeBayar
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,\uFEFF' +
      [
        headers.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
        ...safeRows.map((r) => r.map((v) => `"${sanitizeCsvCell(v)}"`).join(','))
      ].join('\n');
    const link = document.createElement('a');
    link.setAttribute('href', encodeURI(csvContent));
    link.setAttribute('download', `Slip_Honor_Guru_${selectedPeriode.replace(/\s+/g, '_')}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowToast(`Rekap honor guru ${selectedPeriode} berhasil diunduh (.csv)!`);
  };

  // ==================== RENDER PRINT PREVIEW MODE ====================
  if (printMode !== null) {
    // Pasangkan batch slips 2 per halaman A4
    const batchPairs: HonorSlipItem[][] = [];
    for (let i = 0; i < filteredItems.length; i += 2) {
      batchPairs.push(filteredItems.slice(i, i + 2));
    }

    return (
      <div className="space-y-4">
        {/* Top Action Bar saat Preview Cetak (Disembunyikan saat print) */}
        <div className="no-print print:hidden p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPrintMode(null)}
              className="px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-base">arrow_back</span>
              <span>Kembali ke Daftar</span>
            </button>

            <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setPrintMode('single')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  printMode === 'single' ? 'bg-primary text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Slip Individu
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('batch')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  printMode === 'batch' ? 'bg-primary text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Semua Slip ({filteredItems.length})
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('rekap')}
                className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                  printMode === 'rekap' ? 'bg-primary text-white shadow-xs' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Daftar Rekap &amp; TTD
              </button>
            </div>

            {printMode === 'single' && honorItems.length > 0 && (
              <select
                value={activeSingleItem?.gtk.id || ''}
                onChange={(e) => setActiveSlipGtkId(e.target.value)}
                className="px-3 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                {honorItems.map((i) => (
                  <option key={i.gtk.id} value={i.gtk.id}>
                    {i.gtk.nama} ({formatRupiah(i.honorBersih)})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <SignatureFormatSelector
              value={sigMode}
              onChange={setSigMode}
              allowedModes={['bendahara_kepsek', 'bendahara_only', 'kepsek_only']}
              compact
            />

            <button
              type="button"
              onClick={() => window.print()}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer shrink-0"
            >
              <span className="material-symbols-outlined text-base">print</span>
              <span>Cetak / Simpan PDF (A4)</span>
            </button>
          </div>
        </div>

        {/* Printable Sheet Container */}
        <div id="printable-slip-honor" className="bg-white text-slate-900 rounded-2xl border border-surface-container shadow-md p-6 print:shadow-none print:border-none print:p-0">
          {/* MODE 1: SINGLE SLIP */}
          {printMode === 'single' && activeSingleItem && (
            <div className="max-w-3xl mx-auto">
              <SlipHonorCard
                item={activeSingleItem}
                schoolInfo={schoolInfo}
                tarif={tarif}
                tanggalCetak={tanggalCetak}
                sigMode={sigMode}
              />
            </div>
          )}

          {/* MODE 2: BATCH SLIPS (2 PER HALAMAN A4 DENGAN GARIS POTONG) */}
          {printMode === 'batch' && (
            <div className="space-y-4 print:space-y-0">
              {filteredItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  Tidak ada data guru yang sesuai filter untuk dicetak.
                </div>
              ) : (
                batchPairs.map((pair, pageIdx) => {
                  const isLastPage = pageIdx === batchPairs.length - 1;
                  return (
                    <div
                      key={pageIdx}
                      className={`space-y-3 print:space-y-2 ${!isLastPage ? 'slip-page-break pb-6 border-b-4 border-slate-200 print:pb-0 print:border-none' : ''}`}
                    >
                      <SlipHonorCard
                        item={pair[0]}
                        schoolInfo={schoolInfo}
                        tarif={tarif}
                        tanggalCetak={tanggalCetak}
                        compact
                        sigMode={sigMode}
                      />

                      {pair[1] && (
                        <>
                          <div className="flex items-center gap-2 text-[9.5px] text-slate-500 font-mono py-0.5">
                            <span className="material-symbols-outlined text-xs">content_cut</span>
                            <div className="flex-1 border-b border-dashed border-slate-400"></div>
                            <span>GUNTING DI SINI</span>
                            <div className="flex-1 border-b border-dashed border-slate-400"></div>
                          </div>
                          <SlipHonorCard
                            item={pair[1]}
                            schoolInfo={schoolInfo}
                            tarif={tarif}
                            tanggalCetak={tanggalCetak}
                            compact
                            sigMode={sigMode}
                          />
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* MODE 3: REKAP DAFTAR PENERIMAAN & TANDA TANGAN A4 */}
          {printMode === 'rekap' && (
            <div className="space-y-3 text-xs">
              <KopSuratSlip schoolInfo={schoolInfo} />

              <div className="text-center space-y-0.5 mb-2">
                <h3 className="text-sm font-black uppercase tracking-wide text-slate-950 underline">
                  DAFTAR PENERIMAAN HONORARIUM PENDIDIK &amp; TENAGA KEPENDIDIKAN
                </h3>
                <p className="text-[11px] font-bold text-slate-700">
                  PERIODE BULAN: {selectedPeriode.toUpperCase()} • TAHUN AJARAN {schoolInfo?.academicYear || '2026/2027'}
                </p>
              </div>

              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full text-left border-collapse border border-slate-800 text-[11px] print:text-[7.5pt]">
                  <thead>
                    <tr className="bg-slate-100 font-bold text-slate-900 border-b-2 border-slate-800 text-center">
                      <th className="border border-slate-700 py-2 px-1.5 w-8">No</th>
                      <th className="border border-slate-700 py-2 px-2 text-left">Nama PTK / NIP-NUPTK</th>
                      <th className="border border-slate-700 py-2 px-2 text-left">Jabatan / Tugas</th>
                      <th className="border border-slate-700 py-2 px-1.5">JTM</th>
                      <th className="border border-slate-700 py-2 px-1.5">Hadir</th>
                      <th className="border border-slate-700 py-2 px-2 text-right">Bruto</th>
                      <th className="border border-slate-700 py-2 px-2 text-right">Potongan</th>
                      <th className="border border-slate-700 py-2 px-2 text-right">Diterima Bersih</th>
                      <th className="border border-slate-700 py-2 px-2 w-32">Tanda Tangan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((i, idx) => (
                      <tr key={i.gtk.id} className="border-b border-slate-400">
                        <td className="border border-slate-700 py-2 px-1.5 text-center font-mono font-bold">{idx + 1}</td>
                        <td className="border border-slate-700 py-2 px-2">
                          <div className="font-bold text-slate-900">{i.gtk.nama}</div>
                          <div className="text-[9.5px] text-slate-600 font-mono">
                            {i.gtk.nipNuptk || '-'} • {i.gtk.statusKepegawaian}
                          </div>
                        </td>
                        <td className="border border-slate-700 py-2 px-2 text-slate-700">
                          {i.gtk.jenisPtk} {i.tunjanganJabatan > 0 ? `+ ${i.jabatanLabel.replace('Tunjangan ', '')}` : ''}
                        </td>
                        <td className="border border-slate-700 py-2 px-1.5 text-center font-mono">{i.jtmDibayar} JP</td>
                        <td className="border border-slate-700 py-2 px-1.5 text-center font-mono">{i.jumlahHadir} hr</td>
                        <td className="border border-slate-700 py-2 px-2 text-right font-mono">{i.totalPenerimaan.toLocaleString('id-ID')}</td>
                        <td className="border border-slate-700 py-2 px-2 text-right font-mono text-rose-700">
                          {i.totalPotongan > 0 ? (
                            <div>
                              <div>{i.totalPotongan.toLocaleString('id-ID')}</div>
                              {(i.potonganDansos > 0 || i.potonganBaju > 0) && (
                                <div className="text-[8px] font-sans text-slate-500 leading-tight">
                                  {i.potonganDansos > 0 ? `Dansos ${(i.potonganDansos).toLocaleString('id-ID')}` : ''}
                                  {i.potonganDansos > 0 && i.potonganBaju > 0 ? ' • ' : ''}
                                  {i.potonganBaju > 0 ? `Baju ${(i.potonganBaju).toLocaleString('id-ID')}` : ''}
                                </div>
                              )}
                            </div>
                          ) : '-'}
                        </td>
                        <td className="border border-slate-700 py-2 px-2 text-right font-mono font-black text-slate-950">
                          Rp {i.honorBersih.toLocaleString('id-ID')}
                        </td>
                        <td className="border border-slate-700 py-2 px-2 font-mono text-[10px] text-slate-500">
                          <div className={idx % 2 === 0 ? 'text-left' : 'text-right pr-2'}>
                            {idx + 1}. ............
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-200 font-black text-slate-950 border-t-2 border-slate-900">
                      <td colSpan={5} className="border border-slate-700 py-2 px-3 text-right uppercase">
                        TOTAL PENGELUARAN HONORARIUM ({filteredItems.length} PTK)
                      </td>
                      <td className="border border-slate-700 py-2 px-2 text-right font-mono">
                        {filteredItems.reduce((a, b) => a + b.totalPenerimaan, 0).toLocaleString('id-ID')}
                      </td>
                      <td className="border border-slate-700 py-2 px-2 text-right font-mono text-rose-700">
                        {filteredItems.reduce((a, b) => a + b.totalPotongan, 0).toLocaleString('id-ID')}
                      </td>
                      <td className="border border-slate-700 py-2 px-2 text-right font-mono text-sm">
                        {formatRupiah(filteredItems.reduce((a, b) => a + b.honorBersih, 0))}
                      </td>
                      <td className="border border-slate-700"></td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <DocumentSignatureBlock
                mode={sigMode}
                schoolInfo={schoolInfo}
                honorSettings={tarif}
                dateText={tanggalCetak}
                className="slip-signatures"
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== RENDER MANAGEMENT TABLE VIEW ====================
  return (
    <div className="flex flex-col gap-5">
      {/* 1. SUMMARY METRIC CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Penerima Honor GTK</span>
            <div className="w-8 h-8 rounded-xl bg-blue-500/10 text-blue-600 dark:text-sky-300 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">badge</span>
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100">{metrics.totalGtk} PTK</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Terhubung realtime ke Data Master GTK
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Total Honor Bersih</span>
            <div className="w-8 h-8 rounded-xl bg-primary/10 text-primary dark:text-sky-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">account_balance</span>
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-slate-900 dark:text-slate-100">
              {formatRupiah(metrics.totalBersih)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Periode <b>{selectedPeriode}</b>
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Sudah Diserahkan</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">check_circle</span>
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
              {formatRupiah(metrics.totalTerbayar)}
            </div>
            <div className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold mt-1">
              {metrics.paidCount} dari {metrics.totalGtk} GTK Sudah Dibayar
            </div>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">Belum Diserahkan</span>
            <div className="w-8 h-8 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <span className="material-symbols-outlined text-lg">pending_actions</span>
            </div>
          </div>
          <div className="mt-2">
            <div className="text-2xl font-black text-amber-600 dark:text-amber-400">
              {formatRupiah(metrics.totalBelumBayar)}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Tarif: Rp {tarif.honorPerJtm.toLocaleString('id-ID')}/JP • Rp {tarif.transportPerHadir.toLocaleString('id-ID')}/hr
            </div>
          </div>
        </div>
      </div>

      {/* 2. MAIN TABLE CARD */}
      <div className="p-5 rounded-2xl bg-surface-container-lowest dark:bg-slate-900 border border-surface-container/80 dark:border-slate-800 shadow-xs space-y-4">
        {/* Row 1: Action Buttons & Info */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-200/80 dark:border-slate-800">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <span className="material-symbols-outlined text-primary dark:text-sky-400">request_quote</span>
              <span>Daftar &amp; Cetak Slip Honorarium Guru / PTK</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Perhitungan otomatis berbasis JTM Mengajar &amp; Tugas Tambahan Permendikdasmen No. 11/2025.
            </p>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => {
                setDraftTarif({
                  ...tarif,
                  namaBendahara: bendaharaIdentity.isDefaultPlaceholder ? '' : bendaharaIdentity.name,
                  nipBendahara: bendaharaIdentity.nip
                });
                setIsTarifModalOpen(true);
              }}
              className="px-3 py-1.5 rounded-xl bg-surface-container-low dark:bg-slate-800 hover:bg-surface-container dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-primary dark:text-sky-400">tune</span>
              <span>Atur Tarif &amp; Bendahara</span>
            </button>

            {honorItems.length > 0 && metrics.paidCount < honorItems.length && (
              <button
                type="button"
                onClick={handleMarkAllPaid}
                className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-sm">done_all</span>
                <span>Tandai Semua Dibayar</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm text-emerald-600">download</span>
              <span>Ekspor CSV</span>
            </button>

            <button
              type="button"
              onClick={() => setPrintMode('rekap')}
              disabled={filteredItems.length === 0}
              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">fact_check</span>
              <span>Cetak Rekap A4</span>
            </button>

            <button
              type="button"
              onClick={() => setPrintMode('batch')}
              disabled={filteredItems.length === 0}
              className="px-3.5 py-1.5 rounded-xl bg-primary hover:bg-primary-container text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-sm">print</span>
              <span>Cetak Semua Slip ({filteredItems.length})</span>
            </button>
          </div>
        </div>

        {/* Row 2: Search & Filter */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex-1 relative min-w-[200px]">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-base">search</span>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama guru, NIP/NUPTK, atau mata pelajaran..."
              className="w-full pl-9 pr-4 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap text-xs">
            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-semibold">Periode:</span>
              <select
                value={selectedPeriode}
                onChange={(e) => setSelectedPeriode(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200"
              >
                {PERIODE_BULAN_OPTIONS.map((bln) => (
                  <option key={bln} value={bln}>{bln}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">Status GTK:</span>
              <select
                value={filterKepegawaian}
                onChange={(e) => setFilterKepegawaian(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="Semua">Semua Status</option>
                <option value="GTY">GTY</option>
                <option value="Honor Sekolah">Honor Sekolah</option>
                <option value="PNS">PNS</option>
                <option value="PPPK">PPPK</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <span className="text-slate-500 font-medium">Pembayaran:</span>
              <select
                value={filterBayar}
                onChange={(e) => setFilterBayar(e.target.value)}
                className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs text-slate-800 dark:text-slate-200"
              >
                <option value="Semua">Semua</option>
                <option value="Sudah Dibayar">Sudah Dibayar</option>
                <option value="Belum Dibayar">Belum Dibayar</option>
              </select>
            </div>
          </div>
        </div>

        {/* Table */}
        {gtkList.length === 0 ? (
          <div className="p-10 rounded-2xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
            <span className="material-symbols-outlined text-4xl text-slate-400">person_off</span>
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">Data GTK / Guru Belum Tersedia</h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Silakan tambahkan data Pendidik dan Tenaga Kependidikan di menu <b>Data Master &rarr; Data GTK</b> agar sistem otomatis menghitung slip honorarium.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-200 font-bold border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-3 text-center w-10">No</th>
                  <th className="py-3 px-3">Nama Guru / PTK</th>
                  <th className="py-3 px-3">JTM &amp; Tugas Tambahan</th>
                  <th className="py-3 px-3 text-center">Hadir</th>
                  <th className="py-3 px-3 text-right">Bruto</th>
                  <th className="py-3 px-3 text-right">Potongan</th>
                  <th className="py-3 px-3 text-right">Honor Bersih (THP)</th>
                  <th className="py-3 px-3 text-center">Status Bayar</th>
                  <th className="py-3 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                {filteredItems.map((item, idx) => (
                  <tr key={item.gtk.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                    <td className="py-3 px-3 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <div className="font-bold text-slate-900 dark:text-slate-100">{item.gtk.nama}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="font-mono">{item.gtk.nipNuptk || '-'}</span>
                        <span>•</span>
                        <span className="px-1.5 py-0.2 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-sky-300 font-semibold text-[10px]">
                          {item.gtk.statusKepegawaian}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5 flex-wrap">
                        <span>{item.jtmDibayar} JP Mengajar</span>
                        {item.jtmDibayar !== (Number(item.gtk.jtmTatapMuka) || 0) && (
                          <span
                            className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                            title="Jam khusus Slip Honor ini berbeda dengan JTM Data Master GTK"
                          >
                            Data GTK tetap {Number(item.gtk.jtmTatapMuka) || 0} JP
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                        {item.gtk.tugasTambahan && !item.gtk.tugasTambahan.startsWith('Tidak Ada')
                          ? item.gtk.tugasTambahan
                          : item.gtk.mapelUtama}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-center font-mono font-semibold text-slate-700 dark:text-slate-300">
                      {item.jumlahHadir} hr
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatRupiah(item.totalPenerimaan)}
                    </td>
                    <td className="py-3 px-3 text-right font-mono text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      {item.totalPotongan > 0 ? (
                        <div>
                          <div>- {formatRupiah(item.totalPotongan)}</div>
                          {(item.potonganDansos > 0 || item.potonganBaju > 0) && (
                            <div className="text-[10px] font-sans text-rose-500/80 dark:text-rose-300/80">
                              {[
                                item.potonganDansos > 0 ? `Dansos ${item.potonganDansos.toLocaleString('id-ID')}` : '',
                                item.potonganBaju > 0 ? `Baju ${item.potonganBaju.toLocaleString('id-ID')}` : ''
                              ].filter(Boolean).join(' • ')}
                            </div>
                          )}
                        </div>
                      ) : '-'}
                    </td>
                    <td className="py-3 px-3 text-right font-mono font-black text-emerald-700 dark:text-emerald-400 whitespace-nowrap text-sm">
                      {formatRupiah(item.honorBersih)}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => handleTogglePaidStatus(item)}
                        title="Klik untuk ubah status pembayaran"
                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all cursor-pointer ${
                          item.statusBayar === 'Sudah Dibayar'
                            ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border-amber-300'
                        }`}
                      >
                        {item.statusBayar}
                      </button>
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditGuru(item)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-primary dark:text-sky-400 cursor-pointer"
                          title="Ubah Rincian JTM / Bonus / Potongan"
                        >
                          <span className="material-symbols-outlined text-base">edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSlipGtkId(item.gtk.id);
                            setPrintMode('single');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-primary hover:bg-primary-container text-white text-[11px] font-bold flex items-center gap-1 shadow-2xs cursor-pointer"
                          title="Preview & Cetak Slip Honor Individu"
                        >
                          <span className="material-symbols-outlined text-sm">print</span>
                          <span>Cetak Slip</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* 3. MODAL: ATUR TARIF STANDAR & BENDAHARA */}
      {isTarifModalOpen && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIsTarifModalOpen(false)}
        >
          <div
            className="bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 rounded-3xl shadow-2xl max-w-2xl w-full p-6 space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                  Pengaturan Tarif Honorarium &amp; Identitas Bendahara
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Standar pengali untuk seluruh guru SMA NU Kaplongan. Tetap bisa disesuaikan per guru.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsTarifModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveTarifModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">Honor / JP (Rp)</label>
                    {draftTarif.honorPerJtm !== 51500 && (
                      <button
                        type="button"
                        onClick={() => setDraftTarif({ ...draftTarif, honorPerJtm: 51500 })}
                        className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        Pakai 51.500
                      </button>
                    )}
                  </div>
                  <RupiahInput
                    value={draftTarif.honorPerJtm}
                    onChange={(val) => setDraftTarif({ ...draftTarif, honorPerJtm: val })}
                    placeholder="51.500"
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Transport / Hadir (Rp)</label>
                  <RupiahInput
                    value={draftTarif.transportPerHadir}
                    onChange={(val) => setDraftTarif({ ...draftTarif, transportPerHadir: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Hari Hadir Default</label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={draftTarif.hariEfektifDefault}
                    onChange={(e) => setDraftTarif({ ...draftTarif, hariEfektifDefault: Number(e.target.value) })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Kepala Sekolah (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganKepsek}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganKepsek: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Waka (12 JP) (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganWaka}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganWaka: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Ka Lab/Perpus (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganKepalaLabPerpus}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganKepalaLabPerpus: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Wali Kelas (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganWaliKelas}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganWaliKelas: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Honor Pokok Tendik/OPS (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganOperator}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganOperator: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Yayasan GTY (Rp)</label>
                  <RupiahInput
                    value={draftTarif.tunjanganYayasanGty}
                    onChange={(val) => setDraftTarif({ ...draftTarif, tunjanganYayasanGty: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40 grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Potongan Dansos Default / Guru (Rp)</label>
                  <RupiahInput
                    value={draftTarif.potonganDansosDefault ?? 0}
                    onChange={(val) => setDraftTarif({ ...draftTarif, potonganDansosDefault: val })}
                    placeholder="0 (Opsional berlaku semua PTK)"
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 font-semibold"
                  />
                </div>
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Potongan Baju / Seragam Default (Rp)</label>
                  <RupiahInput
                    value={draftTarif.potonganBajuDefault ?? 0}
                    onChange={(val) => setDraftTarif({ ...draftTarif, potonganBajuDefault: val })}
                    placeholder="0 (Opsional atau atur per guru)"
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900 font-semibold"
                  />
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Nama Bendahara Penanda Tangan</label>
                  <input
                    type="text"
                    value={draftTarif.namaBendahara}
                    onChange={(e) => setDraftTarif({ ...draftTarif, namaBendahara: e.target.value })}
                    placeholder="Contoh: Hj. Siti Aminah, S.E"
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">NIP/NUPTK Bendahara</label>
                  <input
                    type="text"
                    value={draftTarif.nipBendahara}
                    onChange={(e) => setDraftTarif({ ...draftTarif, nipBendahara: e.target.value })}
                    placeholder="-"
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Tanggal Cetak Slip (Opsional)</label>
                  <input
                    type="text"
                    value={draftTarif.tanggalCetakDefault}
                    onChange={(e) => setDraftTarif({ ...draftTarif, tanggalCetakDefault: e.target.value })}
                    placeholder="Kosongkan = tanggal hari ini"
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsTarifModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Pengaturan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. MODAL: EDIT RINCIAN HONOR PER GURU */}
      {editingGtkItem && (
        <div
          className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setEditingGtkItem(null)}
        >
          <div
            className="bg-surface-container-lowest dark:bg-slate-900 border border-surface-container dark:border-slate-800 rounded-3xl shadow-2xl max-w-xl w-full p-6 space-y-4 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-slate-100">
                  Edit Rincian Honor ({selectedPeriode})
                </h3>
                <p className="text-xs font-bold text-primary dark:text-sky-400 mt-0.5">
                  {editingGtkItem.gtk.nama} • {editingGtkItem.gtk.statusKepegawaian}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingGtkItem(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleSaveEditGuru} className="space-y-3.5 text-xs">
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/50 flex items-start gap-2 text-[11px] text-sky-900 dark:text-sky-200">
                <span className="material-symbols-outlined text-sm text-sky-600 dark:text-sky-400 shrink-0 mt-0.5">info</span>
                <span>
                  Perubahan <b>Jumlah JP</b> di sini hanya berlaku untuk perhitungan <b>Slip Honor</b> periode ini dan <b>tidak mengubah jam JTM pada Data Master GTK</b>.
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <label className="font-bold text-slate-700 dark:text-slate-300">Jumlah JP (Slip Honor)</label>
                    {(draftOverride.jtmDibayar ?? 0) !== (Number(editingGtkItem.gtk.jtmTatapMuka) || 0) && (
                      <button
                        type="button"
                        onClick={() => setDraftOverride({ ...draftOverride, jtmDibayar: Number(editingGtkItem.gtk.jtmTatapMuka) || 0 })}
                        className="text-[10px] font-bold text-primary dark:text-sky-400 hover:underline cursor-pointer"
                      >
                        Reset ({Number(editingGtkItem.gtk.jtmTatapMuka) || 0} JP)
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={draftOverride.jtmDibayar ?? 0}
                    onChange={(e) => setDraftOverride({ ...draftOverride, jtmDibayar: Number(e.target.value) })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                  <div className="text-[10px] text-slate-500 mt-0.5">
                    Jam di Data Master GTK tetap: <b>{Number(editingGtkItem.gtk.jtmTatapMuka) || 0} JP</b>
                  </div>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Jumlah Kehadiran (Hari)</label>
                  <input
                    type="number"
                    min={0}
                    max={31}
                    value={draftOverride.jumlahHadir ?? 0}
                    onChange={(e) => setDraftOverride({ ...draftOverride, jumlahHadir: Number(e.target.value) })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Jabatan (Rp)</label>
                  <RupiahInput
                    value={draftOverride.tunjanganJabatan ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, tunjanganJabatan: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Tunj. Yayasan (Rp)</label>
                  <RupiahInput
                    value={draftOverride.tunjanganYayasan ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, tunjanganYayasan: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">Insentif / Panitia (Rp)</label>
                  <RupiahInput
                    value={draftOverride.tunjanganKinerjaBonus ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, tunjanganKinerjaBonus: val })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-rose-50/70 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800/40">
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Pot. Koperasi (Rp)</label>
                  <RupiahInput
                    value={draftOverride.potonganKoperasi ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, potonganKoperasi: val })}
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Pot. BPJS/Infaq (Rp)</label>
                  <RupiahInput
                    value={draftOverride.potonganBpjsLain ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, potonganBpjsLain: val })}
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Pot. Dansos (Rp)</label>
                  <RupiahInput
                    value={draftOverride.potonganDansos ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, potonganDansos: val })}
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Pot. Baju / Seragam (Rp)</label>
                  <RupiahInput
                    value={draftOverride.potonganBaju ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, potonganBaju: val })}
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="font-semibold text-rose-800 dark:text-rose-300 block mb-1">Pot. Absensi (Rp)</label>
                  <RupiahInput
                    value={draftOverride.potonganAbsensi ?? 0}
                    onChange={(val) => setDraftOverride({ ...draftOverride, potonganAbsensi: val })}
                    className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-800 bg-white dark:bg-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Metode Penyerahan</label>
                  <select
                    value={draftOverride.metodeBayar || 'Tunai Kas Sekolah'}
                    onChange={(e) => setDraftOverride({ ...draftOverride, metodeBayar: e.target.value as any })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  >
                    <option value="Tunai Kas Sekolah">Tunai Kas Sekolah</option>
                    <option value="Transfer Bank BNI">Transfer Bank BNI</option>
                    <option value="Transfer Bank BRI">Transfer Bank BRI</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Status Pembayaran</label>
                  <select
                    value={draftOverride.statusBayar || 'Belum Dibayar'}
                    onChange={(e) => setDraftOverride({ ...draftOverride, statusBayar: e.target.value as any })}
                    className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 font-bold"
                  >
                    <option value="Belum Dibayar">Belum Dibayar</option>
                    <option value="Sudah Dibayar">Sudah Dibayar</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">Catatan (Ditampilkan di Slip)</label>
                <input
                  type="text"
                  value={draftOverride.catatan || ''}
                  onChange={(e) => setDraftOverride({ ...draftOverride, catatan: e.target.value })}
                  placeholder="Misal: Termasuk honor panitia ABM & TKA"
                  className="w-full p-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>

              {(() => {
                const preview = computeSingleHonorTotals(editingGtkItem.gtk, tarif, draftOverride);
                return (
                  <div className="p-3 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-600 dark:text-slate-400">Bruto ({preview.jtmDibayar} JP × Rp {tarif.honorPerJtm.toLocaleString('id-ID')}): </span>
                      <b className="font-mono text-slate-900 dark:text-slate-100">{formatRupiah(preview.totalPenerimaan)}</b>
                    </div>
                    <div>
                      <span className="text-rose-700 dark:text-rose-300">Potongan: </span>
                      <b className="font-mono text-rose-700 dark:text-rose-300">- {formatRupiah(preview.totalPotongan)}</b>
                    </div>
                    <div>
                      <span className="text-emerald-800 dark:text-emerald-300 font-bold">Bersih: </span>
                      <b className="font-mono text-emerald-800 dark:text-emerald-300 text-xs">{formatRupiah(preview.honorBersih)}</b>
                    </div>
                  </div>
                );
              })()}

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingGtkItem(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-primary hover:bg-primary-container text-white font-bold shadow-sm cursor-pointer"
                >
                  Simpan Perubahan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
