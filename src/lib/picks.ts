import type { MediaItem } from './types'

/**
 * A "pick plan" describes what to look for in the catalogue. Presets are
 * plans written by hand; AI picks asks Claude to write one from a sentence.
 * Either way the matching happens here, in the browser, so the catalogue
 * never has to be sent anywhere.
 */
export interface PickPlan {
  /** Short heading for the results, e.g. "Rainy-day jazz". */
  title: string
  /** Genre or mood tags, lower case, as stations tag themselves. */
  tags: string[]
  /** ISO 3166-1 alpha-2 codes to restrict to; empty means anywhere. */
  countries: string[]
  /** Extra words to look for in station names. */
  keywords: string[]
}

export const PRESETS: PickPlan[] = [
  { title: 'Focus', tags: ['ambient', 'lofi', 'lo-fi', 'chillout', 'instrumental', 'study'], countries: [], keywords: [] },
  { title: 'Unwind', tags: ['chillout', 'lounge', 'smooth jazz', 'easy listening', 'downtempo'], countries: [], keywords: [] },
  { title: 'Jazz', tags: ['jazz', 'smooth jazz', 'bebop', 'swing'], countries: [], keywords: [] },
  { title: 'Classical', tags: ['classical', 'opera', 'baroque', 'symphony'], countries: [], keywords: [] },
  { title: 'Workout', tags: ['dance', 'edm', 'house', 'techno', 'electronic', 'trance'], countries: [], keywords: [] },
  { title: 'Throwback', tags: ['80s', '90s', 'oldies', '70s', 'classic hits'], countries: [], keywords: [] },
  { title: 'Rock', tags: ['rock', 'classic rock', 'alternative', 'indie', 'metal'], countries: [], keywords: [] },
  { title: 'Hip-hop', tags: ['hip hop', 'hip-hop', 'rap', 'rnb', 'r&b'], countries: [], keywords: [] },
  { title: 'News & talk', tags: ['news', 'talk', 'information', 'public radio'], countries: [], keywords: [] },
  { title: 'World', tags: ['world music', 'folk', 'traditional', 'reggae', 'latin', 'afrobeat'], countries: [], keywords: [] },
]

/** Catalogue items that fit a plan, best matches first, then most popular. */
export function applyPlan(items: MediaItem[], plan: PickPlan, limit = 200): MediaItem[] {
  const tags = plan.tags.map((tag) => tag.toLowerCase().trim()).filter(Boolean)
  const keywords = plan.keywords.map((word) => word.toLowerCase().trim()).filter(Boolean)
  const countries = new Set(plan.countries.map((cc) => cc.toUpperCase()))
  const anyText = tags.length + keywords.length > 0

  const scored: { item: MediaItem; score: number; rank: number }[] = []
  items.forEach((item, rank) => {
    if (countries.size && !countries.has(item.cc)) return
    let score = 0
    for (const tag of tags) {
      if (item.tags.includes(tag)) score += 3
      else if (item.hay.includes(tag)) score += 1
    }
    for (const word of keywords) if (item.hay.includes(word)) score += 2
    // A plan that only names countries means "anything from there".
    if (score > 0 || !anyText) scored.push({ item, score, rank })
  })
  // `rank` is the catalogue order, which is popularity.
  scored.sort((a, b) => b.score - a.score || a.rank - b.rank)
  return scored.slice(0, limit).map((entry) => entry.item)
}

export class AiUnavailableError extends Error {}
export class AiBusyError extends Error {}

/** Asks the server (and Claude) to turn a sentence into a pick plan. */
export async function requestPlan(query: string, kind: 'radio' | 'tv'): Promise<PickPlan> {
  const res = await fetch('/api/ai', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ query, kind }),
  })
  if (res.status === 501) throw new AiUnavailableError()
  if (res.status === 429) throw new AiBusyError()
  if (!res.ok) throw new Error('The AI service did not answer. Try again in a moment.')
  return (await res.json()) as PickPlan
}
