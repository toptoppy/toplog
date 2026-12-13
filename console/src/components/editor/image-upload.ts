import { api } from '@/lib/api'

export function isImageFile(filename: string, contentType?: string) {
  return Boolean(contentType?.startsWith('image/')) || /\.(?:jpe?g|png|gif|webp|svg|ico|avif)$/i.test(filename)
}

export async function uploadEditorImage(file: File, blogId?: number) {
  if (!isImageFile(file.name, file.type)) throw new Error('Choose an image file.')
  if (blogId) return (await api.media.upload(blogId, file)).url

  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result)
      else reject(new Error('Could not read the image.'))
    }
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.readAsDataURL(file)
  })
}
