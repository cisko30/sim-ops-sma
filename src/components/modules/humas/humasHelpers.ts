/**
 * Utilitas bersama untuk modul Kehumasan (Humas) SMA NU Kaplongan.
 */

import { sanitizeCsvCell } from '../../../utils/security';

export function exportHumasCsv(
  headers: string[],
  rows: (string | number)[][],
  filename: string
): void {
  const csv =
    '\uFEFF' +
    [
      headers.map((h) => `"${sanitizeCsvCell(h)}"`).join(','),
      ...rows.map((r) => r.map((v) => `"${sanitizeCsvCell(v)}"`).join(','))
    ].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function formatIdDate(dateStr?: string): string {
  if (!dateStr) {
    return new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    });
  }
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });
}
