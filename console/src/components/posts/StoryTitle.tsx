'use client'

export default function StoryTitle({ title, languageCode, preview, onChange }: {
  title: string
  languageCode: string
  preview: boolean
  onChange: (title: string) => void
}) {
  const typography = 'w-full whitespace-pre-wrap break-words text-3xl font-bold tracking-tight text-console-ink sm:text-4xl'
  if (preview) return <h1 lang={languageCode} className={typography}>{title || 'Untitled story'}</h1>

  return (
    <textarea
      aria-label="Story title"
      lang={languageCode}
      rows={2}
      placeholder="Title"
      value={title}
      onChange={event => onChange(event.target.value)}
      className={`${typography} block min-h-[1.3em] resize-y bg-transparent align-top placeholder:text-console-muted [field-sizing:content]`}
    />
  )
}
