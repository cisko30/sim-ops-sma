import {
  Env,
  MAIN_DB_KEY,
  BACKUP_DB_KEY,
  DB_META_KEY,
  resolveCorsOrigin,
  verifySameOriginMutation,
  verifyWriteAuthorization,
  checkRateLimit,
  readBoundedJson,
  sanitizeJsonValue,
  validateDatabasePayload,
  countMasterRecords,
  jsonResponse
} from '../_lib/security';

async function fetchSupabaseMainState(env: Env): Promise<any | null> {
  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)?.trim();
  if (!supabaseUrl || !supabaseKey) return null;

  try {
    const sbRes = await fetch(`${supabaseUrl}/rest/v1/simops_sync_state?id=eq.main_database&select=*`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: 'application/json'
      }
    });
    if (!sbRes.ok) return null;
    const records: any = await sbRes.json();
    if (Array.isArray(records) && records.length > 0 && records[0]?.payload) {
      return records[0].payload;
    }
  } catch (err) {
    console.warn(JSON.stringify({ event: 'supabase_fetch_fallback', error: String(err) }));
  }
  return null;
}

async function saveSupabaseMainState(env: Env, payload: any, timestamp: string): Promise<boolean> {
  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)?.trim();
  if (!supabaseUrl || !supabaseKey) return false;

  try {
    const sbRes = await fetch(`${supabaseUrl}/rest/v1/simops_sync_state`, {
      method: 'POST',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        id: 'main_database',
        payload,
        is_cleared: Boolean(payload.isCleared),
        version: payload.version || '2.5.0',
        updated_at: timestamp
      })
    });
    return sbRes.ok;
  } catch (err) {
    console.warn(JSON.stringify({ event: 'supabase_save_warning', error: String(err) }));
    return false;
  }
}

export const onRequestOptions: PagesFunction<Env> = async ({ request }) => {
  const cors = resolveCorsOrigin(request);
  if (!cors.allowed) {
    return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
  }
  return new Response(null, {
    status: 204,
    headers: {
      ...(cors.allowOrigin ? { 'Access-Control-Allow-Origin': cors.allowOrigin } : {}),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':
        'Content-Type, Authorization, X-Operator-Token, X-Confirm-Clear, X-Force-Overwrite, X-Base-Updated-At',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin'
    }
  });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = resolveCorsOrigin(request);
  if (!cors.allowed) {
    return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
  }

  const rl = await checkRateLimit(request, env, 'db_read', 180, 60);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Terlalu banyak permintaan baca data. Silakan tunggu sebentar.' },
      429,
      cors.allowOrigin,
      { 'Retry-After': '60', 'X-RateLimit-Remaining': '0' }
    );
  }

  const url = new URL(request.url);
  const mode = url.searchParams.get('mode');

  try {
    if (mode === 'meta') {
      const [meta, backup, currentKv] = env.SIMOPS_STORE
        ? await Promise.all([
            env.SIMOPS_STORE.get(DB_META_KEY, 'json'),
            env.SIMOPS_STORE.get(BACKUP_DB_KEY, 'json'),
            env.SIMOPS_STORE.get(MAIN_DB_KEY, 'json')
          ])
        : [null, null, null];

      return jsonResponse(
        {
          exists: Boolean(currentKv),
          currentCounts: currentKv ? countMasterRecords(currentKv) : 0,
          currentUpdatedAt: currentKv?.updatedAt || null,
          backupAvailable: Boolean(backup),
          backupUpdatedAt: backup?.updatedAt || null,
          backupCounts: backup ? countMasterRecords(backup) : 0,
          lastMeta: meta || null
        },
        200,
        cors.allowOrigin
      );
    }

    // 1. Prioritaskan pengambilan dari Supabase jika env backend dikonfigurasi
    const sbPayload = await fetchSupabaseMainState(env);
    if (sbPayload) {
      return jsonResponse(
        {
          exists: true,
          source: 'supabase',
          data: sbPayload,
          ...sbPayload
        },
        200,
        cors.allowOrigin,
        { 'X-RateLimit-Remaining': String(rl.remaining) }
      );
    }

    // 2. Fallback ke Cloudflare KV
    if (!env.SIMOPS_STORE) {
      return jsonResponse({ exists: false, note: 'KV or Supabase binding not configured' }, 200, cors.allowOrigin);
    }

    const raw = await env.SIMOPS_STORE.get(MAIN_DB_KEY, 'json');
    if (!raw) {
      return jsonResponse({ exists: false }, 200, cors.allowOrigin);
    }

    return jsonResponse(
      { exists: true, source: 'kv', data: raw, ...raw },
      200,
      cors.allowOrigin,
      { 'X-RateLimit-Remaining': String(rl.remaining) }
    );
  } catch (err: any) {
    console.error(JSON.stringify({ event: 'db_get_error', error: err?.message || 'Unknown' }));
    return jsonResponse({ error: 'Gagal membaca database backend.' }, 500, cors.allowOrigin);
  }
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const originCheck = verifySameOriginMutation(request);
  const cors = resolveCorsOrigin(request);
  if (!originCheck.ok) {
    return jsonResponse({ error: originCheck.error || 'Forbidden' }, 403, null);
  }

  // 1. Rate limiting per hashed client IP
  const rl = await checkRateLimit(request, env, 'db_write', 90, 60);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Terlalu banyak permintaan penyimpanan dalam 1 menit.' },
      429,
      cors.allowOrigin,
      { 'Retry-After': '60', 'X-RateLimit-Remaining': '0' }
    );
  }

  // 2. Otorisasi tulis (Token API Server / PIN Keamanan jika diaktifkan)
  const auth = await verifyWriteAuthorization(request, env);
  if (!auth.authorized) {
    return jsonResponse(
      { error: auth.reason || 'Akses tulis ditolak.', pinRequired: Boolean(auth.policy?.pinEnabled) },
      401,
      cors.allowOrigin
    );
  }

  const url = new URL(request.url);
  const action = url.searchParams.get('action');

  try {
    // Mode khusus: Pulihkan snapshot backup otomatis sebelumnya dari Cloudflare KV
    if (action === 'restore_backup') {
      if (!env.SIMOPS_STORE) {
        return jsonResponse({ error: 'Cloudflare KV tidak tersedia.' }, 503, cors.allowOrigin);
      }
      const backup = await env.SIMOPS_STORE.get(BACKUP_DB_KEY, 'json');
      if (!backup || typeof backup !== 'object') {
        return jsonResponse({ error: 'Belum ada cadangan rolling backup di server.' }, 404, cors.allowOrigin);
      }

      const nowIso = new Date().toISOString();
      const restoredPayload = {
        ...backup,
        isCleared: false,
        updatedAt: nowIso
      };

      const [supabaseSaved] = await Promise.all([
        saveSupabaseMainState(env, restoredPayload, nowIso),
        env.SIMOPS_STORE.put(MAIN_DB_KEY, JSON.stringify(restoredPayload))
      ]);

      return jsonResponse(
        {
          success: true,
          restored: true,
          savedAt: nowIso,
          restoredRecords: countMasterRecords(restoredPayload),
          supabaseSaved,
          kvSaved: true,
          data: restoredPayload
        },
        200,
        cors.allowOrigin
      );
    }

    // 3. Parse JSON dengan batas ukuran 8MB
    const bodyResult = await readBoundedJson(request, 8 * 1024 * 1024);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status, cors.allowOrigin);
    }

    // 4. Sanitasi anti-Prototype-Pollution & XSS + Validasi Struktur Skema
    const sanitizedPayload = sanitizeJsonValue(bodyResult.data) as Record<string, any>;
    const schemaCheck = validateDatabasePayload(sanitizedPayload);
    if (!schemaCheck.ok) {
      return jsonResponse({ error: schemaCheck.error }, 400, cors.allowOrigin);
    }

    // 5. Baca state terkini di server untuk Anti-Stale, Anti-Wipe, & Rolling Backup
    const existingKv = env.SIMOPS_STORE ? await env.SIMOPS_STORE.get(MAIN_DB_KEY, 'json') : null;
    const existingState = existingKv || (await fetchSupabaseMainState(env));
    const existingCount = countMasterRecords(existingState);
    const incomingCount = countMasterRecords(sanitizedPayload);

    // 5a. Anti-Wipe Protection: jika server punya data, wajib header konfirmasi untuk mengosongkan semua
    const confirmClear = request.headers.get('X-Confirm-Clear') === 'SIMOPS_CONFIRM_CLEAR';
    const isDestructiveWipe =
      existingCount > 0 && (Boolean(sanitizedPayload.isCleared) || incomingCount === 0);
    if (isDestructiveWipe && !confirmClear) {
      return jsonResponse(
        {
          error:
            'Operasi pengosongan total data ditolak tanpa konfirmasi keamanan resmi (X-Confirm-Clear).',
          code: 'ANTI_WIPE_GUARD'
        },
        403,
        cors.allowOrigin
      );
    }

    // 5b. Anti-Stale Optimistic Concurrency Check
    const forceOverwrite = request.headers.get('X-Force-Overwrite') === '1';
    const existingTs = existingState?.updatedAt ? new Date(existingState.updatedAt).getTime() : 0;
    const incomingTs = sanitizedPayload.updatedAt ? new Date(sanitizedPayload.updatedAt).getTime() : Date.now();
    if (!forceOverwrite && existingTs > 0 && Number.isFinite(incomingTs) && existingTs - incomingTs > 5000) {
      return jsonResponse(
        {
          error: 'Data di perangkat Anda lebih lama dari versi terbaru di server. Muat ulang data terlebih dahulu.',
          code: 'STALE_WRITE_CONFLICT',
          serverUpdatedAt: existingState.updatedAt
        },
        409,
        cors.allowOrigin
      );
    }

    const timestamp = new Date().toISOString();
    const payloadToStore = {
      ...sanitizedPayload,
      version: sanitizedPayload.version || '2.5.0',
      updatedAt: sanitizedPayload.updatedAt || timestamp
    };

    // 6. Rolling Backup otomatis sebelum overwrite jika state lama berisi record aktif
    if (env.SIMOPS_STORE && existingState && existingCount > 0) {
      await env.SIMOPS_STORE.put(BACKUP_DB_KEY, JSON.stringify(existingState));
    }

    // 7. Simpan paralel ke Supabase & Cloudflare KV + audit metadata
    const kvWrites: Promise<unknown>[] = [];
    if (env.SIMOPS_STORE) {
      kvWrites.push(env.SIMOPS_STORE.put(MAIN_DB_KEY, JSON.stringify(payloadToStore)));
      kvWrites.push(
        env.SIMOPS_STORE.put(
          DB_META_KEY,
          JSON.stringify({
            updatedAt: timestamp,
            recordCount: incomingCount,
            isCleared: Boolean(payloadToStore.isCleared),
            previousRecordCount: existingCount
          })
        )
      );
    }

    const [supabaseSaved] = await Promise.all([
      saveSupabaseMainState(env, payloadToStore, timestamp),
      ...kvWrites
    ]);

    return jsonResponse(
      {
        success: true,
        savedAt: timestamp,
        supabaseSaved,
        kvSaved: Boolean(env.SIMOPS_STORE),
        backupCreated: Boolean(env.SIMOPS_STORE && existingCount > 0)
      },
      200,
      cors.allowOrigin,
      { 'X-RateLimit-Remaining': String(rl.remaining) }
    );
  } catch (err: any) {
    console.error(JSON.stringify({ event: 'db_post_error', error: err?.message || 'Unknown' }));
    return jsonResponse({ error: 'Gagal menyimpan database ke server.' }, 500, cors.allowOrigin);
  }
};
