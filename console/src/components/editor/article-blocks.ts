import { Extension, Node } from '@tiptap/core'
import CodeBlockLowlight from '@tiptap/extension-code-block-lowlight'
import { TableKit } from '@tiptap/extension-table'
import { createLowlight } from 'lowlight'
import bash from 'highlight.js/lib/languages/bash'
import javascript from 'highlight.js/lib/languages/javascript'
import json from 'highlight.js/lib/languages/json'
import kotlin from 'highlight.js/lib/languages/kotlin'
import plaintext from 'highlight.js/lib/languages/plaintext'
import sql from 'highlight.js/lib/languages/sql'
import typescript from 'highlight.js/lib/languages/typescript'

export const codeLanguages = [
  { value: 'plaintext', label: 'Plain text' },
  { value: 'kotlin', label: 'Kotlin' },
  { value: 'javascript', label: 'JavaScript' },
  { value: 'typescript', label: 'TypeScript' },
  { value: 'bash', label: 'Bash' },
  { value: 'sql', label: 'SQL' },
  { value: 'json', label: 'JSON' },
]

export const codeHighlighter = createLowlight({ bash, javascript, json, kotlin, plaintext, sql, typescript })

const CodeBlock = CodeBlockLowlight.configure({
  defaultLanguage: 'plaintext',
  lowlight: {
    ...codeHighlighter,
    highlightAuto: (value: string) => codeHighlighter.highlight('plaintext', value),
  },
})

const CaptionedImage = Node.create({
  name: 'captionedImage',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null, rendered: false },
      alt: { default: '', rendered: false },
      caption: { default: '', rendered: false },
      class: { default: null, rendered: false },
      title: { default: null, rendered: false },
      width: { default: null, rendered: false },
      height: { default: null, rendered: false },
    }
  },
  parseHTML() {
    return [{
      tag: 'figure',
      getAttrs: element => {
        const image = element.querySelector(':scope > img[src]')
        const caption = element.querySelector(':scope > figcaption')
        if (!image || !caption) return false
        return {
          src: image.getAttribute('src'),
          alt: image.getAttribute('alt') ?? '',
          title: image.getAttribute('title'),
          width: image.getAttribute('width'),
          height: image.getAttribute('height'),
          caption: caption.textContent ?? '',
          class: image.getAttribute('class'),
        }
      },
    }]
  },
  renderHTML({ node }) {
    const { src, alt, caption, class: imageClass, title, width, height } = node.attrs
    return [
      'figure', { 'data-toplog-figure': '' },
      ['img', { src, alt, class: imageClass, title, width, height }],
      ['figcaption', {}, String(caption)],
    ]
  },
})

const Callout = Node.create({
  name: 'callout',
  group: 'block',
  content: 'block+',
  defining: true,
  parseHTML: () => [{ tag: 'aside[data-toplog-callout]' }],
  renderHTML: () => ['aside', { 'data-toplog-callout': '', 'aria-label': 'Note' }, 0],
})

const HeadingIds = Extension.create({
  name: 'headingIds',
  addGlobalAttributes() {
    return [{
      types: ['heading'],
      attributes: { id: { default: null } },
    }]
  },
})

const ImageAlignment = Extension.create({
  name: 'imageAlignment',
  addGlobalAttributes() {
    return [{
      types: ['image'],
      attributes: {
        class: {
          default: null,
          parseHTML: element => element.getAttribute('class'),
          renderHTML: attributes => attributes.class ? { class: attributes.class } : {},
        },
      },
    }]
  },
})

export const articleBlocks = [
  CodeBlock,
  CaptionedImage,
  Callout,
  HeadingIds,
  ImageAlignment,
  TableKit.configure({ table: { renderWrapper: true } }),
]
