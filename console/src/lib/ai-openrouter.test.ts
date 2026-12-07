import { describe, it, expect, beforeAll } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

/**
 * AI integration tests for TopLog's chat-completion provider.
 *
 * Mirrors the contract of `backend/src/main/kotlin/com/app/service/AiService.kt`:
 *  - `callChatCompletion`: POST {baseUrl}/chat/completions with Bearer auth,
 *    TopLog attribution headers (HTTP-Referer, X-Title) and temperature 0.3.
 *  - `testConnection`: system prompt asks for a "CONNECTED" reply.
 *  - `translate`: system prompt forces a JSON-only output which must parse.
 *
 * The backend accepts any OpenAI-compatible gateway (OpenRouter, OpenAI, Groq,
 * DeepSeek, OmniRoute, ...), so these tests must not assume the OpenRouter URL
 * shape or an `sk-or-v1-` key.
 *
 * Configuration comes from the environment (AI_API_KEY / AI_BASE_URL / AI_MODEL,
 * with OPENROUTER_API_KEY / OPENROUTER_BASE_URL as fallbacks), the gitignored
 * `.env.ai.local` file, or the repository's `.env.app` file, exactly like the
 * dockerised backend reads them.
 *
 * The network round-trips are opt-in (`AI_LIVE_TESTS=1`) so the default suite is
 * deterministic and offline-safe; the config-shape test always runs.
 */

interface EnvConfig {
  apiKey: string | null
  model: string
  baseUrl: string
}

function envFileCandidates(): string[] {
  return [
    // gitignored local AI secrets, preferred over the tracked .env.app template
    resolve(__dirname, '../../.env.ai.local'),
    resolve(process.cwd(), '../.env.ai.local'),
    resolve(process.cwd(), '.env.ai.local'),
    resolve(__dirname, '../../.env.app'),
    resolve(process.cwd(), '../.env.app'),
    resolve(process.cwd(), '.env.app'),
  ]
}

function readFromEnvFiles(varName: string): string | null {
  for (const p of envFileCandidates()) {
    if (existsSync(p)) {
      const match = readFileSync(p, 'utf8').match(new RegExp(`^${varName}=(.+)$`, 'm'))
      if (match && match[1].trim()) return match[1].trim()
    }
  }
  return null
}

function firstValue(...names: string[]): string | null {
  for (const name of names) {
    const fromEnv = process.env[name]
    if (fromEnv && fromEnv.trim()) return fromEnv.trim()
    const fromFile = readFromEnvFiles(name)
    if (fromFile) return fromFile
  }
  return null
}

function loadEnvConfig(): EnvConfig {
  const apiKey = firstValue('AI_API_KEY', 'OPENROUTER_API_KEY')

  return {
    apiKey,
    // Must match AppConfig.resolveAiSettings defaults: an OpenRouter key with no
    // explicit gateway falls back to OpenRouter.
    model: firstValue('AI_MODEL') || 'google/gemini-2.0-flash-001',
    baseUrl: firstValue('AI_BASE_URL', 'OPENROUTER_BASE_URL') || 'https://openrouter.ai/api/v1',
  }
}

const env = loadEnvConfig()
const hasKey = Boolean(env.apiKey)
const liveTests = process.env.AI_LIVE_TESTS === '1' && hasKey

// Mirrors AiService.callChatCompletion
async function callChatCompletion(
  systemPrompt: string,
  userPrompt: string,
  options: { model?: string; key?: string } = {}
): Promise<{ status: number; content: string | null; raw: string }> {
  const response = await fetch(`${env.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${options.key ?? env.apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'https://localhost',
      'X-Title': 'TopLog',
    },
    body: JSON.stringify({
      model: options.model ?? env.model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      // Reasoning-capable models spend budget before emitting content; a tiny
      // cap yields `content: null`, so keep the same explicit ceiling the
      // backend uses.
      max_tokens: 4096,
    }),
  })
  const raw = await response.text()
  let content: string | null = null
  try {
    const json = JSON.parse(raw)
    content = json?.choices?.[0]?.message?.content ?? null
  } catch {
    content = null
  }
  return { status: response.status, content, raw }
}

// Mirrors AiService.extractJson
function extractJson(rawText: string): string {
  const trimmed = rawText.trim()
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) return trimmed

  const fencedRegex = /```(?:json)?\s*([\s\S]*?)\s*```/
  const match = fencedRegex.exec(trimmed)
  if (match) return match[1].trim()

  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.substring(firstBrace, lastBrace + 1)
  }
  return trimmed
}

describe('TopLog AI provider config', () => {
  it('resolves an OpenAI-compatible base URL and model without assuming a vendor', () => {
    // Works for OpenRouter, OpenAI, Groq, DeepSeek and self-hosted gateways.
    expect(env.baseUrl).toMatch(/^https?:\/\//)
    expect(env.baseUrl).not.toMatch(/\/$/)
    expect(env.model.trim().length).toBeGreaterThan(0)
    // A missing key is a valid local state; the backend reports "not configured".
    if (env.apiKey) expect(env.apiKey.length).toBeGreaterThan(10)
  })
})

describe.skipIf(!liveTests)('TopLog AI integration (live network)', () => {
  beforeAll(() => {
    if (!liveTests) return
    // eslint-disable-next-line no-console
    console.log(
      `AI integration: model=${env.model} baseUrl=${env.baseUrl} key=${env.apiKey!.slice(0, 8)}...`
    )
  })

  it(
    'passes the backend testConnection handshake (reply CONNECTED)',
    async () => {
      let res = await callChatCompletion(
        "You are an AI assistant. Reply with only 'CONNECTED'.",
        'Test connection'
      )
      // Free-tier models occasionally rate-limit; retry once like a real client would.
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 5_000))
        res = await callChatCompletion(
          "You are an AI assistant. Reply with only 'CONNECTED'.",
          'Test connection'
        )
      }
      expect(res.status).toBe(200)
      expect(res.content).not.toBeNull()
      expect(res.content!.toUpperCase()).toContain('CONNECTED')
    },
    120_000
  )

  it(
    'translates a small post and returns the AiTranslationResult JSON schema',
    async () => {
      const systemPrompt = [
        'You are a professional blog translator and localization expert.',
        "Translate the following blog post title, meta description, and HTML content into the target language: 'th'.",
        'CRITICAL RULES:',
        '1. Maintain ALL HTML tags (<p>, <h2>, <strong>, <code>, <pre>, <blockquote>, <a>, <img>, etc.) exactly as they are.',
        '2. Do not alter URLs in links or images.',
        '3. Generate a clean, URL-friendly slug using only lowercase ASCII letters, numbers, and hyphens (transliterate non-Latin titles, e.g. "sawasdee-lok").',
        '4. Output ONLY a valid JSON object with the following schema:',
        '{',
        '   "title": "Translated Title",',
        '   "slug": "translated-slug",',
        '   "description": "Translated Meta Description",',
        '   "contentHtml": "Translated HTML content"',
        '}',
      ].join('\n')
      const userPrompt = [
        'Source Title: Hello World',
        'Source Description: A first post',
        'Source HTML:',
        '<h2>Hello</h2><p>This is my <strong>first</strong> post on TopLog.</p>',
      ].join('\n')

      let res = await callChatCompletion(systemPrompt, userPrompt)
      // Free-tier models occasionally rate-limit; retry once like a real client would.
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 5_000))
        res = await callChatCompletion(systemPrompt, userPrompt)
      }
      expect(res.status).toBe(200)
      expect(res.content).not.toBeNull()

      const json = JSON.parse(extractJson(res.content!))
      expect(json.title).toBeTruthy()
      // Slug must be URL-friendly; some models transliterate imperfectly, so only
      // assert the shape essentials.
      expect(typeof json.slug).toBe('string')
      expect(json.slug.length).toBeGreaterThan(0)
      expect(json.slug).not.toMatch(/\s/)
      expect(json.contentHtml).toContain('<')
    },
    180_000
  )
})
