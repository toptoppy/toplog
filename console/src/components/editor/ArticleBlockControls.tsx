'use client'

import { useEditorState } from '@tiptap/react'
import type { Editor } from '@tiptap/core'
import { Button } from '@astryxdesign/core/Button'
import { codeLanguages } from './article-blocks'
import { selectedArticleImage } from './editor-actions'

export default function ArticleBlockControls({ editor, thai, onEditCaption, onUseImageAsCover }: {
  editor: Editor
  thai: boolean
  onEditCaption: () => void
  onUseImageAsCover?: (url: string) => void
}) {
  const blocks = useEditorState({
    editor,
    selector: ({ editor }) => ({
      language: editor.isActive('codeBlock') ? String(editor.getAttributes('codeBlock').language || 'plaintext') : null,
      table: editor.isActive('table'),
      callout: editor.isActive('callout'),
      imageUrl: selectedArticleImage(editor)?.attrs.src as string | undefined,
    }),
  })
  const imageUrl = blocks.imageUrl
  if (!blocks.language && !blocks.table && !blocks.callout && !imageUrl) return null

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-console-line bg-console-panel px-3 py-2 text-sm text-console-ink">
      {blocks.language && (
        <label className="flex flex-wrap items-center gap-2">
          {thai ? 'ภาษาโค้ด' : 'Code language'}
          <select
            value={blocks.language}
            onChange={event => {
              editor.chain().focus().updateAttributes('codeBlock', { language: event.target.value }).run()
            }}
            className="rounded-inner border border-console-line bg-console-paper px-2 py-1"
          >
            {!codeLanguages.some(language => language.value === blocks.language) && (
              <option value={blocks.language}>{blocks.language}</option>
            )}
            {codeLanguages.map(language => <option key={language.value} value={language.value}>{language.label}</option>)}
          </select>
        </label>
      )}
      {imageUrl && (
        <>
          <Button size="sm" variant="secondary" label={thai ? 'แก้รายละเอียดรูป' : 'Edit image details'} onClick={onEditCaption} />
          {onUseImageAsCover && <Button size="sm" variant="ghost" label={thai ? 'ใช้เป็นภาพปก' : 'Use as cover'}
            onClick={() => onUseImageAsCover(imageUrl)} />}
        </>
      )}
      {blocks.callout && (
        <Button size="sm" variant="ghost" label={thai ? 'นำกรอบหมายเหตุออก' : 'Remove callout formatting'} onClick={() => editor.chain().focus().lift('callout').run()} />
      )}
      {blocks.table && (
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label={thai ? 'แก้ไขตาราง' : 'Edit table'}>
          <Button size="sm" variant="secondary" label={thai ? 'เพิ่มแถวด้านล่าง' : 'Add row below'} onClick={() => editor.chain().focus().addRowAfter().run()} />
          <Button size="sm" variant="secondary" label={thai ? 'เพิ่มคอลัมน์ถัดไป' : 'Add column after'} onClick={() => editor.chain().focus().addColumnAfter().run()} />
          <Button size="sm" variant="ghost" label={thai ? 'ลบแถว' : 'Remove row'} isDisabled={!editor.can().deleteRow()} onClick={() => editor.chain().focus().deleteRow().run()} />
          <Button size="sm" variant="ghost" label={thai ? 'ลบคอลัมน์' : 'Remove column'} isDisabled={!editor.can().deleteColumn()} onClick={() => editor.chain().focus().deleteColumn().run()} />
        </div>
      )}
    </div>
  )
}
