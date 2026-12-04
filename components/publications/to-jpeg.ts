// O Instagram só aceita imagem JPG: converte PNG/WebP no navegador antes de enviar.
export async function toJpeg(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file
  if (file.type === 'image/jpeg' && /\.jpe?g$/i.test(file.name)) return file
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#fff' // JPG não tem transparência
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0)
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não consegui converter a imagem'))), 'image/jpeg', 0.92))
  return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' })
}
