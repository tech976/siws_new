import type { CollectionConfig } from 'payload'

import { blockUnconsentedChildImages } from '@/hooks/child-consent'
import type { Post } from '@/payload-types'

import { readVersionsLike,
  createScoped,
  deleteOwnWriting,
  readPublishedOrScoped,
  updateScoped,
} from '@/access'
import { SECTIONS } from '@/access/roles'
import { isAdmin, isMainSiteOnlyEditor, type AccessUser } from '@/access/user'
import { slugField } from '@/fields/slug'
import { timerBox } from '@/fields/publishing'
import { constrainUnitToScope } from '@/hooks/workflow'
import { ensureUniqueSlugPerUnit } from '@/hooks/unique-slug'
import { richTextField } from '@/fields/richText'
import { hideFromHod } from '@/fields/hod-simple'
import { mainHomepageField } from '@/fields/main-homepage'
import { newsStripFields, tidyNewsStripDates } from '@/fields/news-strip'
import { mainHomepageEndpoint } from '@/endpoints/main-homepage'
import { revalidateAfterChange, revalidateAfterDelete } from '@/hooks/revalidate'
import { recordRedirectOnMove } from '@/lib/redirects'
import { nameNewsPhotos } from '@/hooks/name-news-photos'
import { removeTypedTwins } from '@/utilities/typed-news'

/**
 * A department update — "Independence Day Celebrations 2026" — written by the
 * head of department and laid out by a template.
 *
 * WHY THIS IS NOT A PAGE. The trustees' feedback on the block-based editor was
 * that it "is presently built for web designers" and "too complex for our
 * HODs", and that they "should manage content only and should not have to
 * design or create web pages". Pages give an editor a blank canvas and thirty
 * section types; that flexibility is exactly the problem. This collection asks
 * for the six things they listed — template, title, date, text, photographs,
 * video — and the layout is decided by the template, not the author.
 *
 * The address comes out as `/{unit}/{slug}`, e.g. `/primary/independence-day-2026`,
 * built from the title and the year so nobody has to think about URLs either.
 */
export const Posts: CollectionConfig = {
  slug: 'posts',
  labels: { singular: 'News & Event', plural: 'News & Events' },

  access: {
    read: readPublishedOrScoped,
    create: createScoped(SECTIONS.events),
    update: updateScoped(SECTIONS.events),
    readVersions: readVersionsLike(updateScoped(SECTIONS.events)),
    delete: deleteOwnWriting(SECTIONS.events),
  },

  admin: {
    useAsTitle: 'title',
    defaultColumns: ['title', 'kind', 'date', 'unit', 'showOnHome', '_status'],
    /*
     * The two preview controls Payload puts in the header are icons with no
     * visible label — an eye and an arrow. They are perfectly discoverable to
     * someone who has used the panel before and invisible to a teacher opening
     * it for the first time, so the description names them.
     */
    description:
      'Fill in the steps below, then use the eye icon at the top to see the page beside your writing, or the arrow to open it in a new tab. Nothing is public until you press Publish. To take a published item off the website again, open the ⋮ menu beside the Publish button and choose Unpublish.',
    group: 'Content',
    // Not in a sports / fine arts teacher's menu: their account runs main-site
    // pages only, and the schools' news is not theirs (SIWS, 2026-11-03).
    hidden: ({ user }) => isMainSiteOnlyEditor(user as unknown as AccessUser | null),

    /*
     * BR-EDIT-04, and the trustees' own words: the HOD "should be able to
     * preview the page, make any necessary changes, and then click the Publish
     * button". Both the Preview button and the side-by-side pane go through
     * `/next/preview`, which signs the user in to Next's draft mode first —
     * linking straight at the address would 404, because an unpublished page
     * genuinely is not on the public site yet.
     */
    preview: (doc) => buildPreviewURL(doc as Partial<Post>),
    livePreview: {
      url: ({ data }) => buildPreviewURL(data as Partial<Post>),
      breakpoints: [
        { name: 'mobile', label: 'Mobile', width: 390, height: 844 },
        { name: 'tablet', label: 'Tablet', width: 834, height: 1112 },
        { name: 'desktop', label: 'Desktop', width: 1280, height: 800 },
      ],
    },
  },

  versions: {
    /*
     * Drafts, but NOT autosave.
     *
     * BR-EDIT-04 — "preview changes before publishing" — is what drafts give
     * us, and it is the preview-then-publish loop the trustees asked for by
     * name. Autosave was the obvious extra kindness for a non-technical author
     * and turned out to be the opposite: Payload writes the document the moment
     * the form opens, so every abandoned "new write-up" left an untitled draft
     * behind. Two screenshots produced two of them, and an HOD's list would
     * have filled with numbered blanks nobody could identify.
     *
     * Saving is now deliberate: Save draft, then Publish.
     */
    drafts: true,
    maxPerDoc: 20,
  },

  hooks: {
    beforeValidate: [ensureUniqueSlugPerUnit('posts')],
    beforeChange: [constrainUnitToScope, tidyNewsStripDates, blockUnconsentedChildImages],
    /*
     * News appears in the ticker, on section home pages and on the news
     * listing, none of which is the post's own address — so a teacher who
     * published an item saw nothing change and published it again. Dropping
     * the whole tree is what every other rendered collection does, for the
     * same reason.
     */
    afterChange: [recordRedirectOnMove, nameNewsPhotos, revalidateAfterChange],
    afterDelete: [
      /*
       * A deleted story is deleted from the page as well. Some stories are on
       * a News page twice — as this item, and typed into the page when the
       * site was built — and the typed copy is the one a visitor sees. Without
       * this, deleting the item took it out of the panel and left it on the
       * site, with nothing left in the panel to unpublish. See `typed-news.ts`.
       *
       * Never the reason a delete fails: the item is gone either way.
       */
      async ({ doc, req }) => {
        try {
          const unit = (doc as { unit?: unknown }).unit
          const unitId =
            unit && typeof unit === 'object' && 'id' in unit
              ? ((unit as { id: number | string }).id ?? null)
              : typeof unit === 'number' || typeof unit === 'string'
                ? unit
                : null
          await removeTypedTwins({ req, unitId, title: (doc as { title?: unknown }).title })
        } catch (error) {
          req.payload.logger.error({ err: error }, 'Could not remove the typed copy of a deleted story')
        }
        return doc
      },
      revalidateAfterDelete,
    ],
  },

  endpoints: [mainHomepageEndpoint('posts')],

  fields: [
    /*
     * Chooses "Event" when the form was opened from the dashboard's "Add an
     * event" link. Renders nothing; see the component.
     */
    {
      name: 'openedAs',
      type: 'ui',
      admin: { components: { Field: '@/components/admin/PrefillKind#PrefillKind' } },
    },
    /*
     * NEWS OR EVENT, and it is the first thing asked because it decides where
     * the item appears: the News page lists one, the Events page the other.
     *
     * It was one undivided list. The website has shown News and Events as two
     * tabs since 2026-09-02, and the panel showing a single "News & Events"
     * meant an HOD had no way to say which they were writing — everything
     * landed on News. Existing items were all news, and are set to it.
     */
    {
      name: 'kind',
      type: 'select',
      required: true,
      defaultValue: 'news',
      index: true,
      options: [
        { label: 'News — something that has happened', value: 'news' },
        { label: 'Event — a celebration, competition or special day', value: 'event' },
        /*
         * A prize or award. It is listed on the school's Achievements page,
         * and on the News page with the rest — a win is news as well. The
         * news strip gives it its own gold tag, so a parent scanning the strip
         * can tell a win from a notice without reading either.
         */
        { label: 'Achievement — a prize or an award', value: 'achievement' },
        /*
         * A notice: examinations begin on the 26th, the school is closed on
         * Friday. These were "Ticker announcements", a collection of their own
         * with a list of their own, and SIWS asked for that to go (2026-10-12:
         * "remove ticker section, it's not needed… add another option for the
         * announcement"). It is the same thing as the three above — a line in
         * the strip that opens onto a page — so it is written in the same
         * place. Listed on the News page with the rest.
         */
        { label: 'Announcement — a notice for parents and students', value: 'announcement' },
      ],
      label: 'Step 1 — What kind of item is this?',
      admin: {
        description:
          'News and announcements appear on your News page, events on your Events page, and achievements on your Achievements page as well as under News. Each shows a coloured tag in the news strip at the top of your school’s pages.',
      },
    },
    {
      name: 'template',
      type: 'select',
      required: true,
      defaultValue: 'story',
      options: [
        { label: 'Story — text first, then the photographs', value: 'story' },
        { label: 'Photo album — the photographs first, text underneath', value: 'album' },
        { label: 'Notice — text only, for a short announcement', value: 'notice' },
      ],
      label: 'Step 2 — How should the page look?',
      admin: {
        description: 'You can change this later and look again.',
      },
    },
    {
      name: 'title',
      type: 'text',
      required: true,
      maxLength: 140,
      label: 'Step 3 — What is it called?',
      admin: { description: 'For example: Independence Day Celebrations 2026' },
    },
    {
      name: 'date',
      type: 'date',
      required: true,
      defaultValue: () => new Date().toISOString(),
      label: 'Step 4 — When was it?',
      admin: {
        description: 'The day it happened, or the day it is happening.',
        date: { pickerAppearance: 'dayOnly', displayFormat: 'd MMMM yyyy' },
      },
    },
    {
      name: 'summary',
      type: 'textarea',
      maxLength: 300,
      label: 'Step 5 — In one or two sentences, what happened?',
      admin: {
        description:
          'This is what people read first, and what shows up on Google. Plain sentences are best.',
      },
    },
    richTextField({
      name: 'body',
      simple: true,
      label: 'Step 6 — The full write-up (optional)',
      admin: {
        description:
          'Only if you want to say more. A photo album often needs nothing here at all.',
      },
    }),
    /*
     * "Add many photos at once": a drop box that uploads every file chosen and
     * adds them to the photographs below. See the component.
     */
    {
      name: 'addPhotos',
      type: 'ui',
      admin: { components: { Field: '@/components/admin/AddManyPhotos#AddManyPhotos' } },
    },
    {
      name: 'photos',
      type: 'upload',
      relationTo: 'media',
      hasMany: true,
      label: 'Step 7 — Photographs',
      admin: {
        description:
          'Use the box above to add many photos at once. All of them are shown on this item’s page; lists show the first one with a “See all photos” link.',
      },
    },
    /*
     * PHOTO SECTIONS (2026-12-11). An event such as a sports meet has parts —
     * the opening, the competitions, the prize-giving — and a single wall of
     * photographs could not show which was which. Each section is a heading,
     * an optional line of text and its own photographs. Optional: an item
     * without sections looks exactly as before.
     *
     * A section with no photographs yet is not shown on the website, so a
     * heading can be set up ahead of the photographs arriving.
     */
    {
      name: 'photoSections',
      type: 'array',
      label: 'Step 7b — Photo sections (optional)',
      labels: { singular: 'Photo section', plural: 'Photo sections' },
      admin: {
        initCollapsed: true,
        description:
          'To show photos under headings — for example “Ribbon cutting and Deep Prajwalan”, “Races”, “Prize distribution”. Add a section, type its heading and choose its photos. A section with no photos yet stays hidden on the website.',
        components: { RowLabel: '@/components/admin/ItemRowLabel#ItemRowLabel' },
      },
      fields: [
        {
          name: 'heading',
          type: 'text',
          required: true,
          maxLength: 80,
          label: 'Heading',
        },
        {
          name: 'note',
          type: 'textarea',
          maxLength: 300,
          label: 'A line about this part (optional)',
        },
        {
          name: 'photos',
          type: 'upload',
          relationTo: 'media',
          hasMany: true,
          label: 'Photos for this section',
        },
      ],
    },
    {
      name: 'video',
      type: 'group',
      label: 'Step 8 — Video (optional)',
      admin: { description: 'Paste a YouTube link, or upload a file. Leave it empty if none.' },
      fields: [
        {
          name: 'youtubeUrl',
          type: 'text',
          label: 'YouTube link',
          admin: { description: 'Paste the address from the browser bar. Leave blank if none.' },
          validate: (value: unknown) => {
            if (!value || typeof value !== 'string' || value.trim() === '') return true
            /*
             * Only accept the addresses a person actually copies. Storing the
             * raw link and parsing it at render time means a mistyped one shows
             * up here, at the point of entry, rather than as an empty box on a
             * published page.
             */
            const ok = /^https?:\/\/(www\.)?(youtube\.com\/(watch\?v=|live\/|shorts\/)|youtu\.be\/)[\w-]{6,}/i
            return ok.test(value.trim())
              ? true
              : 'That does not look like a YouTube address. It should start with https://www.youtube.com/watch?v=… or https://youtu.be/…'
          },
        },
        {
          name: 'file',
          type: 'upload',
          relationTo: 'media',
          label: 'Or upload a video file',
        },
      ],
    },
    {
      name: 'unit',
      type: 'relationship',
      relationTo: 'units',
      index: true,
      admin: {
        position: 'sidebar',
        description: 'Which school this belongs to. Yours is filled in for you.',
        condition: hideFromHod,
      },
      access: {
        update: ({ req }) => {
          const user = req.user as AccessUser | null
          return isAdmin(user) || Boolean(user)
        },
      },
    },
    mainHomepageField('item'),
    ...newsStripFields,
    /*
     * Built from the title, and shown read-only. The trustees were explicit
     * that an HOD should not be handling addresses; leaving the field visible
     * but locked means they can still see where the page will live, which is
     * what they asked to be able to check before publishing.
     */
    {
      ...slugField({ sourceField: 'title', unique: false, guardReserved: true }),
      admin: {
        position: 'sidebar',
        readOnly: true,
        description: 'The web address, made from the title. Filled in automatically.',
        condition: hideFromHod,
      },
    },
    /*
     * Scheduling is hidden from an HOD, not removed. "Publish on 14 August at
     * 09:00" is a genuinely useful thing for the office to be able to do, and a
     * genuinely confusing pair of fields to meet when all you wanted was to put
     * up yesterday's sports day. They press Publish; the office schedules.
     */
    // Teachers set their own timer (SIWS, 2026-11-13: "from which time to which
    // time the news or event should be live").
    timerBox('news or event'),
  ],
}

/**
 * The URL of the preview *handler* for a write-up.
 *
 * Only the id travels. The handler loads the document itself and works out the
 * public path, which matters because the live-preview pane calls this with the
 * current form state — where `unit` is a bare id rather than the populated unit
 * — and Payload's URL builders are synchronous, so no lookup is possible here.
 *
 * Deriving the destination server-side also means the redirect target never
 * comes from the query string, so this cannot become an open redirect.
 */
const buildPreviewURL = (doc: Partial<Post>): string => {
  if (doc?.id === undefined || doc?.id === null) return '/'

  const params = new URLSearchParams({
    collection: 'posts',
    id: String(doc.id),
    previewSecret: process.env.PREVIEW_SECRET ?? '',
  })

  return `/next/preview?${params.toString()}`
}
