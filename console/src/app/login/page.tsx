'use client'

import { useState } from 'react'
import Link from 'next/link'
import { api } from '@/lib/api'
import { useAuth } from '@/lib/auth-context'
import { Sparkles } from 'lucide-react'
import { Banner } from '@astryxdesign/core/Banner'
import { Button } from '@astryxdesign/core/Button'
import { Card } from '@astryxdesign/core/Card'
import { TextInput } from '@astryxdesign/core/TextInput'

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      const res = await api.auth.login({ email, password })
      login(res.token, res.user)
    } catch (err: any) {
      setError(err.message || 'Failed to login')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-console-paper p-4">
      <Card padding={8} className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center mb-8">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-zinc-900 text-white shadow-sm ring-1 ring-zinc-700/60 mb-4">
            <Sparkles className="h-5 w-5 text-blue-400" />
          </div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">Sign in to TopLog</h1>
          <p className="text-xs text-zinc-500 mt-1">
            Access your multi-tenant publications and studio
          </p>
        </div>

        {error && (
          <Banner
            status="error"
            title={error}
            container="section"
            dismissLabel="Dismiss sign-in error"
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <TextInput
            type="email"
            label="Email Address"
            value={email}
            onChange={setEmail}
            placeholder="author@example.com"
            autoComplete="email"
            isRequired
            htmlName="email"
          />

          <TextInput
            type="password"
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="••••••••"
            autoComplete="current-password"
            isRequired
            htmlName="password"
          />

          <Button
            label="Sign In"
            variant="primary"
            type="submit"
            isLoading={loading}
            width="100%"
          />
        </form>

        <p className="mt-6 text-center text-xs text-zinc-500">
          Don&apos;t have an account?{' '}
          <Link href="/register" className="font-semibold text-zinc-900 hover:underline">
            Register here
          </Link>
        </p>
      </Card>
    </div>
  )
}
