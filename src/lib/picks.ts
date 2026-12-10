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
  /** Broadcast languages to restrict to, as the catalogue names them; empty means any. */
  languages?: string[]
}

const plan = (title: string, tags: string[]): PickPlan => ({ title, tags, countries: [], keywords: [] })

/** What you are doing. */
export const MOODS: PickPlan[] = [
  plan('Focus', ['ambient', 'lofi', 'lo-fi', 'chillout', 'instrumental', 'study']),
  plan('Unwind', ['chillout', 'lounge', 'smooth jazz', 'easy listening', 'downtempo']),
  plan('Workout', ['workout', 'fitness', 'dance', 'edm', 'house', 'techno', 'trance']),
  plan('Sleep', ['sleep', 'meditation', 'relaxation', 'relax', 'new age', 'nature', 'ambient']),
  plan('Party', ['party', 'club', 'disco', 'dance', 'top 40']),
  plan('Romantic', ['love songs', 'romantic', 'love', 'ballads', 'slow']),
  plan('Road trip', ['classic rock', 'driving', 'americana', '80s', 'rock']),
]

/** What it sounds like. */
export const GENRES: PickPlan[] = [
  plan('Pop', ['pop', 'top 40', 'hits', 'charts', 'adult contemporary']),
  plan('Rock', ['rock', 'classic rock', 'alternative', 'indie', 'hard rock']),
  plan('Jazz', ['jazz', 'smooth jazz', 'bebop', 'swing']),
  plan('Classical', ['classical', 'opera', 'baroque', 'symphony']),
  plan('Hip-hop', ['hip hop', 'hip-hop', 'hiphop', 'rap', 'rnb', 'r&b']),
  plan('Electronic', ['electronic', 'edm', 'house', 'techno', 'trance', 'drum and bass']),
  plan('Throwback', ['80s', '90s', 'oldies', '70s', '60s', 'classic hits']),
  plan('Country', ['country', 'country music', 'bluegrass', 'americana']),
  plan('Metal', ['metal', 'heavy metal', 'hard rock', 'death metal', 'metalcore']),
  plan('Reggae', ['reggae', 'dancehall', 'ska', 'dub', 'roots']),
  plan('Latin', ['latin', 'latino', 'salsa', 'reggaeton', 'bachata', 'cumbia', 'merengue']),
  plan('Blues', ['blues', 'rhythm and blues', 'blues rock']),
  plan('Soul & funk', ['soul', 'funk', 'motown', 'disco', 'rnb']),
  plan('K-pop', ['k-pop', 'kpop', 'korean', 'j-pop', 'jpop']),
  plan('Bollywood', ['bollywood', 'hindi', 'hindi songs', 'desi', 'filmi', 'indian']),
  plan('World', ['world music', 'world', 'folk', 'traditional', 'afrobeat', 'celtic']),
  plan('Gospel', ['gospel', 'christian', 'worship', 'religious']),
  plan('News & talk', ['news', 'talk', 'news talk', 'information', 'public radio']),
]

/** Catalogue items that fit a plan, best matches first, then most popular. */
export function applyPlan(items: MediaItem[], plan: PickPlan, limit = 200): MediaItem[] {
  const languages = plan.languages ?? []
  const tags = plan.tags.map((tag) => tag.toLowerCase().trim()).filter(Boolean)
  const keywords = plan.keywords.map((word) => word.toLowerCase().trim()).filter(Boolean)
  const countries = new Set(plan.countries.map((cc) => cc.toUpperCase()))
  const anyText = tags.length + keywords.length > 0

  const scored: { item: MediaItem; score: number; rank: number }[] = []
  items.forEach((item, rank) => {
    if (countries.size && !countries.has(item.cc)) return
    if (languages.length && !languages.some((name) => item.langs?.includes(name))) return
    let score = 0
    for (const tag of tags) {
      if (item.tags.includes(tag)) score += 3
      else if (item.hay.includes(tag)) score += 1
    }
    for (const word of keywords) if (item.hay.includes(word)) score += 2
    // A plan that only names countries or languages means "anything from there".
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
