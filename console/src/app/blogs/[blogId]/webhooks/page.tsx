'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Webhook, WebhookDelivery, TestWebhookResult } from '@/lib/types'
import {
  Webhook as WebhookIcon,
  Plus,
  Play,
  History,
  Trash2,
  Edit2,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Copy,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextInput } from '@astryxdesign/core/TextInput'

const AVAILABLE_EVENTS = [
  { id: 'post.published', label: 'Post Published', desc: 'Triggered when a post or variant is published' },
  { id: 'post.updated', label: 'Post Updated', desc: 'Triggered when an existing post draft or variant is modified' },
  { id: 'post.deleted', label: 'Post Deleted', desc: 'Triggered when a post is removed' },
]

export default function WebhooksPage() {
  const params = useParams()
  const blogId = Number(params.blogId)

  const [webhooks, setWebhooks] = useState<Webhook[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Create / Edit Modal State
  const [showModal, setShowModal] = useState(false)
  const [editingWebhook, setEditingWebhook] = useState<Webhook | null>(null)
  const [modalUrl, setModalUrl] = useState('')
  const [modalSecret, setModalSecret] = useState('')
  const [modalEvents, setModalEvents] = useState<string[]>([
    'post.published',
    'post.updated',
    'post.deleted',
  ])
  const [modalIsActive, setModalIsActive] = useState(true)
  const [saving, setSaving] = useState(false)

  // Test Ping State
  const [testingId, setTestingId] = useState<number | null>(null)
  const [testResult, setTestResult] = useState<{
    webhookId: number
    result: TestWebhookResult
  } | null>(null)

  // Deliveries History Modal State
  const [activeHistoryWebhook, setActiveHistoryWebhook] = useState<Webhook | null>(null)
  const [deliveries, setDeliveries] = useState<WebhookDelivery[]>([])
  const [loadingDeliveries, setLoadingDeliveries] = useState(false)
  const [expandedDeliveryId, setExpandedDeliveryId] = useState<number | null>(null)

  const loadWebhooks = async () => {
    try {
      const data = await api.webhooks.list(blogId)
      setWebhooks(data)
    } catch (err: any) {
      setError(err.message || 'Failed to load webhooks')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWebhooks()
  }, [blogId])

  const openCreateModal = () => {
    setEditingWebhook(null)
    setModalUrl('')
    setModalSecret('')
    setModalEvents(['post.published', 'post.updated', 'post.deleted'])
    setModalIsActive(true)
    setShowModal(true)
  }

  const openEditModal = (wh: Webhook) => {
    setEditingWebhook(wh)
    setModalUrl(wh.url)
    setModalSecret(wh.secret)
    setModalEvents(wh.events)
    setModalIsActive(wh.isActive)
    setShowModal(true)
  }

  const handleSaveWebhook = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!modalUrl.trim()) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      if (editingWebhook) {
        const updated = await api.webhooks.update(blogId, editingWebhook.id, {
          url: modalUrl.trim(),
          secret: modalSecret.trim() || undefined,
          events: modalEvents,
          isActive: modalIsActive,
        })
        setWebhooks((prev) =>
          prev.map((w) => (w.id === updated.id ? updated : w))
        )
        setMessage('Webhook updated successfully!')
      } else {
        const created = await api.webhooks.create(blogId, {
          url: modalUrl.trim(),
          secret: modalSecret.trim() || undefined,
          events: modalEvents,
          isActive: modalIsActive,
        })
        setWebhooks((prev) => [created, ...prev])
        setMessage('Webhook created successfully!')
      }
      setShowModal(false)
    } catch (err: any) {
      setError(err.message || 'Failed to save webhook')
    } finally {
      setSaving(false)
    }
  }

  const handleDeleteWebhook = async (whId: number) => {
    if (!confirm('Are you sure you want to delete this webhook?')) return
    try {
      await api.webhooks.delete(blogId, whId)
      setWebhooks((prev) => prev.filter((w) => w.id !== whId))
      setMessage('Webhook deleted!')
    } catch (err: any) {
      setError(err.message || 'Failed to delete webhook')
    }
  }

  const handleTestPing = async (whId: number) => {
    setTestingId(whId)
    setTestResult(null)
    setError('')
    try {
      const res = await api.webhooks.test(blogId, whId)
      setTestResult({ webhookId: whId, result: res })
    } catch (err: any) {
      setError(err.message || 'Failed to send test ping')
    } finally {
      setTestingId(null)
    }
  }

  const openDeliveriesModal = async (wh: Webhook) => {
    setActiveHistoryWebhook(wh)
    setLoadingDeliveries(true)
    setDeliveries([])
    setExpandedDeliveryId(null)
    try {
      const list = await api.webhooks.deliveries(blogId, wh.id)
      setDeliveries(list)
    } catch (err: any) {
      setError(err.message || 'Failed to fetch deliveries')
    } finally {
      setLoadingDeliveries(false)
    }
  }

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text)
    setMessage('Copied secret to clipboard!')
    setTimeout(() => setMessage(''), 3000)
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="md" label="Loading webhooks..." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <WebhookIcon className="h-6 w-6 text-blue-600" />
            Outgoing Webhooks
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Send real-time HTTP payloads to external endpoints (Zapier, n8n, Slack, Discord, or your API) with HMAC-SHA256 signatures.
          </p>
        </div>
        <Button
          label="Add Webhook"
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          onClick={openCreateModal}
        />
      </div>

      {error && (
        <Banner
          status="error"
          title={error}
          container="section"
        />
      )}

      {message && (
        <Banner
          status="success"
          title={message}
          container="section"
        />
      )}

      {/* Webhooks List */}
      {webhooks.length === 0 ? (
        <Card padding={0} className="rounded-2xl border-dashed p-12">
          <EmptyState
            title="No Webhooks Configured"
            description="Connect your blog to external automation tools to receive instant notifications when posts are published or updated."
            icon={<WebhookIcon className="h-12 w-12 text-slate-300" />}
            actions={
              <Button
                label="Create Your First Webhook"
                variant="primary"
                size="sm"
                icon={<Plus className="h-4 w-4" />}
                onClick={openCreateModal}
              />
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {webhooks.map((wh) => (
            <Card key={wh.id} padding={5} className="space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge
                      label={wh.isActive ? 'Active' : 'Disabled'}
                      variant={wh.isActive ? 'success' : 'neutral'}
                    />
                    <span className="font-mono text-sm font-semibold text-slate-900 break-all">
                      {wh.url}
                    </span>
                  </div>

                  {/* Events Badges */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {wh.events.map((ev) => (
                      <span
                        key={ev}
                        className="rounded bg-blue-50 text-blue-700 border border-blue-100 px-2 py-0.5 text-xs font-mono font-medium"
                      >
                        {ev}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 self-end lg:self-center">
                  <Button
                    label={testingId === wh.id ? 'Sending...' : 'Test Ping'}
                    variant="secondary"
                    size="sm"
                    icon={<Play className="h-3.5 w-3.5 text-emerald-600" />}
                    isLoading={testingId === wh.id}
                    tooltip="Send immediate test ping payload"
                    onClick={() => handleTestPing(wh.id)}
                  />

                  <Button
                    label="Logs"
                    variant="secondary"
                    size="sm"
                    icon={<History className="h-3.5 w-3.5 text-indigo-600" />}
                    tooltip="View delivery logs & payloads"
                    onClick={() => openDeliveriesModal(wh)}
                  />

                  <IconButton
                    label="Edit webhook"
                    variant="ghost"
                    size="sm"
                    icon={<Edit2 className="h-3.5 w-3.5" />}
                    tooltip="Edit Webhook"
                    onClick={() => openEditModal(wh)}
                  />

                  <IconButton
                    label="Delete webhook"
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    tooltip="Delete Webhook"
                    onClick={() => handleDeleteWebhook(wh.id)}
                  />
                </div>
              </div>

              {/* Secret display & Test result banner */}
              <div className="border-t border-slate-100 pt-3 flex flex-col sm:flex-row sm:items-center justify-between text-xs text-slate-500 gap-2">
                <div className="flex items-center gap-1.5 font-mono bg-slate-50 px-2.5 py-1 rounded border border-slate-200 w-fit">
                  <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
                  <span className="text-slate-400">Secret:</span>
                  <span className="font-semibold text-slate-700">{wh.secret}</span>
                  <IconButton
                    label="Copy secret"
                    variant="ghost"
                    size="sm"
                    icon={<Copy className="h-3 w-3" />}
                    tooltip="Copy Secret"
                    onClick={() => copyToClipboard(wh.secret)}
                  />
                </div>

                <span className="text-[11px] text-slate-400">
                  Headers: <code className="text-slate-600">X-Webhook-Signature: sha256=...</code>
                </span>
              </div>

              {/* Test Result Banner */}
              {testResult?.webhookId === wh.id && (
                <Banner
                  status={testResult.result.success ? 'success' : 'error'}
                  title={
                    <span className="flex items-center gap-1.5">
                      {testResult.result.success ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <AlertCircle className="h-4 w-4" />
                      )}
                      Test Ping {testResult.result.success ? 'Delivered' : 'Failed'}
                    </span>
                  }
                  description={
                    <span>
                      <span className="font-mono text-[11px]">
                        HTTP {testResult.result.statusCode || 'N/A'} &bull;{' '}
                        {testResult.result.durationMs}ms
                      </span>
                      {testResult.result.errorMessage && (
                        <span className="mt-1 block font-mono text-[11px] text-red-600">
                          Error: {testResult.result.errorMessage}
                        </span>
                      )}
                    </span>
                  }
                  container="section"
                />
              )}
            </Card>
          ))}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Dialog
        isOpen={showModal}
        onOpenChange={(open) => !open && setShowModal(false)}
        purpose="form"
        width={512}
      >
        <DialogHeader
          title={editingWebhook ? 'Edit Webhook' : 'Add New Webhook'}
          subtitle="We will send a POST request with an HMAC-SHA256 signature whenever the chosen events fire."
          onOpenChange={() => setShowModal(false)}
          startContent={<WebhookIcon className="h-4 w-4 text-blue-600" />}
        />

        <form onSubmit={handleSaveWebhook} className="mt-4 space-y-4">
          <TextInput
            type="url"
            label="Payload URL"
            isRequired
            placeholder="https://example.com/api/webhooks/blog"
            value={modalUrl}
            onChange={setModalUrl}
            htmlName="webhookUrl"
          />

          <TextInput
            type="text"
            label="Signing Secret (Optional)"
            placeholder="Leave empty to auto-generate a secure random key"
            value={modalSecret}
            onChange={setModalSecret}
            htmlName="webhookSecret"
          />

          <div>
            <label className="block text-xs font-semibold uppercase text-slate-600 mb-1.5">
              Subscribed Events
            </label>
            <div className="space-y-2">
              {AVAILABLE_EVENTS.map((ev) => {
                const checked = modalEvents.includes(ev.id)
                return (
                  <label
                    key={ev.id}
                    className="flex items-start gap-2.5 rounded-lg border border-slate-200 p-2.5 hover:bg-slate-50 cursor-pointer transition"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setModalEvents((prev) => [...prev, ev.id])
                        } else {
                          setModalEvents((prev) =>
                            prev.filter((id) => id !== ev.id)
                          )
                        }
                      }}
                      className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <div>
                      <span className="block text-xs font-bold text-slate-800">
                        {ev.label} <code className="text-slate-400 font-normal">({ev.id})</code>
                      </span>
                      <span className="block text-[11px] text-slate-500">
                        {ev.desc}
                      </span>
                    </div>
                  </label>
                )
              })}
            </div>
          </div>

          <div>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={modalIsActive}
                onChange={(e) => setModalIsActive(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span className="text-xs font-medium text-slate-700">
                Enable webhook immediately
              </span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              label="Cancel"
              variant="ghost"
              isDisabled={saving}
              onClick={() => setShowModal(false)}
            />
            <Button
              label={saving ? 'Saving...' : editingWebhook ? 'Update Webhook' : 'Create Webhook'}
              variant="primary"
              type="submit"
              isLoading={saving}
              isDisabled={modalEvents.length === 0}
            />
          </div>
        </form>
      </Dialog>

      {/* Deliveries History Modal */}
      <Dialog
        isOpen={!!activeHistoryWebhook}
        onOpenChange={(open) => !open && setActiveHistoryWebhook(null)}
        purpose="info"
        width={640}
        maxHeight="85dvh"
      >
        <DialogHeader
          title="Recent Webhook Deliveries"
          subtitle={activeHistoryWebhook?.url}
          onOpenChange={() => setActiveHistoryWebhook(null)}
          startContent={<History className="h-4 w-4 text-indigo-600" />}
        />

        <div className="overflow-y-auto py-4 space-y-3">
          {loadingDeliveries ? (
            <div className="flex h-32 items-center justify-center">
              <Spinner size="sm" label="Loading deliveries..." />
            </div>
          ) : deliveries.length === 0 ? (
            <div className="text-center py-8 text-xs text-slate-400">
              No delivery logs recorded yet. Try sending a &quot;Test Ping&quot; or publishing a post!
            </div>
          ) : (
            deliveries.map((del) => {
              const isExpanded = expandedDeliveryId === del.id
              const isSuccess = del.responseStatus && del.responseStatus >= 200 && del.responseStatus < 300
              return (
                <div
                  key={del.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 overflow-hidden text-xs"
                >
                  <button
                    onClick={() => setExpandedDeliveryId(isExpanded ? null : del.id)}
                    className="w-full p-3 flex items-center justify-between hover:bg-slate-100/60 transition text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-bold font-mono ${
                          isSuccess
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-800'
                        }`}
                      >
                        {del.responseStatus || 'ERR'}
                      </span>
                      <span className="font-mono font-semibold text-slate-800">
                        {del.event}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 text-slate-400 text-[11px]">
                      <span>{del.durationMs}ms</span>
                      <span>{new Date(del.createdAt).toLocaleTimeString()}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </div>
                  </button>

                  {isExpanded && (
                    <div className="p-3 border-t border-slate-200 bg-white space-y-3 font-mono text-[11px]">
                      <div>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                          Payload Sent:
                        </span>
                        <pre className="p-2.5 rounded bg-slate-900 text-slate-200 overflow-x-auto text-[11px]">
                          {(() => {
                            try {
                              return JSON.stringify(JSON.parse(del.payload), null, 2)
                            } catch {
                              return del.payload
                            }
                          })()}
                        </pre>
                      </div>

                      {del.responseBody && (
                        <div>
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                            Response Body:
                          </span>
                          <pre className="p-2.5 rounded bg-slate-100 text-slate-700 overflow-x-auto text-[11px]">
                            {del.responseBody}
                          </pre>
                        </div>
                      )}

                      {del.errorMessage && (
                        <div>
                          <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider block mb-1">
                            Delivery Error:
                          </span>
                          <div className="p-2 rounded bg-red-50 text-red-700">
                            {del.errorMessage}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </Dialog>
    </div>
  )
}
