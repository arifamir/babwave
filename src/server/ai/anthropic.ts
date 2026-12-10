import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { PlanSchema, ProviderBusyError, SYSTEM_PROMPT, userPrompt } from './plan'
import type { Plan } from './plan'

/** Claude, through the official SDK. Reads ANTHROPIC_API_KEY from the environment. */
export async function planWithClaude(kind: string, query: string): Promise<Plan | null> {
  try {
    // One retry and a firm timeout: a visitor is waiting on this.
    const client = new Anthropic({ timeout: 30_000, maxRetries: 1 })
    const response = await client.messages.parse({
      model: process.env.AI_MODEL ?? 'claude-opus-5-5',
      max_tokens: 2000,
      // A small extraction task: the lowest effort is plenty.
      output_config: { effort: 'low', format: zodOutputFormat(PlanSchema) },
      system: SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userPrompt(kind, query) }],
    })
    return response.stop_reason === 'refusal' ? null : response.parsed_output
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) throw new ProviderBusyError()
    if (error instanceof Anthropic.APIError) {
      throw new Error(`Claude API error ${error.status}: ${error.message}`)
    }
    throw error
  }
}
