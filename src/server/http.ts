/** One error shape for every API route: `{ "error": "<code>", "message": "<for people>" }`. */
export type ApiErrorCode =
  | 'bad_request'
  | 'forbidden'
  | 'rate_limited'
  | 'too_large'
  | 'unsupported_media'
  | 'upstream_unreachable'
  | 'not_configured'
  | 'no_result'

export function apiError(
  status: number,
  error: ApiErrorCode,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return Response.json(
    { error, message },
    { status, headers: { 'cache-control': 'no-store', ...headers } },
  )
}

/** Writes one structured log line; Cloudflare indexes the fields. */
export function logEvent(event: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ event, ...fields }))
}
