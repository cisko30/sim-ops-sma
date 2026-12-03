import React from 'react';
import { SchoolInfo } from '../../types';
import { HonorTarifSettings, resolveBendaharaIdentity } from '../../types/finance';

export type SignatureFormatMode =
  | 'kepsek_only'
  | 'bendahara_only'
  | 'ops_kepsek'
  | 'humas_kepsek'
  | 'bendahara_kepsek'
  | 'walikelas_bendahara'
  | 'kepsek_walikelas_bendahara'
  | 'ops_bendahara_kepsek';

export interface SignatureOptionMeta {
  id: SignatureFormatMode;
  shortLabel: string;
  label: string;
  description: string;
}

export const SIGNATURE_FORMAT_OPTIONS: SignatureOptionMeta[] = [
  {
    id: 'kepsek_only',
    shortLabel: 'Kepsek Saja',
    label: 'Kepala Sekolah Saja',
    description: 'Surat Keputusan (SK), Surat Tugas, Keterangan Resmi, dan Pengesahan Tunggal Kepala Sekolah'
  },
  {
    id: 'bendahara_only',
    shortLabel: 'Bendahara Saja',
    label: 'Bendahara Sekolah Saja',
    description: 'Kwitansi pembayaran kasir, tanda terima kas, atau catatan keuangan internal'
  },
  {
    id: 'ops_kepsek',
    shortLabel: 'OPS + Kepsek',
    label: 'Operator (OPS) & Kepala Sekolah',
    description: 'Laporan Jurnal Harian OPS, Simulasi AI Kurikulum, dan Surat Kuasa Kolektif'
  },
  {
    id: 'humas_kepsek',
    shortLabel: 'Humas + Kepsek',
    label: 'Wakasek Humas & Kepala Sekolah',
    description: 'Surat Edaran/Undangan Eksternal, Buku Tamu, Publikasi, dan Jurnal Kerja Humas'
  },
  {
    id: 'bendahara_kepsek',
    shortLabel: 'Kepsek + Bendahara',
    label: 'Kepala Sekolah & Bendahara',
    description: 'Buku Kas Umum (BKU), Rekap Honorarium, Jurnal Bendahara, dan Surat Tagihan Resmi'
  },
  {
    id: 'walikelas_bendahara',
    shortLabel: 'Wali Kelas + Bendahara',
    label: 'Wali Kelas & Bendahara Sekolah',
    description: 'Monitoring tunggakan atau rekap administrasi kelas tanpa pengesahan Kepsek'
  },
  {
    id: 'kepsek_walikelas_bendahara',
    shortLabel: 'Kepsek + Wali + Bendahara',
    label: '3 Pejabat (Kepsek, Wali Kelas, Bendahara)',
    description: 'Buku Ledger Keuangan Sekolah per Rombel lengkap'
  },
  {
    id: 'ops_bendahara_kepsek',
    shortLabel: 'OPS + Bendahara + Kepsek',
    label: '3 Pejabat (OPS, Bendahara, Kepala Sekolah)',
    description: 'Laporan terpadu antara operator data, keuangan sekolah, dan Kepala Sekolah'
  }
];

interface SignatureFormatSelectorProps {
  value: SignatureFormatMode;
  onChange: (mode: SignatureFormatMode) => void;
  allowedModes?: SignatureFormatMode[];
  compact?: boolean;
}

export const SignatureFormatSelector: React.FC<SignatureFormatSelectorProps> = ({
  value,
  onChange,
  allowedModes,
  compact = false
}) => {
  const options = allowedModes
    ? SIGNATURE_FORMAT_OPTIONS.filter((o) => allowedModes.includes(o.id))
    : SIGNATURE_FORMAT_OPTIONS;

  return (
    <div className="no-print print:hidden flex items-center gap-1.5 flex-wrap max-w-full">
      <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 shrink-0">
        <span className="material-symbols-outlined text-sm text-primary dark:text-sky-400">draw</span>
        <span>Format TTD:</span>
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as SignatureFormatMode)}
        className={`rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 font-bold text-slate-800 dark:text-slate-100 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 ${
          compact ? 'px-2.5 py-1.5 text-[11px] max-w-[205px]' : 'px-3 py-2 text-xs'
        }`}
        title="Sesuaikan pejabat penanda tangan pada berkas/surat ini"
      >
        {options.map((opt) => (
          <option key={opt.id} value={opt.id}>
            {compact ? opt.shortLabel : opt.label}
          </option>
        ))}
      </select>
    </div>
  );
};

interface DocumentSignatureBlockProps {
  mode: SignatureFormatMode;
  schoolInfo?: SchoolInfo;
  honorSettings?: HonorTarifSettings;
  dateText?: string;
  cityName?: string;
  waliKelasLabel?: string;
  waliKelasName?: string;
  waliKelasSub?: string;
  operatorRoleLabel?: string;
  humasName?: string;
  humasNip?: string;
  compact?: boolean;
  className?: string;
}

export const DocumentSignatureBlock: React.FC<DocumentSignatureBlockProps> = ({
  mode,
  schoolInfo,
  honorSettings,
  dateText,
  cityName = 'Kaplongan',
  waliKelasLabel = 'Wali Kelas',
  waliKelasName = 'Wali Kelas Bina',
  waliKelasSub = 'Guru Wali Kelas',
  operatorRoleLabel,
  humasName,
  humasNip,
  compact = false,
  className = ''
}) => {
  const principalName = schoolInfo?.principalName || 'Drs. H. Toufik Zaenal Mustofa, M.Pd.I';
  const principalNip = schoolInfo?.principalNip || '-';
  const principalTitle =
    schoolInfo?.principalTitle || `Kepala ${schoolInfo?.schoolName || 'SMA NU Kaplongan'}`;

  const operatorName = schoolInfo?.operatorName || 'Bagas Pratama, S.Kom';
  const operatorNip = schoolInfo?.operatorNip || '-';
  const operatorTitle = operatorRoleLabel || 'Operator Sekolah (OPS)';

  const bendahara = resolveBendaharaIdentity(honorSettings, schoolInfo);

  const resolvedDate =
    dateText ||
    honorSettings?.tanggalCetakDefault?.trim() ||
    new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });

  const gapHeight = compact ? 'h-12' : 'h-16 print:h-16';
  const textSize = compact ? 'text-[10px]' : 'text-xs';

  const renderPerson = (
    topLine: string,
    roleLine: string,
    name: string,
    subLine: string
  ) => (
    <div className="flex flex-col items-center text-center">
      <div className={`${compact ? 'min-h-[2.2rem]' : 'min-h-[2.5rem]'} flex flex-col justify-end items-center`}>
        <p className="text-black leading-tight">{topLine}</p>
        <p className="font-bold text-black leading-tight">{roleLine}</p>
      </div>
      <div className={`${gapHeight} my-1`} />
      <div className="flex flex-col items-center">
        <p className="font-black underline uppercase text-black leading-tight">{name}</p>
        <p className="text-[10px] text-slate-700 mt-0.5 leading-tight">{subLine}</p>
      </div>
    </div>
  );

  // 1 Kolom Rata Kanan (Standar Kedinasan Tunggal)
  if (mode === 'kepsek_only') {
    return (
      <div
        className={`doc-signature-block flex justify-end pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        <div className="w-64">
          {renderPerson(
            `${cityName}, ${resolvedDate}`,
            principalTitle,
            principalName,
            `NIP/NUPTK. ${principalNip || '-'}`
          )}
        </div>
      </div>
    );
  }

  if (mode === 'bendahara_only') {
    return (
      <div
        className={`doc-signature-block flex justify-end pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        <div className="w-64">
          {renderPerson(
            `${cityName}, ${resolvedDate}`,
            'Bendahara Sekolah',
            bendahara.name,
            `NIP/NUPTK. ${bendahara.nip || '-'}`
          )}
        </div>
      </div>
    );
  }

  // 2 Kolom
  if (mode === 'ops_kepsek') {
    return (
      <div
        className={`doc-signature-block grid grid-cols-2 gap-8 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {renderPerson(
          'Petugas Pelaksana,',
          operatorTitle,
          operatorName,
          `NIP/NUPTK. ${operatorNip || '-'}`
        )}
        {renderPerson(
          `${cityName}, ${resolvedDate} • Mengetahui & Mengesahkan,`,
          principalTitle,
          principalName,
          `NIP/NUPTK. ${principalNip || '-'}`
        )}
      </div>
    );
  }

  if (mode === 'humas_kepsek') {
    return (
      <div
        className={`doc-signature-block grid grid-cols-2 gap-8 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {renderPerson(
          'Wakil Kepala Sekolah,',
          'Bidang Kehumasan (Humas)',
          humasName?.trim() || schoolInfo?.humasName?.trim() || 'Wakasek Bidang Humas',
          `NIP/NUPTK. ${humasNip?.trim() || schoolInfo?.humasNip?.trim() || '-'}`
        )}
        {renderPerson(
          `${cityName}, ${resolvedDate} • Mengetahui & Mengesahkan,`,
          principalTitle,
          principalName,
          `NIP/NUPTK. ${principalNip || '-'}`
        )}
      </div>
    );
  }

  if (mode === 'bendahara_kepsek') {
    return (
      <div
        className={`doc-signature-block grid grid-cols-2 gap-8 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {renderPerson(
          'Mengetahui & Mengesahkan,',
          principalTitle,
          principalName,
          `NIP/NUPTK. ${principalNip || '-'}`
        )}
        {renderPerson(
          `${cityName}, ${resolvedDate}`,
          'Bendahara Sekolah',
          bendahara.name,
          `NIP/NUPTK. ${bendahara.nip || '-'}`
        )}
      </div>
    );
  }

  if (mode === 'walikelas_bendahara') {
    return (
      <div
        className={`doc-signature-block grid grid-cols-2 gap-8 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {renderPerson(
          'Mengetahui,',
          waliKelasLabel,
          waliKelasName,
          waliKelasSub
        )}
        {renderPerson(
          `${cityName}, ${resolvedDate}`,
          'Bendahara Sekolah',
          bendahara.name,
          `NIP/NUPTK. ${bendahara.nip || '-'}`
        )}
      </div>
    );
  }

  // 3 Kolom: Kepsek + Wali Kelas + Bendahara
  if (mode === 'kepsek_walikelas_bendahara') {
    return (
      <div
        className={`doc-signature-block grid grid-cols-3 gap-4 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
        style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
      >
        {renderPerson(
          'Mengetahui,',
          principalTitle,
          principalName,
          `NIP. ${principalNip || '-'}`
        )}
        {renderPerson(
          'Mengetahui,',
          waliKelasLabel,
          waliKelasName,
          waliKelasSub
        )}
        {renderPerson(
          `${cityName}, ${resolvedDate}`,
          'Bendahara Sekolah',
          bendahara.name,
          `NIP. ${bendahara.nip || '-'}`
        )}
      </div>
    );
  }

  // 3 Kolom: OPS + Bendahara + Kepsek
  return (
    <div
      className={`doc-signature-block grid grid-cols-3 gap-4 pt-5 mt-5 border-t border-slate-400 break-inside-avoid ${textSize} ${className}`}
      style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}
    >
      {renderPerson(
        'Petugas Pelaksana,',
        operatorTitle,
        operatorName,
        `NIP. ${operatorNip || '-'}`
      )}
      {renderPerson(
        'Verifikasi Keuangan,',
        'Bendahara Sekolah',
        bendahara.name,
        `NIP. ${bendahara.nip || '-'}`
      )}
      {renderPerson(
        `${cityName}, ${resolvedDate} • Mengesahkan,`,
        principalTitle,
        principalName,
        `NIP. ${principalNip || '-'}`
      )}
    </div>
  );
};
