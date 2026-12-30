/**
 * Phone photos are made uploadable before they leave the browser:
 *  - iPhone shoots HEIC, which most desktop browsers can't display: Safari
 *    decodes it, so it is re-encoded as JPEG here;
 *  - recent Android/iPhone sensors produce 10-25 MB pictures: they are
 *    downscaled so they fit the upload limit.
 * HEIC is converted with heic-to where the browser can't decode it (Chrome,
 * Firefox). If all fails the original is sent; the server accepts HEIC too.
 */

const MAX_SIDE = 2560
const JPEG_QUALITY = 0.85
/** Small JPEG/PNG pictures are sent as-is. */
const KEEP_AS_IS_BYTES = 2 * 1024 * 1024
const BROWSER_FRIENDLY = ["image/jpeg", "image/png"]

export function isImageFile(file: File): boolean {
  return file.type.startsWith("image/") || /\.(heic|heif|webp|jpe?g|png)$/i.test(file.name)
}

/** Whether an <img> can show this file in every browser (HEIC only works in Safari). */
export function isPreviewableImage(file: File): boolean {
  return ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
}

async function decode(file: File): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      // Applies the EXIF orientation, so portrait phone photos stay upright.
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    } catch {
      // Fall back to <img>, which decodes HEIC on Safari.
    }
  }

  const url = URL.createObjectURL(file)
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = reject
      el.src = url
    })
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  }
}

export async function prepareImageUpload(file: File): Promise<File> {
  if (!isImageFile(file)) return file
  if (BROWSER_FRIENDLY.includes(file.type) && file.size <= KEEP_AS_IS_BYTES) return file

  let decoded
  try {
    decoded = await decode(file)
  } catch {
    // Chrome/Firefox can't decode iPhone HEIC: convert it with libheif.
    if (!/hei[cf]/i.test(file.type) && !/\.hei[cf]$/i.test(file.name)) return file
    try {
      const { heicTo } = await import("heic-to/next")
      const jpeg = await heicTo({ blob: file, type: "image/jpeg", quality: JPEG_QUALITY })
      decoded = await decode(new File([jpeg], "photo.jpg", { type: "image/jpeg" }))
      file = new File([jpeg], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: file.lastModified })
    } catch {
      return file
    }
  }

  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(decoded.width, decoded.height))
    const canvas = document.createElement("canvas")
    canvas.width = Math.round(decoded.width * scale)
    canvas.height = Math.round(decoded.height * scale)
    const context = canvas.getContext("2d")
    if (!context) return file

    // JPEG has no transparency: paint a white background first.
    context.fillStyle = "#fff"
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY))
    if (!blob || (blob.size >= file.size && BROWSER_FRIENDLY.includes(file.type))) return file

    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg"
    return new File([blob], name, { type: "image/jpeg", lastModified: file.lastModified })
  } finally {
    decoded.close()
  }
}
