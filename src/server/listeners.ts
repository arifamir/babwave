import { DurableObject } from 'cloudflare:workers'

/** A listener who has not checked in for this long has left. */
const TTL_MS = 150_000
const MAX_SESSIONS = 20_000
const MAX_STATIONS = 60

/**
 * Who is listening to what, right now. One instance serves everyone.
 *
 * It holds only a random per-tab session id and a station id, in memory, and
 * forgets each a couple of minutes after the tab stops checking in. Nothing
 * is written to storage, so a restart simply empties it.
 */
export class Listeners extends DurableObject {
  private sessions = new Map<string, { station: string; at: number }>()

  /**
   * Records what `session` is playing (null: nothing) and returns how many
   * other people are on each station, busiest first.
   */
  beat(session: string, station: string | null): Record<string, number> {
    const now = Date.now()
    this.sessions.delete(session)
    for (const [id, entry] of this.sessions) {
      if (now - entry.at > TTL_MS) this.sessions.delete(id)
    }
    const counts = new Map<string, number>()
    for (const entry of this.sessions.values()) {
      counts.set(entry.station, (counts.get(entry.station) ?? 0) + 1)
    }
    // Re-inserting keeps the map in check-in order, so the first key is the stalest.
    if (station) {
      if (this.sessions.size >= MAX_SESSIONS) this.sessions.delete(this.sessions.keys().next().value as string)
      this.sessions.set(session, { station, at: now })
    }
    return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]).slice(0, MAX_STATIONS))
  }
}
