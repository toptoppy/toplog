'use client'

import React, { useEffect, useState, useRef } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Blog, AiStatus, AiTestResult, VerifyDomainResult } from '@/lib/types'
import {
  Save,
  Palette,
  Code2,
  Settings as SettingsIcon,
  Plug,
} from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'
import GeneralDomainTab from '@/components/settings/GeneralDomainTab'
import BrandingTab from '@/components/settings/BrandingTab'
import CodeInjectionTab from '@/components/settings/CodeInjectionTab'
import AiSettingsTab, { PROVIDER_PRESETS } from '@/components/settings/AiSettingsTab'

const settingsSections = [
  { value: 'general', label: 'General', Icon: SettingsIcon },
  { value: 'branding', label: 'Appearance', Icon: Palette },
  { value: 'code', label: 'Code', Icon: Code2 },
  { value: 'ai', label: 'AI provider', Icon: Plug },
] as const

type SettingsSection = typeof settingsSections[number]['value']

export default function BlogSettingsPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const faviconInputRef = useRef<HTMLInputElement>(null)

  const [blog, setBlog] = useState<Blog | null>(null)
  const [activeTab, setActiveTab] = useState<SettingsSection>('general')

  // AI Connection State
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [aiStatusError, setAiStatusError] = useState(false)
  const [testingAi, setTestingAi] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<AiTestResult | null>(null)
  const [aiApiKey, setAiApiKey] = useState('')
  const [draftBaseUrl, setAiBaseUrl] = useState<string | null>(null)
  const [draftModel, setAiModel] = useState<string | null>(null)
  const [savingAi, setSavingAi] = useState(false)
  const [aiSaveMessage, setAiSaveMessage] = useState('')
  const [aiSaveError, setAiSaveError] = useState('')

  // General state
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [customDomain, setCustomDomain] = useState('')
  const [defaultLanguage, setDefaultLanguage] = useState('en')
  const [themeName, setThemeName] = useState('default')
  const [darkModeEnabled, setDarkModeEnabled] = useState(true)

  // Branding state
  const [accentColor, setAccentColor] = useState('#2563eb')
  const [fontFamily, setFontFamily] = useState('Inter')
  const [logoUrl, setLogoUrl] = useState('')
  const [faviconUrl, setFaviconUrl] = useState('')

  // Code injection state
  const [codeHead, setCodeHead] = useState('')
  const [codeFoot, setCodeFoot] = useState('')

  const [saving, setSaving] = useState(false)
  const [exportingArchive, setExportingArchive] = useState(false)
  const [verifyingDomain, setVerifyingDomain] = useState(false)
  const [domainVerifyResult, setDomainVerifyResult] = useState<VerifyDomainResult | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.blogs
      .get(blogId)
      .then((b) => {
        setBlog(b)
        setTitle(b.title)
        setDescription(b.description || '')
        setCustomDomain(b.customDomain || '')
        setDefaultLanguage(b.defaultLanguage)
        setThemeName(b.themeName)
        setAccentColor(b.accentColor || '#2563eb')
        setFontFamily(b.fontFamily || 'Inter')
        setLogoUrl(b.logoUrl || '')
        setFaviconUrl(b.faviconUrl || '')
        setCodeHead(b.codeHead || '')
        setCodeFoot(b.codeFoot || '')
        setDarkModeEnabled(b.darkModeEnabled ?? true)
        setAiApiKey('')
        setAiBaseUrl(null)
        setAiModel(null)
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))

    void refreshAiStatus()
  }, [blogId])

  async function refreshAiStatus() {
    setAiStatusError(false)
    try {
      setAiStatus(await api.ai.status(blogId))
    } catch {
      setAiStatus(null)
      setAiStatusError(true)
    }
  }

  const effectiveBlogUrl = blog?.hasCustomAiKey ? blog.aiBaseUrl || aiStatus?.baseUrl || '' : ''
  const effectiveBlogModel = blog?.hasCustomAiKey ? blog.aiModel || aiStatus?.model || '' : ''
  const aiBaseUrl = draftBaseUrl ?? effectiveBlogUrl
  const aiModel = draftModel ?? effectiveBlogModel

  const editAiField = (setter: (value: string) => void) => (value: string) => {
    setter(value)
    setAiTestResult(null)
    setAiSaveMessage('')
    setAiSaveError('')
  }

  const getAiOverride = () => {
    const apiKey = aiApiKey.trim()
    const baseUrl = aiBaseUrl.trim().replace(/\/+$/, '')
    const model = aiModel.trim()
    if (!baseUrl || !model) throw new Error('Enter the API base URL and model ID')
    let url: URL
    try {
      url = new URL(baseUrl)
    } catch {
      throw new Error('Enter a valid API base URL, such as https://api.example.com/v1')
    }
    if (url.protocol !== 'https:' || url.username || url.password ||
        url.search || url.hash || /\/chat\/completions$/i.test(url.pathname)) {
      throw new Error('Enter an HTTPS API root without credentials, query parameters, or /chat/completions')
    }
    if (!apiKey && (!blog?.hasCustomAiKey || effectiveBlogUrl.replace(/\/+$/, '') !== baseUrl)) {
      throw new Error('Enter an API key for this endpoint')
    }
    if (apiKey.includes('••••')) throw new Error('Enter the API key from your provider')
    return { baseUrl, model, ...(apiKey ? { apiKey } : {}) }
  }

  const handleTestAiConnection = async () => {
    setTestingAi(true)
    setAiTestResult(null)
    setAiSaveError('')
    setAiSaveMessage('')
    try {
      const usesSystem = !blog?.hasCustomAiKey && !aiApiKey.trim() && !aiBaseUrl.trim() && !aiModel.trim()
      const payload = usesSystem ? {} : getAiOverride()
      const res = await api.ai.test(blogId, payload)
      setAiTestResult(res)
    } catch (err: any) {
      setAiTestResult({
        success: false,
        provider: aiStatus?.provider || 'Custom provider',
        model: aiModel.trim() || aiStatus?.model || '',
        error: err.message || 'Connection test failed',
      })
    } finally {
      setTestingAi(false)
    }
  }

  const handleSaveAiSettings = async () => {
    setSavingAi(true)
    setAiSaveError('')
    setAiSaveMessage('')
    try {
      const override = getAiOverride()
      const updated = await api.blogs.update(blogId, {
        aiApiKey: override.apiKey,
        aiBaseUrl: override.baseUrl,
        aiModel: override.model,
      })
      setBlog(updated)
      setAiApiKey('')
      setAiBaseUrl(updated.aiBaseUrl || '')
      setAiModel(updated.aiModel || '')
      setAiSaveMessage('AI settings saved')
      await refreshAiStatus()
    } catch (err: any) {
      setAiSaveError(err.message || 'Failed to save AI configuration')
    } finally {
      setSavingAi(false)
    }
  }

  const handleClearCustomAiKey = async () => {
    if (!confirm('Are you sure you want to remove the custom AI API key and revert to the system default configuration?')) {
      return
    }
    setSavingAi(true)
    setAiSaveError('')
    setAiSaveMessage('')
    setAiTestResult(null)
    try {
      const updated = await api.blogs.update(blogId, {
        aiApiKey: '',
        aiBaseUrl: '',
        aiModel: '',
      })
      setBlog(updated)
      setAiApiKey('')
      setAiBaseUrl('')
      setAiModel('')
      setAiSaveMessage('System default restored')
      await refreshAiStatus()
    } catch (err: any) {
      setAiSaveError(err.message || 'Failed to reset AI settings')
    } finally {
      setSavingAi(false)
    }
  }

  const handleSelectProvider = (baseUrl: string) => {
    editAiField(setAiBaseUrl)(baseUrl)
    setAiModel(PROVIDER_PRESETS.find((preset) => preset.baseUrl === baseUrl)?.defaultModel || '')
    setAiApiKey('')
  }

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    type: 'logo' | 'favicon'
  ) => {
    const file = e.target.files?.[0]
    if (!file) return

    try {
      const res = await api.media.upload(blogId, file)
      if (type === 'logo') {
        setLogoUrl(res.url)
      } else {
        setFaviconUrl(res.url)
      }
      setMessage(`${type === 'logo' ? 'Logo' : 'Favicon'} uploaded! Click Save to apply.`)
    } catch (err: any) {
      setError(err.message || 'File upload failed')
    }
  }

  const handleExportArchive = async () => {
    setExportingArchive(true)
    setError('')
    setMessage('')
    try {
      await api.exportArchive(blogId, blog?.subdomain || 'blog')
      setMessage('Blog archive (.zip) generated and downloaded successfully!')
    } catch (err: any) {
      setError(err.message || 'Failed to export blog archive')
    } finally {
      setExportingArchive(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setMessage('')
    setSaving(true)

    try {
      const updated = await api.blogs.update(blogId, {
        title,
        description,
        customDomain: customDomain.trim() ? customDomain.trim() : undefined,
        defaultLanguage,
        themeName,
        accentColor,
        fontFamily,
        logoUrl: logoUrl.trim() || undefined,
        faviconUrl: faviconUrl.trim() || undefined,
        codeHead,
        codeFoot,
        darkModeEnabled,
        aiApiKey: aiApiKey.trim() || undefined,
        aiBaseUrl: aiBaseUrl.trim() || undefined,
        aiModel: aiModel.trim() || undefined,
      })
      setBlog(updated)
      setMessage('Blog settings saved successfully!')
    } catch (err: any) {
      setError(err.message || 'Failed to update settings')
    } finally {
      setSaving(false)
    }
  }

  const handleVerifyDomain = async () => {
    setVerifyingDomain(true)
    setError('')
    setDomainVerifyResult(null)
    try {
      const res = await api.domains.verify(blogId)
      setDomainVerifyResult(res)
      const b = await api.blogs.get(blogId)
      setBlog(b)
    } catch (err: any) {
      setError(err.message || 'Domain DNS verification check failed')
    } finally {
      setVerifyingDomain(false)
    }
  }

  if (loading || !blog) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="md" aria-label="Loading settings" />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-8">
      <div>
        <h1 className="text-2xl font-semibold text-console-ink">Blog settings</h1>
        <p className="mt-1 text-sm text-console-muted">
          Manage your blog’s domain, appearance, code, and AI provider.
        </p>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}
      {message && (
        <Banner status="success" title={message} container="section" />
      )}

      <div className="space-y-2 sm:hidden">
        <label htmlFor="settings-section" className="block text-sm font-medium text-console-ink">Settings section</label>
        <select
          id="settings-section"
          value={activeTab}
          onChange={(event) => setActiveTab(event.target.value as SettingsSection)}
          className="min-h-10 w-full rounded-element border border-stone-500 bg-console-panel px-3 text-sm text-console-ink"
        >
          {settingsSections.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div className="hidden sm:block">
        <SegmentedControl
          label="Settings sections"
          value={activeTab}
          onChange={(value) => setActiveTab(value as SettingsSection)}
        >
          {settingsSections.map(({ value, label, Icon }) => (
            <SegmentedControlItem key={value} value={value} label={label} icon={<Icon className="h-4 w-4" />} />
          ))}
        </SegmentedControl>
      </div>

      <form onSubmit={activeTab === 'ai' ? (event) => {
        event.preventDefault()
        if (!testingAi && !savingAi) void handleSaveAiSettings()
      } : handleSubmit} className="space-y-6">
        {/* TAB 1: General & Domain */}
        {activeTab === 'general' && (
          <GeneralDomainTab
            blog={blog}
            title={title}
            setTitle={setTitle}
            description={description}
            setDescription={setDescription}
            customDomain={customDomain}
            setCustomDomain={setCustomDomain}
            defaultLanguage={defaultLanguage}
            setDefaultLanguage={setDefaultLanguage}
            themeName={themeName}
            setThemeName={setThemeName}
            verifyingDomain={verifyingDomain}
            handleVerifyDomain={handleVerifyDomain}
            domainVerifyResult={domainVerifyResult}
            exportingArchive={exportingArchive}
            handleExportArchive={handleExportArchive}
          />
        )}

        {/* TAB 2: Branding & Appearance */}
        {activeTab === 'branding' && (
          <BrandingTab
            logoUrl={logoUrl}
            setLogoUrl={setLogoUrl}
            faviconUrl={faviconUrl}
            setFaviconUrl={setFaviconUrl}
            logoInputRef={logoInputRef}
            faviconInputRef={faviconInputRef}
            handleFileUpload={handleFileUpload}
            accentColor={accentColor}
            setAccentColor={setAccentColor}
            fontFamily={fontFamily}
            setFontFamily={setFontFamily}
            darkModeEnabled={darkModeEnabled}
            setDarkModeEnabled={setDarkModeEnabled}
          />
        )}

        {/* TAB 3: Code Injection */}
        {activeTab === 'code' && (
          <CodeInjectionTab
            codeHead={codeHead}
            setCodeHead={setCodeHead}
            codeFoot={codeFoot}
            setCodeFoot={setCodeFoot}
          />
        )}

        {/* TAB 4: AI & OpenRouter Connection */}
        {activeTab === 'ai' && (
          <AiSettingsTab
            hasCustomKey={Boolean(blog.hasCustomAiKey)}
            aiStatus={aiStatus}
            statusError={aiStatusError}
            aiApiKey={aiApiKey}
            setAiApiKey={editAiField(setAiApiKey)}
            aiModel={aiModel}
            setAiModel={editAiField(setAiModel)}
            aiBaseUrl={aiBaseUrl}
            setAiBaseUrl={editAiField(setAiBaseUrl)}
            testingAi={testingAi}
            handleTestAiConnection={handleTestAiConnection}
            savingAi={savingAi}
            handleSaveAiSettings={handleSaveAiSettings}
            handleClearCustomAiKey={handleClearCustomAiKey}
            handleSelectProvider={handleSelectProvider}
            aiSaveMessage={aiSaveMessage}
            aiSaveError={aiSaveError}
            aiTestResult={aiTestResult}
          />
        )}

        {activeTab !== 'ai' && (
          <div className="pt-2 flex justify-end">
            <Button
              type="submit"
              label={saving ? 'Saving settings' : 'Save Settings'}
              variant="primary"
              isLoading={saving}
              isDisabled={saving}
              icon={saving ? undefined : <Save className="h-4 w-4" />}
            />
          </div>
        )}
      </form>
    </div>
  )
}
