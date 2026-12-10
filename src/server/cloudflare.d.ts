// The Worker's bindings, available only when running on Cloudflare.
declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>
}
