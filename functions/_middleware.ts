import { Env, resolveCorsOrigin, jsonResponse } from './_lib/security';

export const onRequest: PagesFunction<Env> = async (context) => {
  const start = Date.now();
  const requestId = crypto.randomUUID();
  const { request } = context;
  const url = new URL(request.url);

  try {
    const response = await context.next();
    const cloned = new Response(response.body, response);
    cloned.headers.set('X-Request-Id', requestId);
    cloned.headers.set('X-Content-Type-Options', 'nosniff');
    cloned.headers.set('X-Frame-Options', 'DENY');
    cloned.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    cloned.headers.set('X-Robots-Tag', 'noindex, nofollow');

    console.log(
      JSON.stringify({
        event: 'api_request',
        requestId,
        method: request.method,
        path: url.pathname,
        status: cloned.status,
        durationMs: Date.now() - start,
        cfRay: request.headers.get('CF-Ray') || null
      })
    );

    return cloned;
  } catch (err: any) {
    const cors = resolveCorsOrigin(request);
    console.error(
      JSON.stringify({
        event: 'api_unhandled_error',
        requestId,
        method: request.method,
        path: url.pathname,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Unknown error'
      })
    );
    return jsonResponse(
      { error: 'Terjadi kesalahan internal pada server backend.', requestId },
      500,
      cors.allowed ? cors.allowOrigin : null,
      { 'X-Request-Id': requestId }
    );
  }
};
