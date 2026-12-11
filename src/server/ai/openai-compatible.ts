import { PlanSchema, ProviderBusyError, SYSTEM_PROMPT, userPrompt } from './plan'
import type { Plan } from './plan'

/**
 * Any service that speaks the OpenAI chat-completions protocol: OpenAI,
 * OpenRouter, Groq, Together, Mistral, a local Ollama or LM Studio, and so on.
 *
 *   AI_BASE_URL  e.g. https://api.openai.com/v1 or http://localhost:11434/v1
 *   AI_MODEL     the model name that service expects
 *   AI_API_KEY   optional for local servers
 */

const JSON_SHAPE = `Answer with one JSON object and nothing else, in this shape:
{"title": string, "tags": string[], "countries": string[], "keywords": string[], "languages": string[]}
- title: a short heading for the results, in the language of the request
- tags: lower-case English genre or mood tags, most relevant first, at most 8
- countries: ISO 3166-1 alpha-2 codes, only when the request names or implies places
- keywords: words likely to appear in matching station names
- languages: lower-case English names of broadcast languages, only when the request asks for a language`

/** Some models wrap their JSON in prose or a code fence; take the object out. */
function extractJson(text: string): unknown {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

export async function planWithOpenAiCompatible(
  baseUrl: string,
  kind: string,
  query: string,
): Promise<Plan | null> {
  const model = process.env.AI_MODEL
  if (!model) throw new Error('AI_MODEL must be set when AI_BASE_URL is used')

  const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    signal: AbortSignal.timeout(30_000),
    headers: {
      'content-type': 'application/json',
      ...(process.env.AI_API_KEY ? { authorization: `Bearer ${process.env.AI_API_KEY}` } : {}),
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: `${SYSTEM_PROMPT}\n\n${JSON_SHAPE}` },
        { role: 'user', content: userPrompt(kind, query) },
      ],
      // Widely supported; servers that do not know it ignore it, and the
      // prompt asks for JSON either way.
      response_format: { type: 'json_object' },
    }),
  })
  if (res.status === 429) throw new ProviderBusyError()
  if (!res.ok) throw new Error(`AI provider responded ${res.status}: ${(await res.text()).slice(0, 300)}`)

  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  const parsed = PlanSchema.safeParse({
    // Smaller models often leave out the newest field.
    languages: [],
    ...(extractJson(data.choices?.[0]?.message?.content ?? '') as object | null),
  })
  return parsed.success ? parsed.data : null
}
