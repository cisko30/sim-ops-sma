/**
 * Shared Cloudflare Pages Edge Security, Validation, Rate-Limit,
 * Cryptography & CORS Utilities for SIM-OPS SMA NU Kaplongan.
 */

export interface KVStoreBinding {
  get(key: string, type?: 'text' | 'json' | 'arrayBuffer' | 'stream'): Promise<any>;
  put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: { expirationTtl?: number; metadata?: any }
  ): Promise<void>;
  delete(key: string): Promise<void>;
}

export interface Env {
  SIMOPS_STORE?: KVStoreBinding;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  SIMOPS_WRITE_TOKEN?: string;
}

export interface SecurityPolicyRecord {
  pinEnabled: boolean;
  salt: string;
  pinHash: string;
  hmacSecret: string;
  updatedAt: string;
}

export const SECURITY_POLICY_KEY = 'simops_security_policy';
export const MAIN_DB_KEY = 'main_database';
export const BACKUP_DB_KEY = 'main_database_backup';
export const DB_META_KEY = 'main_database_meta';

const ALLOWED_HOST_PATTERNS = [
  /^operator-kaplongan\.pages\.dev$/i,
  /^[a-z0-9-]+\.operator-kaplongan\.pages\.dev$/i,
  /^localhost$/i,
  /^127\.0\.0\.1$/
];

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function resolveCorsOrigin(request: Request): { allowed: boolean; allowOrigin: string | null } {
  const origin = request.headers.get('Origin');
  if (!origin) {
    return { allowed: true, allowOrigin: null };
  }
  try {
    const reqOrigin = new URL(request.url).origin;
    if (origin === reqOrigin) {
      return { allowed: true, allowOrigin: origin };
    }
    const parsed = new URL(origin);
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp =
      parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    const hostAllowed = ALLOWED_HOST_PATTERNS.some((rx) => rx.test(parsed.hostname));
    if ((isHttps || isLocalHttp) && hostAllowed) {
      return { allowed: true, allowOrigin: origin };
    }
    return { allowed: false, allowOrigin: null };
  } catch {
    return { allowed: false, allowOrigin: null };
  }
}

export function verifySameOriginMutation(request: Request): { ok: boolean; error?: string } {
  const cors = resolveCorsOrigin(request);
  if (!cors.allowed) {
    return { ok: false, error: 'Origin tidak diizinkan oleh kebijakan keamanan CORS.' };
  }
  const secFetchSite = (request.headers.get('Sec-Fetch-Site') || '').toLowerCase();
  if (secFetchSite === 'cross-site') {
    return { ok: false, error: 'Permintaan cross-site ditolak oleh proteksi CSRF.' };
  }
  return { ok: true };
}

export function buildApiHeaders(allowOrigin: string | null, extra?: Record<string, string>): Headers {
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'Pragma': 'no-cache',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Robots-Tag': 'noindex, nofollow',
    'Vary': 'Origin'
  });
  if (allowOrigin) {
    headers.set('Access-Control-Allow-Origin', allowOrigin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Operator-Token, X-Confirm-Clear, X-Force-Overwrite, X-Base-Updated-At'
    );
  }
  if (extra) {
    Object.entries(extra).forEach(([k, v]) => headers.set(k, v));
  }
  return headers;
}

export function jsonResponse(
  body: unknown,
  status: number,
  allowOrigin: string | null,
  extraHeaders?: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: buildApiHeaders(allowOrigin, extraHeaders)
  });
}

export async function sha256Bytes(input: string): Promise<ArrayBuffer> {
  const data = new TextEncoder().encode(input);
  return crypto.subtle.digest('SHA-256', data);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await sha256Bytes(input);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function randomHex(byteCount = 16): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Constant-time comparison using SHA-256 fixed-length digests and crypto.subtle.timingSafeEqual
 */
export async function timingSafeEqualStrings(provided: string, expected: string): Promise<boolean> {
  const [hashA, hashB] = await Promise.all([sha256Bytes(provided), sha256Bytes(expected)]);
  const subtle: any = crypto.subtle;
  if (typeof subtle.timingSafeEqual === 'function') {
    return subtle.timingSafeEqual(hashA, hashB);
  }
  const viewA = new Uint8Array(hashA);
  const viewB = new Uint8Array(hashB);
  let diff = 0;
  for (let i = 0; i < viewA.length; i++) {
    diff |= viewA[i] ^ viewB[i];
  }
  return diff === 0;
}

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function issueSessionToken(hmacSecret: string, ttlMs = 8 * 60 * 60 * 1000): Promise<string> {
  const exp = Date.now() + ttlMs;
  const nonce = randomHex(12);
  const payload = `v1.${exp}.${nonce}`;
  const sig = await computeHmacHex(hmacSecret, payload);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(token: string, hmacSecret: string): Promise<boolean> {
  const parts = token.trim().split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return false;
  const exp = Number(parts[1]);
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const message = `${parts[0]}.${parts[1]}.${parts[2]}`;
  const expectedSig = await computeHmacHex(hmacSecret, message);
  return timingSafeEqualStrings(parts[3], expectedSig);
}

export async function getSecurityPolicy(env: Env): Promise<SecurityPolicyRecord | null> {
  if (!env.SIMOPS_STORE) return null;
  try {
    const raw = await env.SIMOPS_STORE.get(SECURITY_POLICY_KEY, 'json');
    if (raw && typeof raw === 'object' && typeof raw.pinEnabled === 'boolean') {
      return raw as SecurityPolicyRecord;
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Memverifikasi otorisasi tulis bila `SIMOPS_WRITE_TOKEN` (env secret)
 * atau `pinEnabled` (KV security policy) diaktifkan.
 */
export async function verifyWriteAuthorization(
  request: Request,
  env: Env
): Promise<{ authorized: boolean; reason?: string; policy: SecurityPolicyRecord | null }> {
  const policy = await getSecurityPolicy(env);
  const serverSecret = (env.SIMOPS_WRITE_TOKEN || '').trim();
  const opToken = (request.headers.get('X-Operator-Token') || '').trim();
  const bearer = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();

  if (serverSecret) {
    const candidate = bearer || opToken;
    if (!candidate) {
      return { authorized: false, reason: 'Token API server wajib disertakan.', policy };
    }
    const matchServer = await timingSafeEqualStrings(candidate, serverSecret);
    if (!matchServer) {
      return { authorized: false, reason: 'Token otorisasi tulis tidak valid.', policy };
    }
  }

  if (policy?.pinEnabled) {
    if (!opToken) {
      return {
        authorized: false,
        reason: 'Sesi terkunci PIN keamanan. Masukkan PIN Operator terlebih dahulu.',
        policy
      };
    }
    const validSession = await verifySessionToken(opToken, policy.hmacSecret);
    if (!validSession) {
      return {
        authorized: false,
        reason: 'Token sesi PIN kadaluarsa atau tidak valid. Silakan buka kunci PIN ulang.',
        policy
      };
    }
  }

  return { authorized: true, policy };
}

/**
 * Fixed-window IP Rate Limiter dengan hashing SHA-256 pada IP klien.
 */
export async function checkRateLimit(
  request: Request,
  env: Env,
  bucket: string,
  maxRequests: number,
  windowSeconds = 60
): Promise<{ allowed: boolean; remaining: number; limit: number }> {
  if (!env.SIMOPS_STORE) {
    return { allowed: true, remaining: maxRequests, limit: maxRequests };
  }
  const clientIp =
    request.headers.get('CF-Connecting-IP') ||
    request.headers.get('X-Forwarded-For')?.split(',')[0]?.trim() ||
    'unknown-client';
  const ipHash = (await sha256Hex(`${bucket}:${clientIp}`)).slice(0, 20);
  const epochWindow = Math.floor(Date.now() / (windowSeconds * 1000));
  const key = `rl:${bucket}:${ipHash}:${epochWindow}`;

  try {
    const currentRaw = await env.SIMOPS_STORE.get(key, 'text');
    const current = currentRaw ? parseInt(String(currentRaw), 10) || 0 : 0;
    if (current >= maxRequests) {
      return { allowed: false, remaining: 0, limit: maxRequests };
    }
    await env.SIMOPS_STORE.put(key, String(current + 1), { expirationTtl: windowSeconds + 30 });
    return { allowed: true, remaining: Math.max(0, maxRequests - (current + 1)), limit: maxRequests };
  } catch {
    return { allowed: true, remaining: maxRequests, limit: maxRequests };
  }
}

/**
 * Membaca JSON body dengan batas byte eksplisit agar terhindar dari OOM DoS pada Worker.
 */
export async function readBoundedJson(
  request: Request,
  maxBytes = 8 * 1024 * 1024
): Promise<{ ok: true; data: any } | { ok: false; status: number; error: string }> {
  const contentType = (request.headers.get('Content-Type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    return { ok: false, status: 415, error: 'Content-Type harus application/json.' };
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > maxBytes) {
    return { ok: false, status: 413, error: 'Ukuran payload melebihi batas aman server (8 MB).' };
  }

  if (!request.body) {
    return { ok: false, status: 400, error: 'Body permintaan kosong.' };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {}
        return { ok: false, status: 413, error: 'Ukuran payload stream melebihi batas aman (8 MB).' };
      }
      chunks.push(value);
    }
  }

  const combined = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  try {
    const text = new TextDecoder().decode(combined);
    const parsed = JSON.parse(text);
    return { ok: true, data: parsed };
  } catch {
    return { ok: false, status: 400, error: 'Format JSON tidak valid.' };
  }
}

export function sanitizeStringValue(val: string): string {
  return val
    .replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, '')
    .replace(/<\/?\s*script[^>]*>/gi, '')
    .replace(/\bon[a-z]+\s*=\s*(['"])[\s\S]*?\1/gi, '')
    .replace(/javascript\s*:/gi, '');
}

/**
 * Mencegah Prototype Pollution & menyaring string berbahaya secara rekursif.
 */
export function sanitizeJsonValue(value: unknown, depth = 0): unknown {
  if (depth > 12) return null;
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeStringValue(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 15000).map((item) => sanitizeJsonValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const safeObj: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      safeObj[k] = sanitizeJsonValue(v, depth + 1);
    }
    return safeObj;
  }
  return null;
}

const EXPECTED_ARRAY_KEYS = [
  'gtkList',
  'siswaList',
  'rombelList',
  'mapelList',
  'journals',
  'activities',
  'transaksiList',
  'jurnalKasList',
  'jurnalKerjaBendahara',
  'simulasiJtmDrafts',
  'humasTamuList',
  'humasKemitraanList',
  'humasPublikasiList',
  'humasJurnalList',
  'humasPerizinanList',
  'humasStudiKampusList',
  'humasAgendaList'
] as const;

const EXPECTED_OBJECT_KEYS = [
  'schoolInfo',
  'paymentOverrides',
  'honorSettings',
  'honorOverrides'
] as const;

export function validateDatabasePayload(payload: unknown): { ok: boolean; error?: string } {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, error: 'Payload harus berupa objek JSON.' };
  }
  const obj = payload as Record<string, unknown>;
  for (const key of EXPECTED_ARRAY_KEYS) {
    if (obj[key] !== undefined && !Array.isArray(obj[key])) {
      return { ok: false, error: `Field "${key}" harus berupa array.` };
    }
  }
  for (const key of EXPECTED_OBJECT_KEYS) {
    if (obj[key] !== undefined && (typeof obj[key] !== 'object' || obj[key] === null || Array.isArray(obj[key]))) {
      return { ok: false, error: `Field "${key}" harus berupa objek.` };
    }
  }
  if (obj.updatedAt !== undefined && typeof obj.updatedAt !== 'string') {
    return { ok: false, error: 'Field "updatedAt" tidak valid.' };
  }
  return { ok: true };
}

export function countMasterRecords(payload: any): number {
  if (!payload || typeof payload !== 'object') return 0;
  return (
    (Array.isArray(payload.gtkList) ? payload.gtkList.length : 0) +
    (Array.isArray(payload.siswaList) ? payload.siswaList.length : 0) +
    (Array.isArray(payload.rombelList) ? payload.rombelList.length : 0) +
    (Array.isArray(payload.mapelList) ? payload.mapelList.length : 0) +
    (Array.isArray(payload.journals) ? payload.journals.length : 0)
  );
}
