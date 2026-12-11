// The parts of Cloudflare's runtime module that we use. It only exists when
// running on Cloudflare (or in `pnpm dev`, which emulates it).
declare module 'cloudflare:workers' {
  export const env: Record<string, unknown>
  export abstract class DurableObject {
    constructor(ctx: unknown, env: unknown)
  }
}
