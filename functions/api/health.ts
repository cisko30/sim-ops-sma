import {
  Env,
  MAIN_DB_KEY,
  BACKUP_DB_KEY,
  resolveCorsOrigin,
  getSecurityPolicy,
  countMasterRecords,
  jsonResponse
} from '../_lib/security';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = resolveCorsOrigin(request);
  if (!cors.allowed) {
    return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
  }

  let kvHealthy = false;
  let kvRecords = 0;
  let kvUpdatedAt: string | null = null;
  let backupAvailable = false;
  let backupUpdatedAt: string | null = null;

  if (env.SIMOPS_STORE) {
    try {
      const [mainDoc, backupDoc] = await Promise.all([
        env.SIMOPS_STORE.get(MAIN_DB_KEY, 'json'),
        env.SIMOPS_STORE.get(BACKUP_DB_KEY, 'json')
      ]);
      kvHealthy = true;
      kvRecords = countMasterRecords(mainDoc);
      kvUpdatedAt = mainDoc?.updatedAt || null;
      backupAvailable = Boolean(backupDoc);
      backupUpdatedAt = backupDoc?.updatedAt || null;
    } catch {
      kvHealthy = false;
    }
  }

  let supabaseHealthy = false;
  let supabaseLatencyMs: number | null = null;
  const supabaseUrl = env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseKey = (env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_ANON_KEY)?.trim();

  if (supabaseUrl && supabaseKey) {
    const t0 = Date.now();
    try {
      const res = await fetch(`${supabaseUrl}/rest/v1/simops_sync_state?id=eq.main_database&select=updated_at`, {
        headers: {
          apikey: supabaseKey,
          Authorization: `Bearer ${supabaseKey}`
        }
      });
      supabaseHealthy = res.ok;
      supabaseLatencyMs = Date.now() - t0;
    } catch {
      supabaseHealthy = false;
      supabaseLatencyMs = Date.now() - t0;
    }
  }

  const policy = await getSecurityPolicy(env);

  return jsonResponse(
    {
      status: kvHealthy || supabaseHealthy ? 'healthy' : 'degraded',
      checkedAt: new Date().toISOString(),
      backend: {
        kvBound: Boolean(env.SIMOPS_STORE),
        kvHealthy,
        kvRecords,
        kvUpdatedAt,
        backupAvailable,
        backupUpdatedAt,
        supabaseConfigured: Boolean(supabaseUrl && supabaseKey),
        supabaseHealthy,
        supabaseLatencyMs
      },
      security: {
        strictCorsOrigin: true,
        csrfSecFetchSiteGuard: true,
        strictCspScriptSelf: true,
        rateLimitActive: Boolean(env.SIMOPS_STORE),
        antiWipeGuardActive: true,
        antiStaleLockActive: true,
        prototypeSanitizerActive: true,
        rollingBackupActive: Boolean(env.SIMOPS_STORE),
        pinLockEnabled: Boolean(policy?.pinEnabled),
        serverWriteTokenConfigured: Boolean(env.SIMOPS_WRITE_TOKEN)
      }
    },
    200,
    cors.allowOrigin
  );
};
