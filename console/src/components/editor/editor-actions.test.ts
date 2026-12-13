import { afterEach, describe, expect, it } from 'vitest'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import { TextSelection } from '@tiptap/pm/state'
import { getSlashQuery, insertImage, linkDestination, searchInsertCommands, trackSelection } from './editor-actions'

let editor: Editor

function open(content: string) {
  editor = new Editor({ extensions: [StarterKit, Image.configure({ inline: true })], content })
  editor.commands.setTextSelection(editor.state.doc.content.size - 1)
  return editor
}

afterEach(() => editor?.destroy())

describe('editor actions', () => {
  it('matches committed Thai commands and treats literal slashes in prose or URLs as text', () => {
    const editor = open('<p>/รูป</p>')
    const slash = getSlashQuery(editor)
    expect(slash?.query).toBe('รูป')
    expect(searchInsertCommands(slash!.query).map(command => command.id)).toEqual(['image'])
    editor.commands.setContent('<p>ไทย /image</p><p>/posts/article</p>')
    editor.commands.setTextSelection(editor.state.doc.content.size - 1)
    expect(getSlashQuery(editor)).toBeNull()
    editor.commands.setTextSelection(editor.state.doc.firstChild!.content.size + 1)
    expect(getSlashQuery(editor)).toBeNull()
  })

  it('maps the original image position across later edits and undoes slash insertion separately', () => {
    const editor = open('<p>Before</p><p>/image</p>')
    const slash = getSlashQuery(editor)!
    const target = trackSelection(editor, TextSelection.create(editor.state.doc, slash.from, slash.to))
    editor.commands.insertContentAt(1, 'Text added later. ')
    expect(insertImage(editor, target.resolve(), '/uploads/image.png', '', '/image')).toBe(true)
    target.dispose()
    expect(editor.getHTML()).toContain('<img src="/uploads/image.png" alt="">')
    expect(editor.state.selection.$from.parent.textContent).toBe('')
    expect(editor.commands.undo()).toBe(true)
    expect(editor.getHTML()).toBe('<p>Text added later. Before</p><p>/image</p>')
  })

  it('normalizes common destinations and rejects unsafe or malformed URLs', () => {
    expect(linkDestination('example.com/article')).toBe('https://example.com/article')
    expect(linkDestination('/posts/article')).toBe('/posts/article')
    expect(linkDestination('mailto:author@example.com')).toBe('mailto:author@example.com')
    expect(linkDestination('javascript:alert(1)')).toBeNull()
    expect(linkDestination('https:///example.com')).toBeNull()
  })
})
