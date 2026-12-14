'use client'

export default function StoryTitle({ title, subtitle, languageCode, preview, onChange, onSubtitleChange }: {
  title: string
  subtitle: string
  languageCode: string
  preview: boolean
  onChange: (title: string) => void
  onSubtitleChange: (subtitle: string) => void
}) {
  const typography = 'w-full whitespace-pre-wrap break-words text-3xl font-bold tracking-tight text-console-ink sm:text-4xl'
  const subtitleTypography = 'w-full whitespace-pre-wrap break-words text-lg font-medium leading-relaxed text-console-muted sm:text-xl'
  if (preview) {
    return (
      <div className="space-y-2">
        <h1 lang={languageCode} className={typography}>{title || 'Untitled story'}</h1>
        {subtitle.trim() && <p lang={languageCode} className={subtitleTypography}>{subtitle}</p>}
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <textarea
        aria-label="Story title"
        lang={languageCode}
        rows={2}
        placeholder="Title"
        value={title}
        onChange={event => onChange(event.target.value)}
        className={`${typography} block min-h-[1.3em] resize-y bg-transparent align-top placeholder:text-console-muted [field-sizing:content]`}
      />
      <div>
        <textarea
          aria-label="Display subtitle"
          aria-describedby="display-subtitle-help"
          lang={languageCode}
          rows={1}
          placeholder="Optional subtitle"
          value={subtitle}
          onChange={event => onSubtitleChange(event.target.value)}
          className={`${subtitleTypography} block min-h-[1.5em] resize-y bg-transparent placeholder:text-console-muted [field-sizing:content]`}
        />
        <p id="display-subtitle-help" className="mt-1 text-sm text-console-muted">
          Shown beneath the title. SEO description is managed in Post settings.
        </p>
      </div>
    </div>
  )
}
