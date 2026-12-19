import React, { useState } from 'react';
import {
  GTKItem,
  SiswaItem,
  isDateLikeText,
  isFooterRowName,
  isReligionText,
  normalizeStatusKepegawaian
} from '../../../data/modulesData';

interface BulkImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  type: 'gtk' | 'siswa';
  onImportGtk: (items: GTKItem[], replace: boolean) => void;
  onImportSiswa: (items: SiswaItem[], replace: boolean) => void;
}

export const BulkImportModal: React.FC<BulkImportModalProps> = ({
  isOpen,
  onClose,
  type,
  onImportGtk,
  onImportSiswa
}) => {
  const [inputText, setInputText] = useState('');
  const [importMode, setImportMode] = useState<'append' | 'replace'>('append');
  const [parsedRows, setParsedRows] = useState<any[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  if (!isOpen) return null;

  const isGtk = type === 'gtk';

  // Sample templates
  const gtkTemplate = `Nama Lengkap\tNIP/NUPTK\tJenis PTK\tStatus Kepegawaian\tMapel Utama\tJTM\tTugas Tambahan\tSertifikasi\tNo HP
Drs. Ahmad Mansur, M.Pd\t198001152005011003\tGuru Mapel\tGTY\tFisika\t24\tTidak Ada\tSudah Sertifikasi\t081234567890
Nurul Hidayati, S.Pd\t198904122018022014\tGuru Mapel\tGTY\tKimia\t18\tWali Kelas (2 Jam)\tSudah Sertifikasi\t085712349876
Budi Santoso, S.Kom\t199503102022011005\tTenaga Kependidikan\tHonor Sekolah\tStaff TU\t0\tStaf Administrasi\tBelum\t089912344321`;

  const siswaTemplate = `Nama Siswa\tNISN\tNIPD\tRombel\tL/P\tStatus Dukcapil\tStatus PIP\tNominal PIP\tWali Kelas
Ahmad Maulana\t0089123401\t242510021\tX-1 (Fase E)\tL\tValid\tPenerima Aktif\t1800000\tSiti Nurhalizah, S.Pd
Fatimah Az-Zahra\t0089123402\t242510022\tX-1 (Fase E)\tP\tValid\tBukan Penerima\t0\tSiti Nurhalizah, S.Pd
Muhammad Ilham\t0089123403\t242510023\tXI-1 (Fase F)\tL\tValid\tNominasi\t1800000\tAhmad Fauzi, S.Pd, M.Si
Siti Rahmawati\t0089123404\t242510024\tXII-1 (Fase F)\tP\tResidu Dukcapil\tBukan Penerima\t0\tMoh. Ridwan, M.Pd`;

  const handleUseTemplate = () => {
    setInputText(isGtk ? gtkTemplate : siswaTemplate);
    parseInput(isGtk ? gtkTemplate : siswaTemplate);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setInputText(content);
      parseInput(content);
    };
    reader.readAsText(file);
  };

  const splitDelimitedLine = (line: string, delimiter: string): string[] => {
    if (delimiter !== ',') {
      return line.split(delimiter).map(c => c.trim().replace(/^"|"$/g, ''));
    }
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          current += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  };

  const parseInput = (text: string) => {
    setParseError(null);
    if (!text.trim()) {
      setParsedRows([]);
      return;
    }

    const lines = text.trim().split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) {
      setParsedRows([]);
      return;
    }

    // Determine delimiter (tab, semicolon, or comma)
    const firstLine = lines[0];
    let delimiter = '\t';
    if (firstLine.includes('\t')) delimiter = '\t';
    else if (firstLine.includes(';')) delimiter = ';';
    else if (firstLine.includes(',')) delimiter = ',';

    // Check if line 0 is a header row
    const headerCols = splitDelimitedLine(firstLine, delimiter).map(h => h.toLowerCase());
    const hasHeader = headerCols.some(h =>
      h.includes('nama') || h.includes('nip') || h.includes('nisn') || h === 'no' || h === 'jk'
    );
    const dataLines = hasHeader ? lines.slice(1) : lines;

    if (dataLines.length === 0) {
      setParsedRows([]);
      setParseError('Data kosong atau hanya berisi baris header.');
      return;
    }

    // Pemetaan kolom cerdas berdasarkan header jika ada header
    const findHeaderIdx = (matcher: (h: string) => boolean) => headerCols.findIndex(matcher);
    const colIdxMap = hasHeader ? {
      no: findHeaderIdx(h => h === 'no' || h === 'no.' || h === 'nomor'),
      nama: findHeaderIdx(h => h.includes('nama') && !h.includes('ayah') && !h.includes('ibu') && !h.includes('wali') && !h.includes('orang') && !h.includes('sekolah')),
      nisn: findHeaderIdx(h => h.includes('nisn')),
      nipd: findHeaderIdx(h => h.includes('nipd')),
      jk: findHeaderIdx(h => h === 'jk' || h === 'l/p' || h.includes('kelamin') || h.includes('gender')),
      rombel: findHeaderIdx(h => (h.includes('rombel') || h === 'kelas' || h.includes('kelas saat')) && !h.includes('wali')),
      nikStatus: findHeaderIdx(h => h.includes('dukcapil') || h.includes('verval')),
      pipStatus: findHeaderIdx(h => h.includes('pip') && !h.includes('nominal')),
      nominalPip: findHeaderIdx(h => h.includes('nominal') && h.includes('pip')),
      wali: findHeaderIdx(h => h.includes('wali kelas') || h === 'wali')
    } : null;

    const gtkColIdxMap = hasHeader ? {
      no: findHeaderIdx(h => h === 'no' || h === 'no.' || h === 'nomor'),
      nama: findHeaderIdx(h => h.includes('nama') && !h.includes('ayah') && !h.includes('ibu') && !h.includes('wali') && !h.includes('orang') && !h.includes('sekolah')),
      nip: findHeaderIdx(h => h.includes('nuptk') || h === 'nip' || h.includes('nip/') || h.includes('nip /') || h.includes('nik')),
      jk: findHeaderIdx(h => h === 'jk' || h === 'l/p' || h.includes('kelamin') || h.includes('gender')),
      jenisPtk: findHeaderIdx(h => h.includes('jenis ptk') || h === 'ptk' || h.includes('jabatan')),
      status: findHeaderIdx(h => h.includes('status kepegawaian') || h === 'status' || h.includes('kepegawaian')),
      mapel: findHeaderIdx(h => h.includes('mapel') || h.includes('mata pelajaran') || h.includes('bidang studi') || h.includes('pengampu')),
      jtm: findHeaderIdx(h => h === 'jtm' || h === 'jp' || h === 'jam' || h.includes('jtm') || h.includes('jam mengajar') || h.includes('tatap muka')),
      tugas: findHeaderIdx(h => h.includes('tugas tambahan')),
      sertifikasi: findHeaderIdx(h => h.includes('sertifikasi') || h.includes('serdik')),
      hp: findHeaderIdx(h => h.includes('telepon') || h.includes('telp') || h === 'hp' || h.includes('no hp') || h.includes('no. hp') || h.includes('whatsapp') || h === 'wa')
    } : null;

    const rows: any[] = [];
    const batchTs = Date.now();

    dataLines.forEach((line, index) => {
      const cols = splitDelimitedLine(line, delimiter);
      if (cols.length < 2) return; // Skip empty / malformed

      if (isGtk) {
        const useHeaderMap = Boolean(gtkColIdxMap && gtkColIdxMap.nama !== -1);
        const offset = /^\d{1,4}$/.test(cols[0]) && cols.length >= 3 ? 1 : 0;

        const rawNama = (useHeaderMap ? cols[gtkColIdxMap!.nama] : cols[offset]) || '';
        const cleanNama = rawNama.trim();
        if (!cleanNama || isFooterRowName(cleanNama)) return;

        const rawNip = ((useHeaderMap && gtkColIdxMap!.nip !== -1 ? cols[gtkColIdxMap!.nip] : (!useHeaderMap ? cols[offset + 1] : '')) || '').trim();
        if (/^\d+\s+orang$/i.test(rawNip)) return;

        const rawJenis = ((useHeaderMap && gtkColIdxMap!.jenisPtk !== -1 ? cols[gtkColIdxMap!.jenisPtk] : (!useHeaderMap ? cols[offset + 2] : '')) || '').trim();
        const jenisPtk = !rawJenis || /^[LP]$/i.test(rawJenis) ? 'Guru Mapel' : rawJenis;

        const rawStatus = ((useHeaderMap && gtkColIdxMap!.status !== -1 ? cols[gtkColIdxMap!.status] : (!useHeaderMap ? cols[offset + 3] : '')) || '').trim();
        const rawTugas = ((useHeaderMap && gtkColIdxMap!.tugas !== -1 ? cols[gtkColIdxMap!.tugas] : (!useHeaderMap ? cols[offset + 6] : '')) || '').trim();
        const statusFromTugas = normalizeStatusKepegawaian(rawTugas);
        const statusKepegawaian: GTKItem['statusKepegawaian'] =
          normalizeStatusKepegawaian(rawStatus) || statusFromTugas || 'GTY';
        const tugasTambahan = !rawTugas || statusFromTugas ? 'Tidak Ada' : rawTugas;

        const rawMapel = ((useHeaderMap && gtkColIdxMap!.mapel !== -1 ? cols[gtkColIdxMap!.mapel] : (!useHeaderMap ? cols[offset + 4] : '')) || '').trim();
        const mapel = !rawMapel || isDateLikeText(rawMapel) ? 'Belum Diatur' : rawMapel;

        const rawJtmStr = ((useHeaderMap && gtkColIdxMap!.jtm !== -1 ? cols[gtkColIdxMap!.jtm] : (!useHeaderMap ? cols[offset + 5] : '')) || '').trim();
        const parsedJtm = Number(rawJtmStr);
        const jtm = rawJtmStr !== '' && Number.isFinite(parsedJtm) && parsedJtm >= 0 && parsedJtm <= 60 ? parsedJtm : 0;

        const rawSert = ((useHeaderMap && gtkColIdxMap!.sertifikasi !== -1 ? cols[gtkColIdxMap!.sertifikasi] : (!useHeaderMap ? cols[offset + 7] : '')) || '').trim();
        const sertifikasi: GTKItem['sertifikasi'] = rawSert.toLowerCase().includes('sudah') || rawSert.toLowerCase() === 'ya'
          ? 'Sudah Sertifikasi'
          : 'Belum';

        const rawHp = ((useHeaderMap && gtkColIdxMap!.hp !== -1 ? cols[gtkColIdxMap!.hp] : (!useHeaderMap ? cols[offset + 8] : '')) || '').trim();
        const hp = !rawHp || isReligionText(rawHp) ? '-' : rawHp;
        const jtmTugasTambahan = tugasTambahan !== 'Tidak Ada' ? 2 : 0;
        const totalJtm = jtm + jtmTugasTambahan;

        const item: GTKItem = {
          id: `gtk-import-${batchTs}-${index}`,
          nama: cleanNama,
          nipNuptk: rawNip || '-',
          jenisPtk,
          statusKepegawaian,
          mapelUtama: mapel,
          kodeSertifikasi: sertifikasi === 'Sudah Sertifikasi' ? 'Bersertifikat' : '-',
          jpPerRombel: 3,
          jumlahRombel: Math.ceil(jtm / 3) || 1,
          rombelList: ['X-1'],
          jtmTatapMuka: jtm,
          jtmTugasTambahan,
          tugasTambahan,
          tugasTambahanId: 'import',
          totalJtm,
          statusInfoGtk: jenisPtk === 'Tenaga Kependidikan' || totalJtm >= 24 ? 'Valid' : 'Belum Valid',
          sertifikasi,
          telepon: hp
        };
        rows.push(item);
      } else {
        let nama = '';
        let nisn = '';
        let nipd = '';
        let rombel = 'X-1';
        let jk: 'L' | 'P' = 'L';
        let nikStatus: any = 'Valid';
        let pipStatus: any = 'Bukan Penerima';
        let nominal = 0;
        let wali = 'Wali Kelas';

        // Deteksi format Dapodik dengan kolom No urut di depan (mis. No | Nama | JK | NISN | ...)
        const looksLikeNoFirst =
          /^\d{1,4}$/.test(cols[0]) &&
          /[a-zA-Z]{2,}/.test(cols[1] || '') &&
          (/^[LP]$/i.test(cols[2] || '') || /^\d{9,10}$/.test(cols[3] || ''));

        if (colIdxMap && colIdxMap.nama !== -1) {
          nama = cols[colIdxMap.nama] || `Siswa ${index + 1}`;
          nisn = colIdxMap.nisn !== -1 && cols[colIdxMap.nisn] ? cols[colIdxMap.nisn] : `00${Math.floor(10000000 + Math.random() * 90000000)}`;
          nipd = colIdxMap.nipd !== -1 && cols[colIdxMap.nipd] ? cols[colIdxMap.nipd] : `2425${String(index + 1).padStart(5, '0')}`;
          rombel = colIdxMap.rombel !== -1 && cols[colIdxMap.rombel] ? cols[colIdxMap.rombel].replace(/\s*\(Fase\s+[EF]\)/gi, '').trim() : 'X-1';
          const rawJk = colIdxMap.jk !== -1 ? cols[colIdxMap.jk] : '';
          jk = rawJk && rawJk.toUpperCase().startsWith('P') ? 'P' : 'L';
          const rawNik = colIdxMap.nikStatus !== -1 ? cols[colIdxMap.nikStatus] : '';
          nikStatus = rawNik && rawNik.toLowerCase().includes('residu') ? 'Residu Dukcapil' : 'Valid';
          const rawPip = colIdxMap.pipStatus !== -1 ? cols[colIdxMap.pipStatus] : 'Bukan Penerima';
          pipStatus = rawPip.toLowerCase().includes('aktif') || rawPip.toLowerCase() === 'ya'
            ? 'Penerima Aktif'
            : rawPip.toLowerCase().includes('nominasi')
              ? 'Nominasi'
              : 'Bukan Penerima';
          nominal = colIdxMap.nominalPip !== -1 ? (Number(cols[colIdxMap.nominalPip]) || 0) : (pipStatus !== 'Bukan Penerima' ? 1800000 : 0);
          wali = colIdxMap.wali !== -1 && cols[colIdxMap.wali] ? cols[colIdxMap.wali] : 'Wali Kelas';
        } else if (looksLikeNoFirst) {
          // Format ekspor Dapodik tanpa header: [No, Nama, JK/NIPD, NISN, ...]
          nama = cols[1] || `Siswa ${index + 1}`;
          const col2 = (cols[2] || '').trim();
          const col3 = (cols[3] || '').trim();
          if (/^[LP]$/i.test(col2)) {
            jk = col2.toUpperCase() === 'P' ? 'P' : 'L';
            nisn = /^\d{8,12}$/.test(col3) ? col3 : `00${Math.floor(10000000 + Math.random() * 90000000)}`;
            nipd = `2425${String(index + 1).padStart(5, '0')}`;
          } else {
            nipd = col2 || `2425${String(index + 1).padStart(5, '0')}`;
            nisn = col3 || `00${Math.floor(10000000 + Math.random() * 90000000)}`;
          }
          const detectedRombel = cols.find(c => /^(XII|XI|X)[-\s]?\d{1,2}(\s*\(Fase\s+[EF]\))?$/i.test(c));
          rombel = detectedRombel ? detectedRombel.replace(/\s*\(Fase\s+[EF]\)/gi, '').trim() : 'X-1';
        } else {
          // Format standar template: [Nama, NISN, NIPD, Rombel, L/P, Status Dukcapil, Status PIP, Nominal PIP, Wali Kelas]
          nama = cols[0] || `Siswa ${index + 1}`;
          nisn = cols[1] || `00${Math.floor(10000000 + Math.random() * 90000000)}`;
          nipd = cols[2] || `2425${Math.floor(10000 + Math.random() * 90000)}`;
          rombel = (cols[3] || 'X-1').replace(/\s*\(Fase\s+[EF]\)/gi, '').trim();
          jk = (cols[4] && cols[4].toUpperCase().startsWith('P') ? 'P' : 'L') as 'L' | 'P';
          nikStatus = (cols[5] && cols[5].toLowerCase().includes('residu') ? 'Residu Dukcapil' : 'Valid') as any;
          const pipSt = cols[6] || 'Bukan Penerima';
          pipStatus = (pipSt.toLowerCase().includes('aktif') ? 'Penerima Aktif' : pipSt.toLowerCase().includes('nominasi') ? 'Nominasi' : 'Bukan Penerima') as any;
          nominal = Number(cols[7]) || (pipStatus !== 'Bukan Penerima' ? 1800000 : 0);
          wali = cols[8] || 'Wali Kelas';
        }

        if (!nama.trim() || isFooterRowName(nama)) return;

        const item: SiswaItem = {
          id: `sis-import-${batchTs}-${index}`,
          nama,
          nisn,
          nipd,
          rombel,
          jenisKelamin: jk,
          nikStatus,
          pipStatus,
          nominalPip: nominal,
          waliKelas: wali
        };
        rows.push(item);
      }
    });

    setParsedRows(rows);
  };

  const handleExecuteImport = () => {
    if (parsedRows.length === 0) {
      setParseError('Tidak ada baris data valid yang siap diimpor.');
      return;
    }

    const replace = importMode === 'replace';
    if (isGtk) {
      onImportGtk(parsedRows as GTKItem[], replace);
    } else {
      onImportSiswa(parsedRows as SiswaItem[], replace);
    }
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-fade-in">
      <div 
        className="w-full max-w-4xl bg-surface rounded-2xl border border-surface-container shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 bg-surface-container-low border-b border-surface-container flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
              <span className="material-symbols-outlined text-2xl">upload_file</span>
            </div>
            <div>
              <h3 className="font-bold text-base text-primary">
                Import Banyak Data {isGtk ? 'GTK / Pendidik' : 'Peserta Didik (Siswa)'}
              </h3>
              <p className="text-xs text-on-surface-variant">
                Mendukung unggah file (.CSV / .TXT) atau Tempel Langsung (Copy-Paste) dari Excel &amp; Dapodik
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

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4">
          {/* Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-surface-container-low border border-surface-container">
            <div className="flex items-center gap-2">
              <label className="px-3.5 py-1.5 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container cursor-pointer flex items-center gap-1.5 shadow-xs">
                <span className="material-symbols-outlined text-base">file_upload</span>
                <span>Pilih File CSV / TXT</span>
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={handleUseTemplate}
                className="px-3 py-1.5 rounded-xl bg-surface text-primary border border-surface-container text-xs font-semibold hover:bg-surface-container flex items-center gap-1"
              >
                <span className="material-symbols-outlined text-sm">assignment</span>
                <span>Muat Format Contoh</span>
              </button>
            </div>

            <div className="flex items-center gap-3 text-xs">
              <span className="text-on-surface-variant font-medium">Metode Impor:</span>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-primary">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'append'}
                  onChange={() => setImportMode('append')}
                  className="text-primary focus:ring-primary/20"
                />
                <span>Tambahkan (Append)</span>
              </label>
              <label className="flex items-center gap-1.5 cursor-pointer font-semibold text-rose-700">
                <input
                  type="radio"
                  name="importMode"
                  checked={importMode === 'replace'}
                  onChange={() => setImportMode('replace')}
                  className="text-rose-600 focus:ring-rose-500/20"
                />
                <span>Timpa Semua (Replace)</span>
              </label>
            </div>
          </div>

          {/* Textarea Input */}
          <div>
            <div className="flex justify-between items-center mb-1">
              <label className="block text-xs font-bold text-on-surface-variant">
                Tempel (Paste) Baris Tabel dari Excel / Dapodik di Bawah Ini:
              </label>
              <span className="text-[11px] text-outline">Pemisah otomatis dideteksi (Tab / Koma / Titik Koma)</span>
            </div>
            <textarea
              rows={6}
              value={inputText}
              onChange={(e) => {
                setInputText(e.target.value);
                parseInput(e.target.value);
              }}
              placeholder={isGtk ? gtkTemplate : siswaTemplate}
              className="w-full p-3 rounded-xl bg-surface-container-lowest border border-surface-container text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/20 leading-relaxed"
            />
          </div>

          {parseError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
              <span className="material-symbols-outlined text-sm">error</span>
              <span>{parseError}</span>
            </div>
          )}

          {/* Preview Parsed Rows */}
          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-primary flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-emerald-700 text-base">check_circle</span>
                  <span>Pratinjau Data Terdeteksi: <strong>{parsedRows.length} Baris Siap Diimpor</strong></span>
                </h4>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold">
                  Format Valid
                </span>
              </div>

              <div className="max-h-48 overflow-y-auto rounded-xl border border-surface-container bg-surface-container-lowest text-xs">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low text-primary font-bold sticky top-0 border-b border-surface-container">
                    <tr>
                      <th className="py-2 px-3">#</th>
                      <th className="py-2 px-3">Nama</th>
                      <th className="py-2 px-3">{isGtk ? 'NIP/NUPTK' : 'NISN'}</th>
                      <th className="py-2 px-3">{isGtk ? 'Mata Pelajaran' : 'Rombel'}</th>
                      <th className="py-2 px-3">{isGtk ? 'Status / JTM' : 'Status / Gender'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-surface-container/60">
                    {parsedRows.map((r, i) => (
                      <tr key={i} className="hover:bg-surface-container-low/40">
                        <td className="py-2 px-3 text-on-surface-variant font-mono">{i + 1}</td>
                        <td className="py-2 px-3 font-semibold text-primary">{r.nama}</td>
                        <td className="py-2 px-3 font-mono text-[11px]">{isGtk ? r.nipNuptk : r.nisn}</td>
                        <td className="py-2 px-3">{isGtk ? r.mapelUtama : r.rombel}</td>
                        <td className="py-2 px-3">
                          {isGtk ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              {r.totalJtm} Jam ({r.statusKepegawaian})
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 font-bold text-[10px]">
                              {r.jenisKelamin === 'L' ? 'Laki-Laki' : 'Perempuan'} • {r.nikStatus}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 bg-surface-container-low border-t border-surface-container flex items-center justify-between">
          <div className="text-xs text-on-surface-variant">
            {parsedRows.length > 0 ? (
              <span>Siap menyimpan <strong>{parsedRows.length} data</strong> ke penyimpanan lokal browser.</span>
            ) : (
              <span>Masukkan atau unggah data di atas untuk memulai impor.</span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={parsedRows.length === 0}
              onClick={handleExecuteImport}
              className="px-5 py-2 rounded-xl bg-primary text-white text-xs font-bold hover:bg-primary-container disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-sm"
            >
              <span className="material-symbols-outlined text-base">save_alt</span>
              <span>Proses Impor ({parsedRows.length} Data)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

