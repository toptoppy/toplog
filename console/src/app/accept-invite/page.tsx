'use client'

import React, { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { ShieldCheck, ArrowRight } from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { Spinner } from '@astryxdesign/core/Spinner'

function AcceptInviteContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const { user, loading: authLoading } = useAuth()

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [joinedBlogId, setJoinedBlogId] = useState<number | null>(null)

  const handleAccept = async () => {
    if (!token) {
      setError('No invitation token provided in URL')
      return
    }

    setLoading(true)
    setError('')
    try {
      const member = await api.team.acceptInvite(token)
      setSuccess(true)
      setJoinedBlogId(member.blogId)
      setTimeout(() => {
        router.push(`/blogs/${member.blogId}`)
      }, 2000)
    } catch (err: any) {
      setError(err.message || 'Failed to accept invitation')
    } finally {
      setLoading(false)
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size="md" aria-label="Loading invitation" />
      </div>
    )
  }

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-console-paper p-6">
        <Card padding={8} className="w-full max-w-md text-center">
          <ShieldCheck className="h-12 w-12 text-blue-600 mx-auto mb-4" />
          <h1 className="text-xl font-bold text-slate-900 mb-2">Team Invitation</h1>
          <p className="text-sm text-slate-500 mb-6">
            You have been invited to collaborate on a blog. Please log in or register an account to join the publication.
          </p>
          <div className="flex flex-col gap-3">
            <Button
              label="Log in to accept"
              href={`/login?redirect=/accept-invite?token=${token || ''}`}
              as={Link}
              variant="primary"
              width="100%"
            />
            <Button
              label="Create an account"
              href={`/register?redirect=/accept-invite?token=${token || ''}`}
              as={Link}
              variant="secondary"
              width="100%"
            />
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-console-paper p-6">
      <Card padding={8} className="w-full max-w-md text-center">
        <div className="h-14 w-14 rounded-2xl bg-blue-50 text-blue-600 mx-auto flex items-center justify-center mb-4">
          <ShieldCheck className="h-8 w-8" />
        </div>

        <h1 className="text-xl font-bold text-slate-900 mb-2">Join Publication Team</h1>
        <p className="text-sm text-slate-500 mb-6">
          Logged in as <strong>{user.email}</strong>. Accept this invitation to join the team and access the publication studio.
        </p>

        {error && (
          <Banner status="error" title={error} container="card" />
        )}

        {success ? (
          <Banner
            status="success"
            title="Welcome to the team!"
            description="Redirecting you to the publication studio..."
            container="card"
          />
        ) : (
          <Button
            label="Accept Invitation & Join"
            onClick={handleAccept}
            variant="primary"
            isLoading={loading}
            isDisabled={!token || loading}
            icon={loading ? undefined : <ArrowRight className="h-4 w-4" />}
            width="100%"
          />
        )}
      </Card>
    </div>
  )
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={
      <div className="flex min-h-screen items-center justify-center">
        <Spinner size="md" aria-label="Loading invitation" />
      </div>
    }>
      <AcceptInviteContent />
    </Suspense>
  )
}
