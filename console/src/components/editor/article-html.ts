import { codeHighlighter } from './article-blocks'

export function prepareArticleHtml(html: string) {
  const template = document.createElement('template')
  template.innerHTML = html
  const body = template.content
  // Keep in sync with the default reader's article TOC.
  const firstById = new Map<string, Element>()
  for (const element of body.querySelectorAll('[id]')) {
    if (!firstById.has(element.id)) firstById.set(element.id, element)
  }
  const headings = Array.from(body.querySelectorAll<HTMLElement>('h2, h3'))
    .filter(heading => heading.textContent?.trim())
    .map((heading, index) => {
      const label = heading.textContent!.trim()
      if (!heading.id || firstById.get(heading.id) !== heading) {
        const base = `heading-${index}-${label.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
        heading.id = base
        let suffix = 2
        while (firstById.has(heading.id)) {
          heading.id = `${base}-${suffix++}`
        }
        firstById.set(heading.id, heading)
      }
      return { id: heading.id, label, nested: heading.tagName === 'H3' }
    })

  for (const code of body.querySelectorAll('pre > code')) {
    const language = Array.from(code.classList).find(name => name.startsWith('language-'))?.slice(9) || 'plaintext'
    code.classList.add(`language-${language}`)
    if (!codeHighlighter.registered(language)) continue
    const source = code.textContent ?? ''
    const highlighted = codeHighlighter.highlight(language, source)
    code.replaceChildren()
    code.setAttribute('data-toplog-highlighted', '')
    appendTokens(code, highlighted.children)
  }

  return { html: template.innerHTML, headings }
}

type HighlightToken = ReturnType<typeof codeHighlighter.highlight>['children'][number]

function appendTokens(parent: Element, tokens: HighlightToken[]) {
  for (const token of tokens) {
    if (token.type === 'text') {
      parent.append(token.value)
    } else if (token.type === 'element') {
      const span = parent.ownerDocument.createElement('span')
      if (Array.isArray(token.properties.className)) {
        span.className = token.properties.className.join(' ')
      }
      appendTokens(span, token.children)
      parent.append(span)
    }
  }
}
