import { CalendarDays } from 'lucide-react'
import { youtubeEmbed } from '@/lib/youtube'

import { GalleryPager } from '@/components/blocks/GalleryPager'
import { headingAnchor } from '@/lib/anchor'
import { layWall } from '@/lib/photo-wall'
import { LightboxGroup } from '@/components/gallery/LightboxGroup'
import { lightboxTile } from '@/components/gallery/lightbox-tile'
import { Media } from '@/components/Media'
import { RichText } from '@/components/RichText'
import type { Post } from '@/payload-types'

import { Section } from './Section'

/**
 * Renders a department write-up from its template.
 *
 * The author picked one of three arrangements and supplied text, photographs
 * and perhaps a video; everything about how those sit on the page is decided
 * here. That is the point — the trustees asked that HODs "should not have to
 * design or create web pages", so there is no per-post styling to get wrong.
 */


const PostVideo = ({ post }: { post: Post }) => {
  const embed = post.video?.youtubeUrl ? youtubeEmbed(post.video.youtubeUrl) : null

  if (embed) {
    return (
      <div className="mt-10 overflow-hidden rounded-2xl bg-brand-deep">
        {/*
          youtube-nocookie, so a visitor who only reads a news item is not
          handed advertising cookies by a school website (DPDPA 2023 sits
          badly with silently profiling a parent who came to see a sports day).
        */}
        <iframe
          src={embed}
          title={`Video — ${post.title}`}
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          loading="lazy"
          className="aspect-video w-full border-0"
        />
      </div>
    )
  }

  const file = post.video?.file
  if (file && typeof file === 'object' && typeof file.url === 'string') {
    return (
      <video
        controls
        preload="metadata"
        className="mt-10 aspect-video w-full rounded-2xl bg-brand-deep"
        src={file.url}
      >
        Your browser cannot play this video.
      </video>
    )
  }

  return null
}

const PER_PAGE = 12

type PhotoDoc = Extract<NonNullable<Post['photos']>[number], object>

const populated = (list: unknown): PhotoDoc[] =>
  (Array.isArray(list) ? list : []).filter(
    (photo): photo is PhotoDoc => typeof photo === 'object' && photo !== null,
  )

/*
 * EVERY PHOTOGRAPH WHOLE, at its own shape (2026-11-26). Tiles used to be a
 * fixed 4:3 box with the picture cropped to fill it, so an upright poster
 * lost its top and bottom on the page and was only complete in the full-
 * screen view. Now the same photo wall as the gallery pages lays them out:
 * each tile is exactly its picture's proportions, nothing is cut.
 *
 * Laid out one page (12 photographs) at a time, because the pager shows one
 * page at a time and each page's rows have to fill on their own.
 */
const PhotoWall = ({ photos, quiet = false }: { photos: PhotoDoc[]; quiet?: boolean }) => {
  if (photos.length === 0) return null

  const tiles = photos.flatMap((_, start) => {
    if (start % PER_PAGE !== 0) return []
    const page = photos.slice(start, start + PER_PAGE)
    const layout = layWall(page.map((photo) => ({ media: photo })))
    return page.map((photo, offset) => {
      const index = start + offset
      const tile = layout[offset]!
      return (
        <li
          key={`${photo.id}-${index}`}
          style={tile.style}
          {...lightboxTile(index, photos.length, photo.caption)}
          className="relative cursor-zoom-in overflow-hidden rounded-2xl bg-sea focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <Media
            resource={photo}
            fill
            sizes={tile.sizes}
            className={tile.measured ? 'object-cover' : 'object-contain'}
          />
        </li>
      )
    })
  })

  // Paged, so a sixty-photograph album is not one endless scroll.
  return (
    /* Click a photograph to see it full screen and step through the album. */
    <LightboxGroup items={photos.map((photo) => ({ media: photo, caption: photo.caption }))}>
      <GalleryPager items={tiles} perPage={PER_PAGE} listClassName="siws-wall" quietSinglePage={quiet} />
    </LightboxGroup>
  )
}

/**
 * The item's photographs: first any that belong to no section, then each
 * photo section under its own heading (see `photoSections` on Posts). A
 * section with no photographs yet is skipped.
 */
const PostPhotos = ({ post }: { post: Post }) => {
  const sections = (post.photoSections ?? [])
    .map((section) => ({
      heading: section.heading,
      note: section.note,
      photos: populated(section.photos),
      anchor: headingAnchor(section.heading),
    }))
    .filter((section) => section.photos.length > 0)

  const inSections = new Set(sections.flatMap((section) => section.photos.map((photo) => photo.id)))
  const loose = populated(post.photos).filter((photo) => !inSections.has(photo.id))

  if (loose.length === 0 && sections.length === 0) return null

  return (
    <div className="mt-10">
      {/* A short contents line, so a parent can jump to the prize-giving. */}
      {sections.length > 1 ? (
        <nav aria-label="Parts of this event" className="mb-10 flex flex-wrap justify-center gap-2">
          {sections.map((section) =>
            section.anchor ? (
              <a
                key={section.anchor}
                href={`#${section.anchor}`}
                className="rounded-full bg-sea px-4 py-2 text-sm font-semibold text-brand transition-colors hover:bg-accent"
              >
                {section.heading}
              </a>
            ) : null,
          )}
        </nav>
      ) : null}

      <PhotoWall photos={loose} />

      {sections.map((section, index) => (
        <section
          key={`${section.anchor ?? 'section'}-${index}`}
          aria-labelledby={section.anchor ? `${section.anchor}-heading` : undefined}
          id={section.anchor}
          className={`scroll-mt-32 ${index === 0 && loose.length === 0 ? '' : 'mt-16'}`}
        >
          <div className="mx-auto mb-6 max-w-3xl text-center">
            <span aria-hidden="true" className="mx-auto mb-3 block h-1 w-12 rounded-full bg-accent" />
            <h2 id={section.anchor ? `${section.anchor}-heading` : undefined} className="text-2xl sm:text-3xl">
              {section.heading}
            </h2>
            {section.note ? <p className="mt-3 text-ink-soft">{section.note}</p> : null}
          </div>
          <PhotoWall photos={section.photos} quiet />
        </section>
      ))}
    </div>
  )
}

export const PostView = ({ post }: { post: Post }) => {
  const when = post.date
    ? new Date(post.date).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : null

  const text = post.body ? <RichText data={post.body} className="mx-auto max-w-3xl" /> : null
  const album = post.template === 'album'

  return (
    <article>
      <Section background="sea">
        <div className="mx-auto max-w-3xl text-center">
          {when ? (
            <p className="flex items-center justify-center gap-2 text-sm font-semibold uppercase tracking-wider text-brand">
              <CalendarDays aria-hidden="true" size={16} />
              {/* A machine-readable date beside the human one, for search results. */}
              <time dateTime={post.date ?? undefined}>{when}</time>
            </p>
          ) : null}
          <h1 className="mt-3 text-3xl sm:text-4xl">{post.title}</h1>
          {post.summary ? <p className="mt-4 text-lg text-ink-soft">{post.summary}</p> : null}
        </div>
      </Section>

      <Section background="white">
        {/*
          The only thing the template changes: an album leads with the pictures
          and explains underneath, a story explains first. A notice has no
          photographs at all, so both orderings collapse to the same thing.
        */}
        {album ? (
          <>
            <PostPhotos post={post} />
            {text ? <div className="mt-10">{text}</div> : null}
          </>
        ) : (
          <>
            {text}
            {post.template === 'notice' ? null : <PostPhotos post={post} />}
          </>
        )}

        <PostVideo post={post} />
      </Section>
    </article>
  )
}
