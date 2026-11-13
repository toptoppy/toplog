'use client'

import React from 'react'
import {
  Sparkles,
  Key,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Trash2,
  Save,
  ExternalLink,
} from 'lucide-react'
import { Blog, AiStatus, AiTestResult } from '@/lib/types'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { IconButton } from '@astryxdesign/core/IconButton'
import { TextInput } from '@astryxdesign/core/TextInput'

export const PROVIDER_PRESETS = [
  {
    name: 'OpenRouter (Recommended)',
    id: 'openrouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.0-flash-001',
    placeholder: 'sk-or-v1-...',
    badge: 'Universal Router',
  },
  {
    name: 'OpenAI',
    id: 'openai',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    placeholder: 'sk-proj-...',
    badge: 'Direct OpenAI',
  },
  {
    name: 'Groq',
    id: 'groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    placeholder: 'gsk_...',
    badge: 'Ultra Fast LPU',
  },
  {
    name: 'DeepSeek',
    id: 'deepseek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    placeholder: 'sk-...',
    badge: 'DeepSeek V3',
  },
]

export const MODEL_SUGGESTIONS = [
  {
    model: 'google/gemini-2.0-flash-001',
    label: 'Gemini 2.0 Flash',
    desc: 'Fast, cheap & accurate',
  },
  {
    model: 'anthropic/claude-3.5-sonnet',
    label: 'Claude 3.5 Sonnet',
    desc: 'Top literary prose',
  },
  {
    model: 'deepseek/deepseek-chat',
    label: 'DeepSeek V3',
    desc: 'Smart & cost-efficient',
  },
  {
    model: 'meta-llama/llama-3.3-70b-instruct',
    label: 'Llama 3.3 70B',
    desc: 'Open weights powerhouse',
  },
  {
    model: 'openai/gpt-4o-mini',
    label: 'GPT-4o Mini',
    desc: 'Fast and reliable',
  },
]

interface AiSettingsTabProps {
  blog: Blog
  aiStatus: AiStatus | null
  aiApiKey: string
  setAiApiKey: (val: string) => void
  showAiKey: boolean
  setShowAiKey: (val: boolean) => void
  aiModel: string
  setAiModel: (val: string) => void
  aiBaseUrl: string
  setAiBaseUrl: (val: string) => void
  testingAi: boolean
  handleTestAiConnection: () => void
  savingAi: boolean
  handleSaveAiSettings: () => void
  handleClearCustomAiKey: () => void
  handleSelectProviderPreset: (preset: typeof PROVIDER_PRESETS[number]) => void
  aiSaveMessage: string
  aiSaveError: string
  aiTestResult: AiTestResult | null
}

export default function AiSettingsTab({
  blog,
  aiStatus,
  aiApiKey,
  setAiApiKey,
  showAiKey,
  setShowAiKey,
  aiModel,
  setAiModel,
  aiBaseUrl,
  setAiBaseUrl,
  testingAi,
  handleTestAiConnection,
  savingAi,
  handleSaveAiSettings,
  handleClearCustomAiKey,
  handleSelectProviderPreset,
  aiSaveMessage,
  aiSaveError,
  aiTestResult,
}: AiSettingsTabProps) {
  return (
    <div className="space-y-6">
      {/* Top Overview & Status Card */}
      <Card padding={6} className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-neutral-100">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-element bg-neutral-100 border border-neutral-200 text-neutral-900 shadow-astryx-low">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-neutral-900 tracking-tight">OpenRouter & LLM Engine</h3>
              <p className="text-xs text-neutral-500 mt-0.5">
                Powers 1-click multilingual translation and automated SEO optimization.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {blog?.hasCustomAiKey ? (
              <Badge
                label="Blog-Specific Key"
                icon={<Key className="h-3 w-3" />}
              />
            ) : (
              <Badge label="System Default (.env)" />
            )}
            <Badge
              label={aiStatus?.configured ? 'Connected' : 'Not Configured'}
              variant={aiStatus?.configured ? 'success' : 'neutral'}
              icon={
                <span
                  className={`h-2 w-2 rounded-full ${
                    aiStatus?.configured ? 'bg-emerald-500 animate-pulse' : 'bg-neutral-400'
                  }`}
                />
              }
            />
          </div>
        </div>

        {/* Status details grid */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-element border border-neutral-200 bg-neutral-50/60 p-4">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-400 block">
              Active Provider
            </span>
            <p className="mt-1.5 text-sm font-semibold text-neutral-900">{aiStatus?.provider || 'OpenRouter'}</p>
          </div>

          <div className="rounded-element border border-neutral-200 bg-neutral-50/60 p-4">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-400 block">
              Active Model
            </span>
            <p className="mt-1.5 text-xs font-mono font-medium text-neutral-900 truncate">
              {aiStatus?.model || 'google/gemini-2.0-flash-001'}
            </p>
          </div>

          <div className="rounded-element border border-neutral-200 bg-neutral-50/60 p-4">
            <span className="text-[10px] font-mono font-semibold uppercase tracking-wider text-neutral-400 block">
              API Endpoint
            </span>
            <p className="mt-1.5 text-xs font-mono text-neutral-600 truncate">
              {aiStatus?.baseUrl || 'https://openrouter.ai/api/v1'}
            </p>
          </div>
        </div>
      </Card>

      {/* Interactive Configuration Card */}
      <Card padding={6} className="space-y-6">
        <div>
          <h4 className="text-sm font-semibold text-neutral-900 tracking-tight">Blog AI Configuration</h4>
          <p className="text-xs text-neutral-500 mt-1">
            Configure your own API credentials for this blog or switch between AI providers.
          </p>
        </div>

        {/* Provider Presets */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase text-neutral-600 tracking-wider">
            Quick Provider Presets
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {PROVIDER_PRESETS.map((preset) => {
              const isSelected =
                aiBaseUrl === preset.baseUrl ||
                (!aiBaseUrl && preset.id === 'openrouter')
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectProviderPreset(preset)}
                  className={`flex flex-col text-left p-3 rounded-element border transition ${
                    isSelected
                      ? 'border-neutral-900 bg-neutral-100/70 shadow-astryx-low'
                      : 'border-neutral-200 bg-neutral-50/50 hover:border-neutral-300 hover:bg-neutral-50'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-semibold text-neutral-900">{preset.name.split(' ')[0]}</span>
                    {isSelected && <Check className="h-3.5 w-3.5 text-neutral-900" />}
                  </div>
                  <span className="text-[11px] text-neutral-500 mt-1">{preset.badge}</span>
                </button>
              )
            })}
          </div>
        </div>

        {/* API Key Input */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold uppercase text-neutral-600 tracking-wider">
              API Key
            </label>
            {blog?.hasCustomAiKey && (
              <span className="text-[11px] font-mono text-neutral-800 bg-neutral-100 px-2 py-0.5 rounded-inner border border-neutral-200">
                Saved Key Active
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1">
              <TextInput
                type={showAiKey ? 'text' : 'password'}
                isLabelHidden
                label="API key value"
                value={aiApiKey}
                onChange={setAiApiKey}
                placeholder={
                  blog?.hasCustomAiKey
                    ? blog.aiApiKey || '••••••••••••••••'
                    : 'sk-or-v1-xxxxxxxxxxxxxxxxxxxx'
                }
                htmlName="aiApiKey"
                description={
                  blog?.hasCustomAiKey
                    ? 'A custom key is saved. Leave blank or masked to keep it, or type a new key to update.'
                    : 'No custom key set. The blog uses the system environment variable default unless overridden here.'
                }
              />
            </div>
            <IconButton
              label={showAiKey ? 'Hide key' : 'Show key'}
              variant="ghost"
              icon={showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              onClick={() => setShowAiKey(!showAiKey)}
            />
            {aiApiKey && (
              <Button
                label="Clear"
                variant="ghost"
                size="sm"
                onClick={() => setAiApiKey('')}
              />
            )}
          </div>
        </div>

        {/* Model Identifier & Suggestions */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase text-neutral-600 tracking-wider">
            Model Identifier
          </label>
          <div className="max-w-xl">
            <TextInput
              type="text"
              isLabelHidden
              label="Model identifier"
              value={aiModel}
              onChange={setAiModel}
              placeholder="google/gemini-2.0-flash-001"
              htmlName="aiModel"
            />
          </div>

          <div className="pt-1">
            <span className="text-[11px] text-neutral-500 font-medium block mb-1.5">
              Recommended Model Suggestions (click to apply):
            </span>
            <div className="flex flex-wrap gap-2">
              {MODEL_SUGGESTIONS.map((item) => (
                <button
                  key={item.model}
                  type="button"
                  onClick={() => setAiModel(item.model)}
                  className={`inline-flex items-center gap-1.5 rounded-inner border px-2.5 py-1 text-xs transition ${
                    aiModel === item.model
                      ? 'border-neutral-900 bg-neutral-900 text-white shadow-astryx-low font-semibold'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-700 hover:border-neutral-300'
                  }`}
                >
                  <span>{item.label}</span>
                  <span className={`text-[10px] font-mono ${aiModel === item.model ? 'text-neutral-300' : 'text-neutral-400'}`}>({item.desc})</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Base URL (Optional) */}
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold uppercase text-neutral-600 tracking-wider">
            API Base URL (Optional)
          </label>
          <div className="max-w-xl">
            <TextInput
              type="text"
              isLabelHidden
              label="API base URL"
              value={aiBaseUrl}
              onChange={setAiBaseUrl}
              placeholder="https://openrouter.ai/api/v1"
              htmlName="aiBaseUrl"
              description="Leave empty to default to the OpenRouter gateway (https://openrouter.ai/api/v1)."
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="pt-4 border-t border-neutral-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Button
            label={testingAi ? 'Testing Live Connection...' : 'Test Connection'}
            variant="secondary"
            isLoading={testingAi}
            isDisabled={testingAi}
            icon={
              testingAi ? undefined : <RefreshCw className="h-3.5 w-3.5" />
            }
            onClick={handleTestAiConnection}
          />

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {blog?.hasCustomAiKey && (
              <Button
                label="Revert to Default"
                variant="secondary"
                isDisabled={savingAi}
                icon={<Trash2 className="h-3.5 w-3.5 text-red-500" />}
                onClick={handleClearCustomAiKey}
              />
            )}
            <Button
              label={savingAi ? 'Saving...' : 'Save AI Settings'}
              variant="primary"
              isLoading={savingAi}
              isDisabled={savingAi}
              icon={savingAi ? undefined : <Save className="h-3.5 w-3.5" />}
              onClick={handleSaveAiSettings}
            />
          </div>
        </div>

        {/* Feedback Alerts */}
        {aiSaveMessage && (
          <Banner
            status="success"
            title={aiSaveMessage}
            container="section"
          />
        )}
        {aiSaveError && (
          <Banner
            status="error"
            title={aiSaveError}
            container="section"
          />
        )}

        {/* Live Test Results Alert */}
        {aiTestResult && (
          <Banner
            status={aiTestResult.success ? 'success' : 'error'}
            title={aiTestResult.success ? 'Connection Verified Successfully' : 'Connection Failed'}
            description={
              <>
                <p>{aiTestResult.message || aiTestResult.error}</p>
                {aiTestResult.latencyMs && (
                  <span className="text-[11px] block mt-1.5">
                    Roundtrip latency: <strong className="font-mono">{aiTestResult.latencyMs}ms</strong> &bull; Tested model:{' '}
                    <code className="font-mono">{aiTestResult.model}</code>
                  </span>
                )}
              </>
            }
            container="section"
          />
        )}
      </Card>

      {/* OpenRouter Setup Guide Card */}
      <Card padding={6} className="space-y-4">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-neutral-700">
            About OpenRouter & LLM Integration
          </h4>
          <a
            href="https://openrouter.ai/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            <span>Get API Key</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>

        <div className="space-y-3 text-xs text-neutral-600 leading-relaxed">
          <p>
            OpenRouter is a unified AI router providing access to top models from Google, Anthropic, DeepSeek, Meta, and OpenAI under a single API key and billing account.
          </p>
          <p>
            In TopLog, your configured LLM powers:
          </p>
          <ul className="list-disc pl-5 space-y-1 text-neutral-700">
            <li><strong>Instant 1-Click Translation:</strong> Translate your posts and metadata across dozens of languages while preserving markdown and HTML formatting.</li>
            <li><strong>Automated SEO Optimization:</strong> Generate search-optimized meta titles, descriptions, and keywords directly inside the post editor.</li>
          </ul>
        </div>
      </Card>
    </div>
  )
}
