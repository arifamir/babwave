import { z } from 'zod'

/** What every AI provider must return: a search plan for the catalogue. */
export const PlanSchema = z.object({
  title: z.string().describe('A short heading for the results, in the language of the request'),
  tags: z
    .array(z.string())
    .describe('Lower-case English genre or mood tags, most relevant first, at most 8'),
  countries: z
    .array(z.string())
    .describe('ISO 3166-1 alpha-2 codes, only when the request names or implies places'),
  keywords: z.array(z.string()).describe('Words likely to appear in matching station names'),
  languages: z
    .array(z.string())
    .describe('Lower-case English names of broadcast languages, only when the request asks for a language'),
})

export type Plan = z.infer<typeof PlanSchema>

export const SYSTEM_PROMPT = `You help people find live radio stations and TV channels in a large directory.
Turn the listener's request into a search plan.

How the directory works:
- Each entry has a name, a country, and a few free-form lower-case tags that broadcasters chose themselves, for example: pop, rock, jazz, news, talk, classical, 80s, chillout, lofi, ambient, dance, house, techno, hip hop, reggae, latin, folk, christian, sports, oldies, country, metal, indie, soul, blues.
- Matching is literal, so prefer common tag spellings and include close variants (for example both "hip hop" and "rap").

Guidance:
- Translate moods and activities into the genres that suit them.
- Only list countries when the request names a place or a people.
- When the request asks for a language ("French jazz", "news in Hindi"), put its English name in languages (french, hindi, arabic, spanish...) and leave countries empty, because a language is spoken in many countries. Otherwise leave languages empty.
- Use keywords for specific names (an artist, a network, a city) that would appear in a station's name.
- If the request is not about finding something to listen to or watch, return empty lists and a title saying so.`

export const userPrompt = (kind: string, query: string) =>
  `Looking for ${kind}. Request: ${query}`

/** Thrown when the provider is rate limiting us, so the route can say "busy". */
export class ProviderBusyError extends Error {}
