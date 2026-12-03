import {
  Env,
  SECURITY_POLICY_KEY,
  SecurityPolicyRecord,
  resolveCorsOrigin,
  verifySameOriginMutation,
  checkRateLimit,
  readBoundedJson,
  sha256Hex,
  randomHex,
  timingSafeEqualStrings,
  issueSessionToken,
  verifySessionToken,
  getSecurityPolicy,
  jsonResponse
} from '../_lib/security';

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
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Operator-Token',
      Vary: 'Origin'
    }
  });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const cors = resolveCorsOrigin(request);
  if (!cors.allowed) {
    return jsonResponse({ error: 'Origin tidak diizinkan.' }, 403, null);
  }

  const policy = await getSecurityPolicy(env);
  const opToken = (request.headers.get('X-Operator-Token') || '').trim();
  const tokenValid = policy?.pinEnabled && opToken ? await verifySessionToken(opToken, policy.hmacSecret) : false;

  return jsonResponse(
    {
      pinEnabled: Boolean(policy?.pinEnabled),
      sessionAuthenticated: !policy?.pinEnabled || tokenValid,
      hasServerWriteToken: Boolean(env.SIMOPS_WRITE_TOKEN),
      kvAvailable: Boolean(env.SIMOPS_STORE),
      updatedAt: policy?.updatedAt || null
    },
    200,
    cors.allowOrigin
  );
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const originCheck = verifySameOriginMutation(request);
  const cors = resolveCorsOrigin(request);
  if (!originCheck.ok) {
    return jsonResponse({ error: originCheck.error || 'Forbidden' }, 403, null);
  }

  if (!env.SIMOPS_STORE) {
    return jsonResponse(
      { error: 'Cloudflare KV (SIMOPS_STORE) belum terhubung untuk menyimpan kebijakan PIN.' },
      503,
      cors.allowOrigin
    );
  }

  // Brute-force protection: maks 10 percobaan PIN per menit per IP
  const rl = await checkRateLimit(request, env, 'pin_auth', 10, 60);
  if (!rl.allowed) {
    return jsonResponse(
      { error: 'Terlalu banyak percobaan autentikasi. Tunggu 1 menit sebelum mencoba kembali.' },
      429,
      cors.allowOrigin,
      { 'Retry-After': '60' }
    );
  }

  const bodyResult = await readBoundedJson(request, 16 * 1024);
  if (!bodyResult.ok) {
    return jsonResponse({ error: bodyResult.error }, bodyResult.status, cors.allowOrigin);
  }

  const body = bodyResult.data || {};
  const action = String(body.action || '');
  const policy = await getSecurityPolicy(env);

  if (action === 'verify_pin') {
    if (!policy?.pinEnabled) {
      return jsonResponse({ ok: true, pinEnabled: false }, 200, cors.allowOrigin);
    }
    const pin = String(body.pin || '').trim();
    if (!pin) {
      return jsonResponse({ error: 'PIN wajib diisi.' }, 400, cors.allowOrigin);
    }
    const candidateHash = await sha256Hex(`${policy.salt}:${pin}`);
    const match = await timingSafeEqualStrings(candidateHash, policy.pinHash);
    if (!match) {
      return jsonResponse({ error: 'PIN Keamanan tidak cocok.' }, 401, cors.allowOrigin);
    }
    const token = await issueSessionToken(policy.hmacSecret);
    return jsonResponse({ ok: true, pinEnabled: true, token }, 200, cors.allowOrigin);
  }

  if (action === 'set_pin') {
    const newPin = String(body.pin || '').trim();
    if (!/^[A-Za-z0-9]{6,32}$/.test(newPin)) {
      return jsonResponse(
        { error: 'PIN Keamanan harus terdiri dari minimal 6 karakter alfanumerik.' },
        400,
        cors.allowOrigin
      );
    }

    if (policy?.pinEnabled) {
      const currentPin = String(body.currentPin || '').trim();
      const opToken = (request.headers.get('X-Operator-Token') || '').trim();
      const hasValidSession = opToken ? await verifySessionToken(opToken, policy.hmacSecret) : false;
      const currentMatch = currentPin
        ? await timingSafeEqualStrings(await sha256Hex(`${policy.salt}:${currentPin}`), policy.pinHash)
        : false;
      if (!hasValidSession && !currentMatch) {
        return jsonResponse({ error: 'PIN lama atau sesi aktif diperlukan untuk mengubah PIN.' }, 401, cors.allowOrigin);
      }
    }

    const salt = randomHex(16);
    const hmacSecret = randomHex(32);
    const pinHash = await sha256Hex(`${salt}:${newPin}`);
    const nextPolicy: SecurityPolicyRecord = {
      pinEnabled: true,
      salt,
      pinHash,
      hmacSecret,
      updatedAt: new Date().toISOString()
    };

    await env.SIMOPS_STORE.put(SECURITY_POLICY_KEY, JSON.stringify(nextPolicy));
    const token = await issueSessionToken(hmacSecret);
    return jsonResponse(
      { ok: true, pinEnabled: true, token, updatedAt: nextPolicy.updatedAt },
      200,
      cors.allowOrigin
    );
  }

  if (action === 'disable_pin') {
    if (!policy?.pinEnabled) {
      return jsonResponse({ ok: true, pinEnabled: false }, 200, cors.allowOrigin);
    }
    const currentPin = String(body.currentPin || '').trim();
    const candidateHash = await sha256Hex(`${policy.salt}:${currentPin}`);
    const match = currentPin ? await timingSafeEqualStrings(candidateHash, policy.pinHash) : false;
    if (!match) {
      return jsonResponse({ error: 'PIN saat ini salah. Penonaktifan ditolak.' }, 401, cors.allowOrigin);
    }

    const nextPolicy: SecurityPolicyRecord = {
      ...policy,
      pinEnabled: false,
      updatedAt: new Date().toISOString()
    };
    await env.SIMOPS_STORE.put(SECURITY_POLICY_KEY, JSON.stringify(nextPolicy));
    return jsonResponse({ ok: true, pinEnabled: false }, 200, cors.allowOrigin);
  }

  return jsonResponse({ error: 'Aksi keamanan tidak dikenal.' }, 400, cors.allowOrigin);
};
