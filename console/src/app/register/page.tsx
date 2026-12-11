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

export default function RegisterPage() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!name.trim() || !email.trim() || !password) {
      setError('Please complete all required fields.')
      return
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setLoading(true)

    try {
      const res = await api.auth.register({ name, email, password })
      login(res.token, res.user)
    } catch (err: any) {
      setError(err.message || 'Failed to register')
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
          <h1 className="text-xl font-bold tracking-tight text-zinc-900">Create Author Account</h1>
          <p className="text-xs text-zinc-500 mt-1">
            Start publishing with isolated multi-tenant workspaces
          </p>
        </div>

        {error && (
          <Banner
            status="error"
            title={error}
            container="section"
            dismissLabel="Dismiss registration error"
          />
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <TextInput
            type="text"
            label="Full Name"
            value={name}
            onChange={setName}
            placeholder="Alex Rivers"
            autoComplete="name"
            isRequired
            htmlName="name"
          />

          <TextInput
            type="email"
            label="Email Address"
            value={email}
            onChange={setEmail}
            placeholder="alex@example.com"
            autoComplete="email"
            isRequired
            htmlName="email"
          />

          <TextInput
            type="password"
            label="Password"
            value={password}
            onChange={setPassword}
            placeholder="At least 6 characters"
            description="Use at least 6 characters."
            autoComplete="new-password"
            isRequired
            htmlName="password"
          />

          <Button
            label="Create Account"
            variant="primary"
            type="submit"
            isLoading={loading}
            isDisabled={loading}
            width="100%"
          />
        </form>

        <p className="mt-6 text-center text-xs text-zinc-500">
          Already have an account?{' '}
          <Link href="/login" className="font-semibold text-zinc-900 hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  )
}
