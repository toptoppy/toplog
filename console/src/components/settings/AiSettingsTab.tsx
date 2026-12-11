'use client'

import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { TextInput } from '@astryxdesign/core/TextInput'
import type { AiStatus, AiTestResult } from '@/lib/types'

export const PROVIDER_PRESETS = [
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', defaultModel: 'gpt-4o-mini' },
  { name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1' },
]

interface AiSettingsTabProps {
  hasCustomKey: boolean
  aiStatus: AiStatus | null
  statusError: boolean
  aiApiKey: string
  setAiApiKey: (value: string) => void
  aiModel: string
  setAiModel: (value: string) => void
  aiBaseUrl: string
  setAiBaseUrl: (value: string) => void
  testingAi: boolean
  handleTestAiConnection: () => void
  savingAi: boolean
  handleSaveAiSettings: () => void
  handleClearCustomAiKey: () => void
  handleSelectProvider: (baseUrl: string) => void
  aiSaveMessage: string
  aiSaveError: string
  aiTestResult: AiTestResult | null
}

export default function AiSettingsTab({
  hasCustomKey, aiStatus, statusError, aiApiKey, setAiApiKey, aiModel, setAiModel,
  aiBaseUrl, setAiBaseUrl, testingAi, handleTestAiConnection, savingAi,
  handleSaveAiSettings, handleClearCustomAiKey, handleSelectProvider, aiSaveMessage,
  aiSaveError, aiTestResult,
}: AiSettingsTabProps) {
  const busy = testingAi || savingAi
  const preset = PROVIDER_PRESETS.find(({ baseUrl }) => baseUrl === aiBaseUrl.trim().replace(/\/+$/, ''))

  return (
    <div className="max-w-3xl space-y-6">
      <Card padding={6} className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-console-ink">Active configuration</h2>
          <p className="mt-1 text-sm leading-relaxed text-console-muted">
            TopLog uses this provider for post translation and SEO suggestions.
          </p>
        </div>
        {aiStatus ? (
          <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[9rem_minmax(0,1fr)]">
            <dt className="font-medium">Source</dt>
            <dd>{aiStatus.isCustom ? 'Blog override' : 'System default'} · {aiStatus.configured ? 'Configured' : 'No API key configured'}</dd>
            <dt className="font-medium">Provider</dt>
            <dd>{aiStatus.provider}</dd>
            <dt className="font-medium">API base URL</dt>
            <dd className="break-all font-mono text-console-muted">{aiStatus.baseUrl}</dd>
            <dt className="font-medium">Model ID</dt>
            <dd className="break-all font-mono text-console-muted">{aiStatus.model}</dd>
          </dl>
        ) : (
          <p role="status" className="text-sm text-console-muted">
            {statusError ? 'Couldn’t load the active configuration' : 'Loading active configuration…'}
          </p>
        )}
      </Card>

      <Card padding={6} className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-console-ink">AI provider</h2>
          <p className="mt-1 text-sm leading-relaxed text-console-muted">
            Configure an OpenAI-compatible endpoint for this blog, or keep using the system default.
          </p>
        </div>

        <fieldset disabled={busy} className="min-w-0 space-y-4">
          <div className="space-y-2">
            <label htmlFor="ai-provider" className="block text-sm font-medium">Provider</label>
            <select
              id="ai-provider"
              value={preset?.baseUrl ?? ''}
              onChange={(event) => handleSelectProvider(event.target.value)}
              className="min-h-10 w-full rounded-element border border-stone-500 bg-white px-3 text-sm text-console-ink"
            >
              <option value="">Custom (OpenAI-compatible)</option>
              {PROVIDER_PRESETS.map(({ name, baseUrl }) => (
                <option key={baseUrl} value={baseUrl}>{name}</option>
              ))}
            </select>
          </div>
          <TextInput
            label="API base URL"
            htmlName="aiBaseUrl"
            value={aiBaseUrl}
            onChange={setAiBaseUrl}
            placeholder="https://api.example.com/v1"
            description="Use the provider’s API root. TopLog adds /chat/completions."
          />
          <TextInput
            label="Model ID"
            htmlName="aiModel"
            value={aiModel}
            onChange={setAiModel}
            description="Enter the exact model ID shown by your provider."
          />
          <TextInput
            type="password"
            label="API key"
            htmlName="aiApiKey"
            value={aiApiKey}
            onChange={setAiApiKey}
            description={hasCustomKey
              ? 'A key is saved. Leave this blank to keep it for the same endpoint.'
              : 'A blog override requires its own key. Leave all three fields blank to test the system default.'}
          />
        </fieldset>

        <div className="flex flex-wrap gap-2 border-t border-console-line pt-4">
          <Button type="submit" variant="primary" label="Save settings" isLoading={savingAi} isDisabled={busy} />
          <Button type="button" variant="secondary" label="Test connection" onClick={handleTestAiConnection} isLoading={testingAi} isDisabled={busy} />
          {hasCustomKey && (
            <Button type="button" variant="ghost" label="Use system default" onClick={handleClearCustomAiKey} isDisabled={busy} />
          )}
        </div>

        <div aria-live="polite">
          {aiSaveMessage && <Banner status="success" title={aiSaveMessage} container="section" />}
          {aiTestResult?.success && (
            <Banner
              status="success"
              title="Test passed"
              description={`${aiTestResult.model}${aiTestResult.latencyMs == null ? '' : ` · ${aiTestResult.latencyMs} ms`}`}
              container="section"
            />
          )}
        </div>
        {aiSaveError && <div role="alert"><Banner status="error" title={aiSaveError} container="section" /></div>}
        {aiTestResult && !aiTestResult.success && (
          <div role="alert">
            <Banner status="error" title="Connection test failed" description={aiTestResult.error} container="section" />
          </div>
        )}
      </Card>
    </div>
  )
}
