'use client'

import { useEffect, useRef, useState } from 'react'
import { api, type PostContentDraft, type WritingFeedback, type WritingProfile, type WritingSource } from '@/lib/api'
import { getLanguageOption } from '@/lib/constants'
import type { AiStatus } from '@/lib/types'
import { Button } from '@astryxdesign/core/Button'
import { CheckboxInput } from '@astryxdesign/core/CheckboxInput'
import { TextArea } from '@astryxdesign/core/TextArea'

interface Props {
  blogId: number
  draft: PostContentDraft
  provider: AiStatus | null
}

const blankProfile: WritingProfile = { sourceIds: [], observations: [], preferences: '' }

export default function WritingStylePanel({ blogId, draft, provider }: Props) {
  const lang = draft.languageCode
  const [articles, setArticles] = useState<WritingSource[]>([])
  const [profile, setProfile] = useState<WritingProfile>(blankProfile)
  const [sourceIds, setSourceIds] = useState<number[]>([])
  const [feedback, setFeedback] = useState<{ key: string; result: WritingFeedback } | null>(null)
  const [savedProfileHasExamples, setSavedProfileHasExamples] = useState(false)
  const [busyState, setBusyState] = useState<{ context: string; label: string } | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loadedContext, setLoadedContext] = useState<string | null>(null)
  const context = JSON.stringify([blogId, lang])
  const snapshot = JSON.stringify([draft.title, draft.contentHtml])
  const feedbackKey = JSON.stringify([context, snapshot])
  const latest = useRef(feedbackKey)
  latest.current = feedbackKey
  const latestContext = useRef(context)
  latestContext.current = context
  const currentFeedback = feedback?.key === feedbackKey ? feedback.result : null
  const loaded = loadedContext === context
  const busy = busyState?.context === context ? busyState.label : ''
  const aiEnabled = provider?.configured && provider.editorialEnabled === true && provider.writingStyleEnabled === true

  useEffect(() => {
    const controller = new AbortController()
    setLoadedContext(null)
    setArticles([])
    setProfile(blankProfile)
    setSourceIds([])
    setFeedback(null)
    setSavedProfileHasExamples(false)
    setError('')
    setMessage('')
    api.ai.writingStyle(blogId, lang, controller.signal).then(result => {
      if (controller.signal.aborted) return
      const saved = result.profile ?? blankProfile
      const available = new Set(result.articles.map(article => article.postId))
      const savedSourceIds = saved.sourceIds.filter(id => available.has(id))
      const savedObservations = saved.observations.filter(item => available.has(item.postId))
      setArticles(result.articles)
      setProfile({
        ...saved,
        sourceIds: savedSourceIds,
        observations: savedObservations,
      })
      setSavedProfileHasExamples(savedSourceIds.length >= 2 && savedObservations.length > 0)
      setSourceIds(savedSourceIds)
      setLoadedContext(context)
    }, failure => {
      if (!controller.signal.aborted) setError(failure.message)
    })
    return () => controller.abort()
  }, [blogId, context, lang])

  async function run(label: string, action: (isCurrent: () => boolean) => Promise<void>) {
    const actionContext = context
    setBusyState({ context: actionContext, label })
    setError('')
    setMessage('')
    try {
      await action(() => latestContext.current === actionContext)
    } catch (failure) {
      if (latestContext.current === actionContext) {
        setError(failure instanceof Error ? failure.message : 'Could not complete the writing-style action.')
      }
    } finally {
      setBusyState(value => value?.context === actionContext ? null : value)
    }
  }

  function changeSource(id: number, selected: boolean) {
    setSourceIds(value => selected ? [...value, id] : value.filter(item => item !== id))
    if (!selected) {
      setProfile(value => ({
        ...value,
        sourceIds: value.sourceIds.filter(item => item !== id),
        observations: value.observations.filter(item => item.postId !== id),
      }))
    }
  }

  return (
    <details className="rounded-element border border-console-line bg-console-panel p-3 text-sm text-console-ink">
      <summary className="cursor-pointer font-semibold">Writing style and feedback · {getLanguageOption(lang).label}</summary>
      {!loaded && !error && <p role="status" className="mt-3 text-console-muted">
        Loading the {getLanguageOption(lang).label} writing profile…
      </p>}
      <fieldset hidden={!loaded} disabled={!loaded || Boolean(busy)} aria-busy={Boolean(busy)} className="mt-3 space-y-3">
        <legend className="sr-only">Writing style profile</legend>
        <p className="text-console-muted">Your profile is private to your account, this blog, and this language.</p>
        <p className="text-console-muted">{!provider?.configured
          ? 'Configure an AI provider to generate a profile or review this draft.'
          : provider.editorialEnabled !== true
            ? 'AI editing is disabled for this blog.'
            : provider.writingStyleEnabled !== true
              ? 'AI writing-style tools are disabled for this blog.'
              : `${provider.provider} receives selected published samples when you generate a profile, or the draft text when you request feedback.`}</p>
        {loaded && !savedProfileHasExamples && (
          <p role="status" className="text-console-muted">
            {articles.length < 2
              ? `Fewer than two published ${getLanguageOption(lang).label} samples are available. Draft reviews will use general editorial feedback.`
              : `No saved ${getLanguageOption(lang).label} style examples are available. Draft reviews will use general editorial feedback.`}
          </p>
        )}
        <p className="font-medium">Published samples (select 2–5)</p>
        <ul className="max-h-40 space-y-1 overflow-auto">
          {articles.map(article => <li key={article.postId}>
            <CheckboxInput
              label={article.title}
              value={sourceIds.includes(article.postId)}
              isDisabled={!sourceIds.includes(article.postId) && sourceIds.length >= 5}
              onChange={selected => changeSource(article.postId, selected)}
              size="sm"
            />
          </li>)}
        </ul>
        {loaded && !articles.length && <p>No published articles in this language yet. You can still request general feedback.</p>}
        <Button
          label="Generate profile for review"
          variant="secondary"
          isDisabled={!aiEnabled || sourceIds.length < 2}
          onClick={() => run('Generating profile…', async isCurrent => {
            const proposal = await api.ai.proposeWritingProfile(blogId, lang, sourceIds)
            if (!isCurrent()) return
            setProfile({ ...proposal, preferences: profile.preferences })
            setMessage('Review the observations and save the profile when ready.')
          })}
        />
        {profile.observations.map((observation, index) => (
          <div key={`${observation.postId}-${index}`} className="space-y-1 border-l pl-3">
            <TextArea
              label={`Observation ${index + 1}`}
              rows={3}
              maxLength={500}
              value={observation.text}
              onChange={text => setProfile(value => ({
                ...value,
                observations: value.observations.map((item, offset) => offset === index ? { ...item, text } : item),
              }))}
            />
            <blockquote className="border-l-2 border-console-line pl-3 text-console-muted">{observation.quote}</blockquote>
            <a className="text-console-accent underline" href={`/blogs/${blogId}/posts/${observation.postId}?lang=${encodeURIComponent(lang)}`}>
              {articles.find(article => article.postId === observation.postId)?.title ?? 'Source article'}
            </a>
            <Button
              label={`Remove observation ${index + 1}`}
              variant="ghost"
              size="sm"
              onClick={() => setProfile(value => ({ ...value, observations: value.observations.filter((_, offset) => index !== offset) }))}
            />
          </div>
        ))}
        <TextArea
          label="Writing preferences"
          rows={4}
          maxLength={4000}
          value={profile.preferences}
          onChange={preferences => setProfile(value => ({ ...value, preferences }))}
        />
        <div className="flex flex-wrap gap-2">
          <Button label="Save profile" variant="secondary" onClick={() => run('Saving profile…', async isCurrent => {
            await api.ai.saveWritingProfile(blogId, lang, profile)
            if (!isCurrent()) return
            setSavedProfileHasExamples(profile.sourceIds.length >= 2 && profile.observations.length > 0)
            setMessage('Writing profile saved.')
          })} />
          <Button label="Clear profile" variant="ghost" onClick={() => {
            if (!window.confirm(`Clear your saved ${getLanguageOption(lang).label} writing profile?`)) return
            void run('Clearing profile…', async isCurrent => {
              await api.ai.clearWritingProfile(blogId, lang)
              if (!isCurrent()) return
              setProfile(blankProfile)
              setSourceIds([])
              setSavedProfileHasExamples(false)
              setFeedback(null)
              setMessage('Writing profile cleared.')
            })
          }} />
        </div>
        <Button label="Review this draft" variant="secondary" isDisabled={!aiEnabled || !draft.contentHtml.trim()}
          onClick={() => run('Reviewing draft…', async isCurrent => {
            const result = await api.ai.reviewWriting(blogId, lang, draft.title, draft.contentHtml)
            if (!isCurrent() || latest.current !== feedbackKey) return
            setFeedback({ key: feedbackKey, result })
            setMessage(result.strengths.length || result.suggestions.length ? 'Draft feedback is ready.' : 'No grounded feedback returned. Try again after adding more text.')
          })} />
        {currentFeedback && <div className="space-y-2">
          <p role="status" className="text-console-muted">
            {currentFeedback.usedStyleExamples
              ? `This review used your ${getLanguageOption(lang).label} style examples.`
              : `There were not enough usable ${getLanguageOption(lang).label} style examples, so this review used general editorial feedback.`}
          </p>
          {currentFeedback.strengths.length > 0 && <><p className="font-medium">What works</p>
            <ul className="list-disc pl-5">{currentFeedback.strengths.map((strength, index) => <li key={index}>{strength}</li>)}</ul></>}
          {currentFeedback.suggestions.length > 0 && <><p className="font-medium">Suggestions</p>
            <ol className="list-decimal space-y-2 pl-5">{currentFeedback.suggestions.map((item, index) => <li key={index}>
              <blockquote className="border-l-2 border-console-line pl-3 text-console-muted">{item.quote}</blockquote>
              <p>{item.advice}</p>
              <p className="text-console-muted">{item.reason}</p>
              <Button
                label={`Add suggestion ${index + 1} to preferences`}
                variant="ghost"
                size="sm"
                isDisabled={profile.preferences.length + item.advice.length + 1 > 4000}
                onClick={() => {
                  setProfile(value => ({ ...value, preferences: [value.preferences, item.advice].filter(Boolean).join('\n') }))
                  setMessage('Preference added. Save the profile to remember it.')
                }}
              />
            </li>)}</ol></>}
        </div>}
      </fieldset>
      {(busy || message) && <p role="status" className="mt-2">{busy || message}</p>}
      {error && <p role="alert" className="mt-2 text-console-danger">{error}</p>}
    </details>
  )
}
