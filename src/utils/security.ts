/**
 * Utilitas keamanan sisi klien untuk SIM-OPS SMA NU Kaplongan:
 * - Sanitasi formula CSV (mencegah eksekusi rumus Excel =, +, -, @)
 * - Validasi URL Supabase HTTPS (mencegah protokol tidak aman / SSRF lokal)
 * - Sanitasi objek impor JSON & pemblokiran kunci Prototype Pollution
 * - Penyimpanan token sesi Operator di sessionStorage
 */

const SESSION_TOKEN_KEY = 'simops_operator_session_token';
const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return str.replace(/"/g, '""');
}

export function isValidHttpsSupabaseUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return Boolean(parsed.hostname) && !/^(127\.|10\.|192\.168\.|169\.254\.|0\.)/.test(parsed.hostname);
    }
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function sanitizeStringInput(val: string): string {
  return val
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\/?\s*script[^>]*>/gi, '')
    .replace(/\bon[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript\s*:/gi, '');
}

export function sanitizeImportedJson<T = any>(value: T, depth = 0): T {
  if (depth > 12) return null as unknown as T;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeStringInput(value) as unknown as T;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 15000).map((item) => sanitizeImportedJson(item, depth + 1)) as unknown as T;
  }
  if (typeof value === 'object') {
    const safeObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      safeObj[k] = sanitizeImportedJson(v, depth + 1);
    }
    return safeObj as T;
  }
  return null as unknown as T;
}

export function getOperatorSessionToken(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function setOperatorSessionToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {}
}
