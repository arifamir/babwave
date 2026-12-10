import { createFileRoute } from '@tanstack/react-router'

/** For uptime checks: confirms the server is answering and says whether AI picks is configured. */
export const Route = createFileRoute('/api/health')({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          {
            ok: true,
            ai: process.env.AI_BASE_URL ? 'openai-compatible' : process.env.ANTHROPIC_API_KEY ? 'claude' : null,
          },
          { headers: { 'cache-control': 'no-store' } },
        ),
    },
  },
})
