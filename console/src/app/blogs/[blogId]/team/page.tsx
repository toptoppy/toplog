'use client'

import React, { useEffect, useState } from 'react'
import { useParams } from 'next/navigation'
import { api } from '@/lib/api'
import { Blog, BlogMember, BlogInvite, BlogRole, TeamOverview } from '@/lib/types'
import {
  Shield,
  UserPlus,
  Trash2,
  Mail,
  Copy,
  Check,
} from 'lucide-react'
import { Badge } from '@astryxdesign/core/Badge'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog'
import { IconButton } from '@astryxdesign/core/IconButton'
import { Spinner } from '@astryxdesign/core/Spinner'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function TeamPage() {
  const params = useParams()
  const blogId = Number(params.blogId)

  const [blog, setBlog] = useState<Blog | null>(null)
  const [team, setTeam] = useState<TeamOverview | null>(null)
  const [loading, setLoading] = useState(true)

  // Invite modal state
  const [showInviteModal, setShowInviteModal] = useState(false)
  const [inviteEmail, setInviteEmail] = useState('')
  const [inviteRole, setInviteRole] = useState<BlogRole>('AUTHOR')
  const [inviting, setInviting] = useState(false)
  const [newInviteToken, setNewInviteToken] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const loadData = async () => {
    try {
      const [b, t] = await Promise.all([
        api.blogs.get(blogId),
        api.team.getOverview(blogId),
      ])
      setBlog(b)
      setTeam(t)
    } catch (err: any) {
      setError(err.message || 'Failed to load team data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (blogId) {
      loadData()
    }
  }, [blogId])

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteEmail.trim()) return

    setInviting(true)
    setError('')
    setMessage('')
    try {
      const invite = await api.team.invite(blogId, {
        email: inviteEmail.trim(),
        role: inviteRole,
      })
      setNewInviteToken(invite.token)
      setMessage(`Invitation created for ${invite.email}`)
      const t = await api.team.getOverview(blogId)
      setTeam(t)
    } catch (err: any) {
      setError(err.message || 'Failed to send invitation')
    } finally {
      setInviting(false)
    }
  }

  const handleUpdateRole = async (targetUserId: number, newRole: BlogRole) => {
    try {
      await api.team.updateRole(blogId, targetUserId, newRole)
      setMessage('Member role updated successfully')
      const t = await api.team.getOverview(blogId)
      setTeam(t)
    } catch (err: any) {
      setError(err.message || 'Failed to update member role')
    }
  }

  const handleRemoveMember = async (targetUserId: number, name: string) => {
    if (!confirm(`Are you sure you want to remove ${name} from this blog's team?`)) return

    try {
      await api.team.removeMember(blogId, targetUserId)
      setMessage('Member removed successfully')
      const t = await api.team.getOverview(blogId)
      setTeam(t)
    } catch (err: any) {
      setError(err.message || 'Failed to remove member')
    }
  }

  const handleRevokeInvite = async (inviteId: number) => {
    try {
      await api.team.revokeInvite(blogId, inviteId)
      setMessage('Invitation revoked')
      const t = await api.team.getOverview(blogId)
      setTeam(t)
    } catch (err: any) {
      setError(err.message || 'Failed to revoke invite')
    }
  }

  const copyInviteLink = (token: string) => {
    const link = `${window.location.origin}/accept-invite?token=${token}`
    navigator.clipboard.writeText(link)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading || !blog || !team) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner size="lg" label="Loading team..." />
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto space-y-8 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="rounded-xl bg-blue-50 p-2 text-blue-600">
              <Shield className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Team &amp; Permissions
              </h1>
              <p className="text-sm text-slate-500">
                Collaborate with authors, editors, and co-administrators on this publication.
              </p>
            </div>
          </div>
        </div>

        <Button
          label="Invite Member"
          variant="primary"
          icon={<UserPlus className="h-4 w-4" />}
          onClick={() => {
            setInviteEmail('')
            setInviteRole('AUTHOR')
            setNewInviteToken(null)
            setShowInviteModal(true)
          }}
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

      {/* Active Team Members */}
      <Card padding={0} className="overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Active Team ({team.members.length})</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Users with write or management access to this blog
            </p>
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {team.members.map((member) => {
            const isOwner = member.userId === blog.ownerId
            return (
              <div
                key={member.id}
                className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center uppercase text-sm">
                    {member.name.slice(0, 2)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">{member.name}</span>
                      {isOwner && (
                        <Badge label="PRIMARY OWNER" variant="warning" />
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{member.email}</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                  {isOwner ? (
                    <Badge label="ADMIN" variant="neutral" />
                  ) : (
                    <select
                      value={member.role}
                      onChange={(e) => handleUpdateRole(member.userId, e.target.value as BlogRole)}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold uppercase text-slate-700 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="AUTHOR">Author</option>
                      <option value="EDITOR">Editor</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  )}

                  {!isOwner && (
                    <IconButton
                      label="Remove member"
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 className="h-4 w-4" />}
                      tooltip="Remove member"
                      onClick={() => handleRemoveMember(member.userId, member.name)}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </Card>

      {/* Pending Invitations */}
      {team.pendingInvites.length > 0 && (
        <Card padding={0} className="overflow-hidden">
          <div className="p-6 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">
              Pending Invitations ({team.pendingInvites.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              These users were invited but have not yet accepted
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {team.pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 hover:bg-slate-50 transition"
              >
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-full bg-slate-100 text-slate-500 font-bold flex items-center justify-center">
                    <Mail className="h-5 w-5" />
                  </div>
                  <div>
                    <span className="font-semibold text-slate-900 text-sm">{invite.email}</span>
                    <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                      <span className="uppercase font-mono text-[10px] bg-slate-100 px-1.5 py-0.5 rounded">
                        {invite.role}
                      </span>
                      <span>•</span>
                      <span>Expires: {new Date(invite.expiresAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    label="Copy Token"
                    variant="secondary"
                    size="sm"
                    icon={<Copy className="h-3.5 w-3.5" />}
                    onClick={() => copyInviteLink(invite.token)}
                  />
                  <IconButton
                    label="Revoke invitation"
                    variant="ghost"
                    size="sm"
                    icon={<Trash2 className="h-4 w-4" />}
                    tooltip="Revoke invitation"
                    onClick={() => handleRevokeInvite(invite.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Invite Member Modal */}
      <Dialog
        isOpen={showInviteModal}
        onOpenChange={(open) => !open && setShowInviteModal(false)}
        purpose="form"
        width={448}
      >
        <DialogHeader
          title="Invite Team Member"
          subtitle="Grant collaborator permissions to this publication."
          onOpenChange={() => setShowInviteModal(false)}
          startContent={<UserPlus className="h-4 w-4 text-blue-600" />}
        />

        {newInviteToken ? (
          <div className="mt-4 space-y-4">
            <Banner
              status="success"
              title="Invitation Created!"
              description="Share this invitation token or direct link with your collaborator:"
              container="section"
            />

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={newInviteToken}
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono select-all focus:outline-none"
              />
              <Button
                label={copied ? 'Copied' : 'Copy'}
                variant="primary"
                size="sm"
                icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                onClick={() => copyInviteLink(newInviteToken)}
              />
            </div>

            <div className="flex justify-end pt-3">
              <Button
                label="Done"
                variant="primary"
                onClick={() => setShowInviteModal(false)}
              />
            </div>
          </div>
        ) : (
          <form onSubmit={handleInvite} className="mt-4 space-y-4">
            <TextInput
              type="email"
              label="Collaborator Email"
              isRequired
              value={inviteEmail}
              onChange={setInviteEmail}
              placeholder="teammate@company.com"
              htmlName="inviteEmail"
            />

            <div>
              <label className="block text-xs font-semibold uppercase text-slate-700 mb-1">
                Role &amp; Permissions
              </label>
              <select
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as BlogRole)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
              >
                <option value="AUTHOR">Author - Can create, write, and manage own posts</option>
                <option value="EDITOR">Editor - Can publish posts, manage tags &amp; comments</option>
                <option value="ADMIN">Admin - Full access to blog settings, team &amp; webhooks</option>
              </select>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
              <Button
                label="Cancel"
                variant="ghost"
                onClick={() => setShowInviteModal(false)}
              />
              <Button
                label={inviting ? 'Generating...' : 'Generate Invite'}
                variant="primary"
                type="submit"
                isLoading={inviting}
                isDisabled={!inviteEmail.trim()}
                icon={inviting ? undefined : <UserPlus className="h-4 w-4" />}
              />
            </div>
          </form>
        )}
      </Dialog>
    </div>
  )
}
