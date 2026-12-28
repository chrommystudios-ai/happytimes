export const config = {
  runtime: 'edge',
}

interface GlobalWithProcess {
  process?: {
    env?: Record<string, string | undefined>
  }
}

export default async function handler(req: Request): Promise<Response> {
  const procEnv = (globalThis as unknown as GlobalWithProcess).process?.env ?? {}
  const secretKey = procEnv.CLERK_SECRET_KEY
  if (!secretKey) {
    return new Response(
      JSON.stringify({ error: 'Server missing CLERK_SECRET_KEY environment variable for Clerk proxy.' }),
      { status: 500, headers: { 'content-type': 'application/json' } },
    )
  }

  const incomingUrl = new URL(req.url)
  const rawProxyUrl = procEnv.CLERK_PROXY_URL || 'https://happytimes.vercel.app/__clerk'
  const rewrittenPath = incomingUrl.searchParams.get('__path')
  incomingUrl.searchParams.delete('__path')

  const upstreamPath =
    rewrittenPath !== null
      ? rewrittenPath
      : incomingUrl.pathname.replace(/^\/__clerk/, '').replace(/^\/api\/clerk-proxy/, '')

  const normalizedPath = upstreamPath.startsWith('/') || upstreamPath === '' ? upstreamPath : `/${upstreamPath}`
  const qs = incomingUrl.searchParams.toString()
  const targetUrl = `https://frontend-api.clerk.services${normalizedPath}${qs ? `?${qs}` : ''}`

  const headers = new Headers(req.headers)
  for (const h of ['host', 'connection', 'content-length', 'x-forwarded-host', 'x-forwarded-proto', 'x-forwarded-port']) headers.delete(h)
  headers.set('Clerk-Proxy-Url', rawProxyUrl)
  headers.set('Clerk-Secret-Key', secretKey)
  const clientIp = req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  if (clientIp) {
    headers.set('X-Forwarded-For', clientIp)
  }

  try {
    const upstream = await fetch(targetUrl, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : req.body,
      redirect: 'manual',
      // @ts-expect-error duplex is required for streaming bodies on edge runtime
      duplex: 'half',
    })
    const outHeaders = new Headers(upstream.headers)
    outHeaders.delete('content-encoding')
    outHeaders.delete('content-length')
    outHeaders.delete('transfer-encoding')
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: outHeaders,
    })
  } catch (err) {
    return new Response(
      JSON.stringify({
        error: 'Clerk proxy request failed',
        detail: err instanceof Error ? err.message : 'Unknown error',
      }),
      { status: 502, headers: { 'content-type': 'application/json' } },
    )
  }
}
