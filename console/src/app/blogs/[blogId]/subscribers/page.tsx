'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Subscriber, Newsletter } from '@/lib/types'
import {
  Users,
  Plus,
  Mail,
  Trash2,
  UserCheck,
  UserX,
  History,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { EmptyState } from '@astryxdesign/core/EmptyState'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { Tab, TabList } from '@astryxdesign/core/TabList'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function SubscribersPage() {
  const params = useParams()
  const blogId = Number(params.blogId)

  const [activeTab, setActiveTab] = useState<'subscribers' | 'history'>('subscribers')
  const [subscribers, setSubscribers] = useState<Subscriber[]>([])
  const [newsletters, setNewsletters] = useState<Newsletter[]>([])
  const [loading, setLoading] = useState(true)
  const [searchQuery, setSearchQuery] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Add Subscriber Modal
  const [showAddModal, setShowAddModal] = useState(false)
  const [newEmail, setNewEmail] = useState('')
  const [newName, setNewName] = useState('')
  const [adding, setAdding] = useState(false)

  const fetchData = async () => {
    try {
      const [subs, news] = await Promise.all([
        api.subscribers.list(blogId),
        api.newsletters.list(blogId),
      ])
      setSubscribers(subs)
      setNewsletters(news)
    } catch (err: any) {
      setError(err.message || 'Failed to load subscribers')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [blogId])

  const handleAddSubscriber = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newEmail.trim()) return

    setAdding(true)
    setError('')
    setMessage('')

    try {
      const created = await api.subscribers.create(blogId, {
        email: newEmail.trim(),
        name: newName.trim() || undefined,
        status: 'ACTIVE',
      })
      setSubscribers((prev) => [created, ...prev])
      setShowAddModal(false)
      setNewEmail('')
      setNewName('')
      setMessage('Subscriber added successfully!')
    } catch (err: any) {
      setError(err.message || 'Failed to add subscriber')
    } finally {
      setAdding(false)
    }
  }

  const handleDeleteSubscriber = async (subId: number) => {
    if (!confirm('Are you sure you want to delete this subscriber?')) return
    try {
      await api.subscribers.delete(blogId, subId)
      setSubscribers((prev) => prev.filter((s) => s.id !== subId))
      setMessage('Subscriber removed.')
    } catch (err: any) {
      setError(err.message || 'Failed to delete subscriber')
    }
  }

  const activeCount = subscribers.filter((s) => s.status === 'ACTIVE').length
  const unsubscribedCount = subscribers.filter((s) => s.status === 'UNSUBSCRIBED').length

  const filteredSubscribers = subscribers.filter((s) => {
    const q = searchQuery.toLowerCase().trim()
    if (!q) return true
    return (
      s.email.toLowerCase().includes(q) ||
      (s.name && s.name.toLowerCase().includes(q))
    )
  })

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Spinner size="md" aria-label="Loading subscribers" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <Users className="h-6 w-6 text-blue-600" />
            Members & Newsletters
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage your audience, collect email subscribers, and monitor dispatched campaigns.
          </p>
        </div>

        <Button
          label="Add Subscriber"
          variant="primary"
          icon={<Plus className="h-4 w-4" />}
          onClick={() => setShowAddModal(true)}
        />
      </div>

      {error && (
        <Banner status="error" title={error} container="section" />
      )}

      {message && (
        <Banner status="success" title={message} container="section" />
      )}

      {/* Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card padding={5}>
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
            <span>Total Audience</span>
            <Users className="h-4 w-4 text-blue-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{subscribers.length}</div>
          <div className="text-xs text-slate-400 mt-1">Registered email subscribers</div>
        </Card>

        <Card padding={5}>
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
            <span>Active Subscribers</span>
            <UserCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-600">{activeCount}</div>
          <div className="text-xs text-slate-400 mt-1">{unsubscribedCount} unsubscribed</div>
        </Card>

        <Card padding={5}>
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase mb-1">
            <span>Newsletters Sent</span>
            <Mail className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900">{newsletters.length}</div>
          <div className="text-xs text-slate-400 mt-1">Dispatched to subscribers</div>
        </Card>
      </div>

      {/* Tabs */}
      <TabList
        value={activeTab}
        onChange={(v) => setActiveTab(v as 'subscribers' | 'history')}
        hasDivider
      >
        <Tab
          value="subscribers"
          label={`Subscribers (${subscribers.length})`}
          icon={<Users className="h-4 w-4" />}
        />
        <Tab
          value="history"
          label={`Campaign History (${newsletters.length})`}
          icon={<History className="h-4 w-4" />}
        />
      </TabList>

      {/* Tab 1: Subscribers List */}
      {activeTab === 'subscribers' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex-1 max-w-sm">
              <TextInput
                type="text"
                label="Search subscribers"
                isLabelHidden
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search by email or name..."
                htmlName="subscriberSearch"
                width="100%"
              />
            </div>
          </div>

          <Card padding={0} className="overflow-hidden">
            {filteredSubscribers.length === 0 ? (
              <EmptyState
                isCompact
                title={
                  subscribers.length === 0
                    ? 'No subscribers yet'
                    : 'No subscribers match your search filter.'
                }
                description={
                  subscribers.length === 0
                    ? 'Readers can subscribe directly from your blog footer!'
                    : undefined
                }
              />
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                  <tr>
                    <th className="p-3.5 pl-5">Subscriber</th>
                    <th className="p-3.5">Status</th>
                    <th className="p-3.5">Subscribed Date</th>
                    <th className="p-3.5 pr-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubscribers.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70 transition">
                      <td className="p-3.5 pl-5">
                        <div className="font-semibold text-slate-900">{sub.email}</div>
                        {sub.name && (
                          <div className="text-[11px] text-slate-400">{sub.name}</div>
                        )}
                      </td>
                      <td className="p-3.5">
                        <Badge
                          label={sub.status}
                          variant={sub.status === 'ACTIVE' ? 'success' : 'neutral'}
                          icon={
                            sub.status === 'ACTIVE' ? (
                              <UserCheck className="h-3 w-3" />
                            ) : (
                              <UserX className="h-3 w-3" />
                            )
                          }
                        />
                      </td>
                      <td className="p-3.5 text-slate-500">
                        {new Date(sub.createdAt).toLocaleDateString()}
                      </td>
                      <td className="p-3.5 pr-5 text-right">
                        <IconButton
                          label="Delete subscriber"
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 className="h-4 w-4" />}
                          tooltip="Delete subscriber"
                          onClick={() => handleDeleteSubscriber(sub.id)}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {/* Tab 2: Campaign History */}
      {activeTab === 'history' && (
        <div className="space-y-4">
          <Card padding={0} className="overflow-hidden">
            {newsletters.length === 0 ? (
              <EmptyState
                isCompact
                icon={<Mail className="h-8 w-8 text-slate-300" />}
                title="No newsletters sent yet"
                description="You can dispatch an email newsletter to your active subscribers directly from the Post Studio!"
              />
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold uppercase">
                  <tr>
                    <th className="p-3.5 pl-5">Subject</th>
                    <th className="p-3.5">Recipients</th>
                    <th className="p-3.5 pr-5">Dispatched At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {newsletters.map((n) => (
                    <tr key={n.id} className="hover:bg-slate-50/70 transition">
                      <td className="p-3.5 pl-5 font-semibold text-slate-900">
                        {n.subject}
                      </td>
                      <td className="p-3.5 text-slate-600 font-medium">
                        {n.recipientCount} subscriber(s)
                      </td>
                      <td className="p-3.5 pr-5 text-slate-500">
                        {new Date(n.sentAt).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {/* Add Subscriber Modal */}
      <Dialog
        isOpen={showAddModal}
        onOpenChange={(open) => !open && setShowAddModal(false)}
        purpose="form"
        width={448}
      >
        <DialogHeader
          title="Add New Subscriber"
          subtitle="Manually register a reader into this blog's active newsletter audience."
          onOpenChange={() => setShowAddModal(false)}
        />

        <form onSubmit={handleAddSubscriber} className="mt-4 space-y-4">
          <TextInput
            type="email"
            label="Email Address"
            isRequired
            placeholder="subscriber@example.com"
            value={newEmail}
            onChange={setNewEmail}
            htmlName="newSubscriberEmail"
            width="100%"
          />

          <TextInput
            type="text"
            label="Full Name (Optional)"
            isOptional
            placeholder="Alex Doe"
            value={newName}
            onChange={setNewName}
            htmlName="newSubscriberName"
            width="100%"
          />

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <Button
              label="Cancel"
              variant="ghost"
              isDisabled={adding}
              onClick={() => setShowAddModal(false)}
            />
            <Button
              label={adding ? 'Adding...' : 'Add Subscriber'}
              variant="primary"
              type="submit"
              isLoading={adding}
              isDisabled={adding || !newEmail.trim()}
            />
          </div>
        </form>
      </Dialog>
    </div>
  )
}
