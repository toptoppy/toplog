import type { Editor } from '@tiptap/core'
import { closeHistory } from '@tiptap/pm/history'
import { NodeSelection, TextSelection, type Selection, type Transaction } from '@tiptap/pm/state'

export const insertCommands = [
  { id: 'image', label: 'Image', thai: 'รูป', aliases: 'img image รูป ภาพ', details: 'Find, upload, or use an image URL', thaiDetails: 'ค้นรูป อัปโหลด หรือใช้ URL' },
  { id: 'h2', label: 'Heading 2', thai: 'หัวข้อหลัก', aliases: 'h2 heading หัวข้อ', details: 'Start a section', thaiDetails: 'เริ่มส่วนใหม่ของบทความ' },
  { id: 'h3', label: 'Heading 3', thai: 'หัวข้อย่อย', aliases: 'h3 heading หัวข้อ', details: 'Start a subsection', thaiDetails: 'แบ่งเนื้อหาในแต่ละส่วน' },
  { id: 'bullet', label: 'Bulleted list', thai: 'รายการแบบจุด', aliases: 'bullet bullets list รายการ ลิสต์ จุด', details: 'List items in any order', thaiDetails: 'ทำรายการที่ไม่ต้องเรียงลำดับ' },
  { id: 'numbered', label: 'Numbered list', thai: 'รายการลำดับเลข', aliases: 'numbered ordered list รายการ ลิสต์ ลำดับ', details: 'Write steps in order', thaiDetails: 'เขียนขั้นตอนตามลำดับ' },
  { id: 'quote', label: 'Quote', thai: 'ข้อความอ้างอิง', aliases: 'quote blockquote ข้อความอ้างอิง คำพูด', details: 'Set a quotation apart', thaiDetails: 'แยกข้อความที่ยกมาอ้างอิง' },
  { id: 'code', label: 'Code block', thai: 'บล็อกโค้ด', aliases: 'code codeblock บล็อกโค้ด โค้ด', details: 'Show a multi-line code example', thaiDetails: 'แสดงตัวอย่างโค้ดหลายบรรทัด' },
  { id: 'table', label: 'Table', thai: 'ตาราง', aliases: 'table grid ตาราง', details: 'Compare information in rows and columns', thaiDetails: 'เปรียบเทียบข้อมูลในแถวและคอลัมน์' },
  { id: 'callout', label: 'Callout', thai: 'กล่องหมายเหตุ', aliases: 'callout note tip หมายเหตุ เคล็ดลับ', details: 'Highlight a note or tip', thaiDetails: 'เน้นหมายเหตุหรือเคล็ดลับ' },
  { id: 'divider', label: 'Divider', thai: 'เส้นคั่น', aliases: 'divider separator rule เส้นคั่น', details: 'Mark a break between sections', thaiDetails: 'คั่นระหว่างส่วนของบทความ' },
] as const

export type InsertCommand = (typeof insertCommands)[number]

export function searchInsertCommands(query: string) {
  const term = query.trim().replace(/^\//, '').toLowerCase()
  return insertCommands.filter(command =>
    `${command.label} ${command.thai} ${command.aliases}`.toLowerCase().includes(term),
  )
}

export function getSlashQuery(editor: Editor) {
  const { selection } = editor.state
  if (!selection.empty || selection.$from.parent.type.name !== 'paragraph') return null

  const { $from } = selection
  const text = $from.parent.textContent
  if ($from.parentOffset !== $from.parent.content.size || $from.parentOffset !== text.length) return null
  if (!/^\/[\p{L}\p{M}\p{N}-]*$/u.test(text)) return null

  return { from: $from.start(), to: $from.pos, query: text.slice(1) }
}

export function runBlockCommand(
  editor: Editor,
  id: Exclude<InsertCommand['id'], 'image'>,
  range?: { from: number; to: number },
) {
  const chain = editor.chain().focus().command(({ tr }) => {
    closeHistory(tr)
    return true
  })

  if (range) chain.deleteRange(range)

  switch (id) {
    case 'h2': return chain.setHeading({ level: 2 }).run()
    case 'h3': return chain.setHeading({ level: 3 }).run()
    case 'bullet': return (editor.isActive('bulletList') ? chain : chain.toggleBulletList()).run()
    case 'numbered': return (editor.isActive('orderedList') ? chain : chain.toggleOrderedList()).run()
    case 'quote': return (editor.isActive('blockquote') ? chain : chain.setBlockquote()).run()
    case 'code': return chain.setCodeBlock().run()
    case 'table': return chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
    case 'callout': return (editor.isActive('callout') ? chain : chain.wrapIn('callout')).run()
    case 'divider': return chain.setHorizontalRule().run()
  }
}

export function trackSelection(editor: Editor, selection: Selection = editor.state.selection) {
  let bookmark = selection.getBookmark()
  const map = ({ transaction }: { transaction: Transaction }) => {
    bookmark = bookmark.map(transaction.mapping)
  }
  editor.on('transaction', map)

  return {
    resolve: () => bookmark.resolve(editor.state.doc),
    dispose: () => editor.off('transaction', map),
  }
}

export function linkDestination(value: string) {
  const url = value.trim()
  if (!url || /[\u0000-\u0020\u007f\\]/.test(url)) return null
  if (/^(?:\/(?!\/)|\.\.?(?:\/|$)|[?#])/.test(url)) return url
  if (/^(?:ftp|ftps|mailto|tel|callto|sms|cid|xmpp):.+$/i.test(url)) return url
  if (!/^https?:\/\//i.test(url) && !/^[^/:?#@]+\.[^/:?#@]+(?::\d+)?(?:[/?#]|$)/.test(url)) return null
  return imageDestination(/^https?:\/\//i.test(url) ? url : `https://${url}`)
}

export function imageDestination(value: string) {
  const url = value.trim()
  if (!/^https?:\/\/[^/]/i.test(url) || /[\u0000-\u0020\u007f\\]/.test(url)) return null
  try {
    const parsed = new URL(url)
    return parsed.hostname && !parsed.username && !parsed.password ? url : null
  } catch {
    return null
  }
}

export function insertImage(
  editor: Editor,
  selection: Selection,
  src: string,
  alt: string,
  slashText?: string,
  preserveSelection = false,
  caption?: string,
) {
  if (slashText && editor.state.doc.textBetween(selection.from, selection.to) !== slashText) return false
  const current = editor.state.selection.getBookmark()
  const chain = editor.chain().command(({ tr }) => {
    closeHistory(tr)
    tr.setSelection(slashText ? selection : TextSelection.near(tr.doc.resolve(selection.to)))
    return true
  })
  if (caption) {
    chain.insertContent({ type: 'captionedImage', attrs: { src, alt, caption } })
  } else {
    chain.setImage({ src, alt })
    if (slashText) chain.splitBlock()
  }
  if (preserveSelection) chain.command(({ tr }) => {
    tr.setSelection(current.map(tr.mapping).resolve(tr.doc))
    return true
  })
  return chain.run()
}

export function selectedArticleImage(editor: Editor, selection = editor.state.selection) {
  if (!(selection instanceof NodeSelection)) return null
  const { node } = selection
  return node.type.name === 'image' || node.type.name === 'captionedImage' ? node : null
}

export function setImageCaption(editor: Editor, selection: Selection, caption: string, alt?: string) {
  const image = selectedArticleImage(editor, selection)
  if (!image) return false
  const attrs = { ...image.attrs, caption, alt: alt ?? image.attrs.alt }
  const chain = editor.chain().command(({ tr }) => {
    closeHistory(tr)
    tr.setSelection(selection)
    return true
  })
  if (image.type.name === 'captionedImage') return chain.updateAttributes('captionedImage', attrs).run()
  if (!caption) return chain.updateAttributes('image', { alt: attrs.alt }).run()
  return chain.insertContent({ type: 'captionedImage', attrs }).run()
}

export function setImageAlignment(
  editor: Editor,
  selection: Selection,
  alignment: 'left' | 'center' | 'right',
) {
  const image = selectedArticleImage(editor, selection)
  if (!image) return false
  const classes = {
    left: 'mr-auto text-left',
    center: 'mx-auto block text-center',
    right: 'ml-auto text-right',
  } as const
  const position = selection.from
  return editor.chain()
    .command(({ tr }) => {
      closeHistory(tr)
      tr.setSelection(selection)
      return true
    })
    .updateAttributes(image.type.name, { class: classes[alignment] })
    .command(({ tr }) => {
      tr.setSelection(NodeSelection.create(tr.doc, position))
      return true
    })
    .run()
}
