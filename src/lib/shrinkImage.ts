/**
 * Makes a big photograph small enough to upload, IN THE BROWSER, before it is
 * sent.
 *
 * WHY THIS EXISTS
 * ---------------
 * The web server in front of the site refuses any request over 12 MB, and a
 * photograph straight off a school DSLR is 13–17 MB. The upload then failed
 * with Payload's "Your request was too large to submit successfully" — and in
 * bulk upload the photographs simply never appeared in the library. Teachers
 * should not have to know how to resize a photo.
 *
 * Nothing is lost that the website can show: the longest side is kept at
 * 2560 pixels, wider than the largest size the site ever serves, and Payload
 * still makes its own web sizes from that.
 *
 * Used by the Media library's own upload screens (through
 * `UploadShrinker`) and by "Add many photos" on News & Events.
 */

/** Photos smaller than this are sent untouched. */
export const SHRINK_OVER_BYTES = 2.5 * 1024 * 1024
/** Longest side, in pixels, of a shrunk photo. */
export const MAX_SIDE = 2560
/** The web server's limit. Anything still over it cannot be sent. */
export const SERVER_LIMIT_BYTES = 12 * 1024 * 1024

const SHRINKABLE = new Set(['image/jpeg', 'image/png', 'image/webp'])

const renamed = (name: string, ext: string) => name.replace(/\.[^.]+$/, '') + ext

/**
 * Returns a smaller copy of a big photo, or the file itself when it is already
 * small, is not a photo (PDF), is a GIF (shrinking would stop it moving), or
 * cannot be read.
 *
 * A JPEG stays a JPEG. A PNG or WebP becomes WebP, which keeps transparency —
 * a school logo on a clear background must not turn up on a black square.
 */
export const shrinkImage = async (file: File): Promise<File> => {
  if (file.size <= SHRINK_OVER_BYTES || !SHRINKABLE.has(file.type)) return file
  try {
    // `from-image` applies the camera's rotation, so portrait shots stay upright.
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')
    if (!context) {
      bitmap.close()
      return file
    }
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()

    const jpeg = file.type === 'image/jpeg'
    const type = jpeg ? 'image/jpeg' : 'image/webp'
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85))
    if (!blob || blob.size >= file.size) return file

    const name = jpeg ? file.name : renamed(file.name, '.webp')
    return new File([blob], name, { type, lastModified: file.lastModified })
  } catch {
    return file
  }
}
