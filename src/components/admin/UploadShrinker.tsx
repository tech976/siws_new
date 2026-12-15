'use client'

import type { ReactNode } from 'react'

import { SERVER_LIMIT_BYTES, shrinkImage } from '@/lib/shrinkImage'

/**
 * Shrinks big photographs on their way to the Media library, for EVERY upload
 * screen in the admin panel at once.
 *
 * Payload's own screens — "Create new" in the Media library, the upload
 * window that opens from a page or a news item, and Bulk upload — all send
 * the file with `fetch` as a form with a `file` entry. Rather than replace
 * each screen, the one `fetch` they share is wrapped: a request to
 * `/api/media` carrying a large photograph has the photograph swapped for a
 * smaller copy (see `shrinkImage`). Every other request passes straight
 * through, untouched.
 *
 * A file that is STILL over the web server's 12 MB limit (a very large PDF)
 * is not sent at all. The server would refuse it with a message that does
 * not say why; this answers in Payload's own error shape instead, so the
 * teacher sees how big the file is and what to do.
 */

const MEDIA_UPLOAD = /\/api\/media\/?(\d+\/?)?(\?|$)/

const urlOf = (input: RequestInfo | URL): string =>
  typeof input === 'string' ? input : input instanceof URL ? input.href : input.url

const tooLarge = (file: File) => {
  const mb = (file.size / (1024 * 1024)).toFixed(1)
  return new Response(
    JSON.stringify({
      errors: [
        {
          message: `“${file.name}” is ${mb} MB. The largest file the website accepts is 12 MB — please make it smaller and try again.`,
        },
      ],
    }),
    { status: 413, headers: { 'Content-Type': 'application/json' } },
  )
}

const install = () => {
  if (typeof window === 'undefined') return
  const flagged = window as typeof window & { __siwsUploadShrinker?: boolean }
  if (flagged.__siwsUploadShrinker) return
  flagged.__siwsUploadShrinker = true

  const original = window.fetch.bind(window)

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const body = init?.body
    const method = (init?.method ?? 'GET').toUpperCase()
    if (
      !(body instanceof FormData) ||
      (method !== 'POST' && method !== 'PATCH') ||
      !MEDIA_UPLOAD.test(urlOf(input))
    ) {
      return original(input, init)
    }

    const file = body.get('file')
    if (!(file instanceof File)) return original(input, init)

    const small = await shrinkImage(file)
    if (small.size > SERVER_LIMIT_BYTES) return tooLarge(small)
    if (small === file) return original(input, init)

    // A copy of the form with the smaller photo in place of the big one.
    const form = new FormData()
    for (const [key, value] of body.entries()) {
      if (key === 'file') continue
      if (key === '_payload' && typeof value === 'string' && small.name !== file.name) {
        // Keep a file name carried in the form in step with the new type.
        try {
          const data = JSON.parse(value) as Record<string, unknown>
          if (typeof data.filename === 'string' && data.filename) {
            data.filename = data.filename.replace(/\.[^.]+$/, '') + small.name.slice(small.name.lastIndexOf('.'))
          }
          form.append(key, JSON.stringify(data))
          continue
        } catch {
          // Not JSON: sent as it was.
        }
      }
      form.append(key, value)
    }
    form.append('file', small, small.name)

    return original(input, { ...init, body: form })
  }
}

// Installed as soon as the admin panel's script loads, before any upload.
install()

export const UploadShrinker = ({ children }: { children?: ReactNode }) => <>{children}</>

export default UploadShrinker
