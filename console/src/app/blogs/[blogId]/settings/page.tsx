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
  Sparkles,
} from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { SegmentedControl, SegmentedControlItem } from '@astryxdesign/core/SegmentedControl'
import { Spinner } from '@astryxdesign/core/Spinner'
import GeneralDomainTab from '@/components/settings/GeneralDomainTab'
import BrandingTab from '@/components/settings/BrandingTab'
import CodeInjectionTab from '@/components/settings/CodeInjectionTab'
import AiSettingsTab, { PROVIDER_PRESETS } from '@/components/settings/AiSettingsTab'

export default function BlogSettingsPage() {
  const params = useParams()
  const blogId = Number(params.blogId)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const faviconInputRef = useRef<HTMLInputElement>(null)

  const [blog, setBlog] = useState<Blog | null>(null)
  const [activeTab, setActiveTab] = useState<'general' | 'branding' | 'code' | 'ai'>('general')

  // AI Connection State
  const [aiStatus, setAiStatus] = useState<AiStatus | null>(null)
  const [testingAi, setTestingAi] = useState(false)
  const [aiTestResult, setAiTestResult] = useState<AiTestResult | null>(null)
  const [aiApiKey, setAiApiKey] = useState('')
  const [aiBaseUrl, setAiBaseUrl] = useState('')
  const [aiModel, setAiModel] = useState('')
  const [showAiKey, setShowAiKey] = useState(false)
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
        setAiApiKey(b.aiApiKey || '')
        setAiBaseUrl(b.aiBaseUrl || '')
        setAiModel(b.aiModel || '')
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false))

    api.ai.status(blogId).then(setAiStatus).catch(console.error)
  }, [blogId])

  const handleTestAiConnection = async () => {
    setTestingAi(true)
    setAiTestResult(null)
    try {
      const payload: { apiKey?: string; baseUrl?: string; model?: string } = {}
      if (aiApiKey && !aiApiKey.includes('••••')) {
        payload.apiKey = aiApiKey.trim()
      }
      if (aiBaseUrl.trim()) {
        payload.baseUrl = aiBaseUrl.trim()
      }
      if (aiModel.trim()) {
        payload.model = aiModel.trim()
      }
      const res = await api.ai.test(blogId, payload)
      setAiTestResult(res)
    } catch (err: any) {
      setAiTestResult({
        success: false,
        provider: aiStatus?.provider || 'OpenRouter',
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
      const updated = await api.blogs.update(blogId, {
        aiApiKey: aiApiKey.trim(),
        aiBaseUrl: aiBaseUrl.trim(),
        aiModel: aiModel.trim(),
      })
      setBlog(updated)
      setAiApiKey(updated.aiApiKey || '')
      setAiBaseUrl(updated.aiBaseUrl || '')
      setAiModel(updated.aiModel || '')
      setAiSaveMessage('AI configuration saved successfully!')
      const newStatus = await api.ai.status(blogId)
      setAiStatus(newStatus)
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
      setAiSaveMessage('Custom AI key removed. Reverted to system default settings.')
      const newStatus = await api.ai.status(blogId)
      setAiStatus(newStatus)
    } catch (err: any) {
      setAiSaveError(err.message || 'Failed to reset AI settings')
    } finally {
      setSavingAi(false)
    }
  }

  const handleSelectProviderPreset = (preset: typeof PROVIDER_PRESETS[number]) => {
    setAiBaseUrl(preset.baseUrl)
    if (!aiModel || PROVIDER_PRESETS.some((p) => p.defaultModel === aiModel)) {
      setAiModel(preset.defaultModel)
    }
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
    <div className="w-full max-w-5xl mx-auto p-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-neutral-900">Blog Settings</h1>
        <p className="text-xs text-neutral-500 mt-1">
          Customize your domain, theme branding, typography, and inject tracking codes.
        </p>
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}
      {message && (
        <Banner status="success" title={message} container="section" />
      )}

      {/* Astryx Segmented Tabs */}
      <SegmentedControl
        label="Settings sections"
        value={activeTab}
        onChange={(v) => setActiveTab(v as 'general' | 'branding' | 'code' | 'ai')}
        size="sm"
      >
        <SegmentedControlItem value="general" label="General & Domain" icon={<SettingsIcon className="h-3.5 w-3.5" />} />
        <SegmentedControlItem value="branding" label="Branding & Appearance" icon={<Palette className="h-3.5 w-3.5" />} />
        <SegmentedControlItem value="code" label="Code Injection" icon={<Code2 className="h-3.5 w-3.5" />} />
        <SegmentedControlItem value="ai" label="AI & OpenRouter" icon={<Sparkles className="h-3.5 w-3.5 text-blue-600" />} />
      </SegmentedControl>

      <form onSubmit={handleSubmit} className="space-y-6">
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
            blog={blog}
            aiStatus={aiStatus}
            aiApiKey={aiApiKey}
            setAiApiKey={setAiApiKey}
            showAiKey={showAiKey}
            setShowAiKey={setShowAiKey}
            aiModel={aiModel}
            setAiModel={setAiModel}
            aiBaseUrl={aiBaseUrl}
            setAiBaseUrl={setAiBaseUrl}
            testingAi={testingAi}
            handleTestAiConnection={handleTestAiConnection}
            savingAi={savingAi}
            handleSaveAiSettings={handleSaveAiSettings}
            handleClearCustomAiKey={handleClearCustomAiKey}
            handleSelectProviderPreset={handleSelectProviderPreset}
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
