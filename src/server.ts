import handler from '@tanstack/react-start/server-entry'

/**
 * The Worker's entry point. It is the stock TanStack Start handler; this file
 * exists only so Cloudflare can find the Durable Object class next to it.
 */
export { Listeners } from './server/listeners'

export default handler
