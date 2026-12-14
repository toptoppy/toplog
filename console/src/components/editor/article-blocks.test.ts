import { afterEach, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import { TextSelection, NodeSelection } from '@tiptap/pm/state'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Link from '@tiptap/extension-link'
import { articleBlocks } from './article-blocks'
import { prepareArticleHtml } from './article-html'
import {
  getSlashQuery, insertImage, runBlockCommand, setImageAlignment, setImageCaption,
} from './editor-actions'

const editors: Editor[] = []

function open(content: string) {
  const editor = new Editor({
    extensions: [StarterKit.configure({ codeBlock: false }), Image.configure({ inline: true }), ...articleBlocks],
    content,
  })
  editors.push(editor)
  return editor
}

afterEach(() => {
  editors.splice(0).forEach(editor => editor.destroy())
})

it('reserves anchors on blank headings and later explicit targets', () => {
  const article = '<h2 id="duplicate"> </h2><h2 id="duplicate">Intro</h2><h3 id="heading-0-intro">Details</h3>'
  expect(prepareArticleHtml(article).headings.map(heading => heading.id)).toEqual(['heading-0-intro-2', 'heading-0-intro'])
})

it('prepares highlighted code by declared language and keeps plain text and literal code intact', () => {
  const source = 'val sample = "<script>"'
  const editor = open('<pre><code class="language-kotlin">val sample = "&lt;script&gt;"</code></pre><pre><code>val plain = 1</code></pre>')
  const { html } = prepareArticleHtml(editor.getHTML())
  const template = document.createElement('template')
  template.innerHTML = html
  const [kotlin, plain] = template.content.querySelectorAll('pre > code')
  expect(kotlin.querySelector('.hljs-keyword')?.textContent).toBe('val')
  expect(kotlin.textContent).toBe(source)
  expect(template.content.querySelector('script')).toBeNull()
  expect(plain.className).toBe('language-plaintext')
  expect(plain.querySelector('span')).toBeNull()
  const reopened = open(html)
  expect(reopened.state.doc.firstChild?.attrs.language).toBe('kotlin')
  expect(reopened.state.doc.firstChild?.textContent).toBe(source)
})

it('inserts a figure from slash, preserves alt/caption through save and reopen, and supports editing the caption', () => {
  const editor = open('<p>Before</p><p>/image</p><p>After</p>')
  editor.commands.setTextSelection(15)
  const slash = getSlashQuery(editor)!
  expect(slash?.query).toBe('image')
  expect(insertImage(editor, TextSelection.create(editor.state.doc, slash.from, slash.to), '/uploads/photo.jpg', 'A lake', '/image', false, 'Photo © Author')).toBe(true)
  const saved = prepareArticleHtml(editor.getHTML()).html
  expect(saved).toContain('<figcaption>Photo © Author</figcaption>')
  expect(saved).not.toContain('/image')
  expect(editor.state.doc.textContent).toContain('BeforeAfter')
  const reopened = open(saved)
  const imagePos = reopened.state.doc.firstChild!.nodeSize
  const selection = NodeSelection.create(reopened.state.doc, imagePos)
  expect(selection.node.attrs.alt).toBe('A lake')
  expect(setImageCaption(reopened, selection, 'Updated credit')).toBe(true)
  expect(reopened.getHTML()).toContain('<figcaption>Updated credit</figcaption>')
  expect(reopened.commands.undo()).toBe(true)
  expect(reopened.getHTML()).toContain('<figcaption>Photo © Author</figcaption>')
})

it('adds captions to legacy inline images without losing adjacent text', () => {
  const editor = open('<p>Before<img src="/uploads/photo.jpg" alt="A lake">After</p>')
  expect(setImageCaption(editor, NodeSelection.create(editor.state.doc, 7), 'Credit')).toBe(true)
  expect(editor.getHTML()).toContain('<p>Before</p>')
  expect(editor.getHTML()).toContain('<figcaption>Credit</figcaption>')
  expect(editor.getHTML()).toContain('<p>After</p>')
})

it('saves table and callout blocks and preserves readable contents links across reopen', () => {
  const editor = open('<h2 id="intro">เริ่มต้น</h2><h3>รายละเอียด</h3><p></p>')
  editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  expect(runBlockCommand(editor, 'table')).toBe(true)
  expect(editor.commands.addRowAfter()).toBe(true)
  editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  expect(runBlockCommand(editor, 'callout')).toBe(true)
  editor.commands.insertContent('A helpful note')
  const result = prepareArticleHtml(editor.getHTML())
  expect(result.html).toContain('<div class="tableWrapper"><table')
  expect(result.html.match(/<tr>/g)).toHaveLength(4)
  expect(result.html).toContain('<aside data-toplog-callout="" aria-label="Note">')
  expect(result.headings).toEqual([
    { id: 'intro', label: 'เริ่มต้น', nested: false },
    { id: 'heading-1--', label: 'รายละเอียด', nested: true },
  ])
  const reopened = open(result.html)
  expect(prepareArticleHtml(reopened.getHTML()).headings).toEqual(result.headings)
})

it.each([
  ['left', 'mr-auto text-left'],
  ['center', 'mx-auto block text-center'],
  ['right', 'ml-auto text-right'],
] as const)('preserves %s image alignment when adding a caption and reopening the figure', (alignment, className) => {
  const editor = open('<p><img src="/uploads/photo.jpg" alt="A lake"></p>')
  let imagePosition = -1
  editor.state.doc.descendants((node, pos) => {
    if (node.type.name === 'image') imagePosition = pos
  })
  const selection = NodeSelection.create(editor.state.doc, imagePosition)
  expect(selection.node.type.name).toBe('image')

  expect(setImageAlignment(editor, selection, alignment)).toBe(true)
  expect(editor.state.selection).toBeInstanceOf(NodeSelection)
  expect(setImageCaption(editor, editor.state.selection, 'Photo credit')).toBe(true)

  const saved = editor.getHTML()
  expect(saved).toContain(`class="${className}"`)
  expect(prepareArticleHtml(saved).html).toContain(`class="${className}"`)
  const reopened = open(saved)
  let restoredFigureClass: string | null = null
  reopened.state.doc.descendants(node => {
    if (node.type.name === 'captionedImage') restoredFigureClass = node.attrs.class
  })
  expect(restoredFigureClass).toBe(className)
  expect(reopened.getHTML()).toContain(`class="${className}"`)
})

it('edits prose in a translation review while preserving imported table structure and formatting on reopen', () => {
  const reviewExtensions = [
    StarterKit.configure({ link: false, codeBlock: false }),
    Link.configure({ openOnClick: false, HTMLAttributes: { class: null, target: null, rel: null } }),
    ...articleBlocks,
  ]
  const source = '<p>Source paragraph</p><table><tbody><tr><td colspan="2"><p><a href="/table-source"><strong>Cell copy</strong></a></p></td></tr></tbody></table>'
  const editor = new Editor({ extensions: reviewExtensions, content: source })
  editors.push(editor)

  editor.commands.insertContentAt({ from: 1, to: 17 }, 'Edited source paragraph')
  const reviewedHtml = editor.getHTML()
  const reopened = new Editor({ extensions: reviewExtensions, content: reviewedHtml })
  editors.push(reopened)

  expect(reviewedHtml).toContain('Edited source paragraph')
  expect(reopened.getHTML()).toContain('<div class="tableWrapper"><table')
  expect(reviewedHtml).toContain('<table style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup>')
  expect(reopened.getHTML()).toContain('colspan="2"')
  expect(reopened.getHTML()).toContain('<a href="/table-source"><strong>Cell copy</strong></a>')
})
