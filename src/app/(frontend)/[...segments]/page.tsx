import config from '@payload-config'
import { getPayload } from 'payload'
import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import { notFound, permanentRedirect } from 'next/navigation'

import { PostView } from '@/components/blocks/PostView'
import { RenderBlocks } from '@/components/blocks/RenderBlocks'
import { FINE_ARTS_PAGES, FineArtsPage } from '@/components/fine-arts/FineArtsPage'
import { SPORT_PAGES, SportPage } from '@/components/sport/SportPage'
import { tickerItems } from '@/lib/ticker'
import { EmergencyNoticeBanner } from '@/components/emergency/EmergencyNoticeBanner'
import { findRedirect } from '@/lib/redirects'
import { NewsTicker } from '@/components/layout/NewsTicker'
import Link from 'next/link'

import {
  breadcrumbItems,
  breadcrumbSchema,
  eventSchema,
  faqSchema,
  newsArticleSchema,
  organisationSchema,
  ratingSchema,
  serialise,
} from '@/lib/structured-data'
import { SitePopup } from '@/components/popup/SitePopup'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import {
  getLatestUpdates,
  getNavItems,
  getQuickLinks,
  getUnits,
  resolveRoute,
} from '@/lib/site'
import type { Media, Page, Unit } from '@/payload-types'

/**
 * Turns announcement documents into the plain rows the ticker renders.
 *
 * Done on the server because working out an address needs the unit slug, and
 * because a client component cannot be handed a function to call — the first
 * attempt passed one and crashed every page with "Functions cannot be passed
 * directly to Client Components".
 */
interface RouteProps {
  params: Promise<{ segments: string[] }>
}

/**
 * The single public route.
 *
 * One catch-all handles `/{unit}`, `/{unit}/{page}` and `/{page}` rather than
 * three overlapping route files. Next resolves overlapping dynamic segments by
 * specificity rules that are easy to get subtly wrong; with one entry point the
 * precedence between "unit" and "institution page" is explicit in
 * `resolveRoute` and testable on its own.
 */
const DynamicRoute = async ({ params }: RouteProps) => {
  const { segments } = await params
  const { isEnabled: draft } = await draftMode()

  const resolved = await resolveRoute(segments, draft)
  if (!resolved) {
    /*
     * BR-SEO-07 — an address that used to be a page. Checked only once nothing
     * lives here, so a redirect can never hide a real page. `permanentRedirect`
     * is a 308, which search engines treat as "moved for good" and carry the
     * old address's standing across.
     */
    const to = await findRedirect(await getPayload({ config }), `/${(segments ?? []).join('/')}`)
    if (to) permanentRedirect(to)
    notFound()
  }

  const { unit, page, post, kind } = resolved
  const units = await getUnits()
  const navItems = await getNavItems(unit?.id ?? null, unit?.slug ?? null)
  const quickLinks = await getQuickLinks(unit?.id ?? null, unit?.slug ?? null)

  const footerUnits = units.map(({ id, slug, shortName }) => ({ id, slug, shortName }))
  /*
   * This school's own news and nobody else's — or, on a page of the main
   * site, what an administrator has picked for it. A school that had published
   * nothing used to borrow the whole institution's, so a Kindergarten outing
   * ran on the Primary strip; SIWS asked for each section's news to stay in
   * that section (2026-10-12), and a school with none now has no news in its
   * strip until it publishes some.
   */
  const updates = await getLatestUpdates(unit?.id ?? null)

  /*
   * BR-SEO-03 — schema.org data for this page, as JSON-LD.
   *
   * Emitted here rather than from `generateMetadata` because Next's metadata
   * API has no slot for arbitrary structured data, and because the schema
   * needs the resolved document, which this component already has.
   */
  const schemas = [
    organisationSchema(unit),
    kind === 'post' && post ? newsArticleSchema(post, unit) : null,
    kind === 'post' && post ? eventSchema(post, unit) : null,
    breadcrumbSchema(segments ?? [], unit, page ?? post),
    kind === 'post' ? null : faqSchema(page),
    kind === 'unit-home' ? ratingSchema(unit) : null,
  ].filter(Boolean)

  /*
   * The visible trail (Home › Kindergarten › Admissions). The same items as the
   * BreadcrumbList above, so the page and Google agree. Not on a school's home
   * page, where it would only say "Home › Kindergarten".
   */
  const crumbs = kind === 'unit-home' ? [] : breadcrumbItems(segments ?? [], unit, page ?? post)
  const pageHeading = page ? headingState(page.layout, page.title) : 'route'

  return (
    <>
      {schemas.map((schema, index) => (
        <script
          key={index}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serialise(schema) }}
        />
      ))}

      {/* FR-EMG-01 — above all other content, for this page's school. */}
      <EmergencyNoticeBanner unitId={unit?.id ?? null} units={units} />

      <SiteHeader
        unit={unit}
        units={units}
        navItems={navItems}
        quickLinks={quickLinks}
        // The tagline now sits in the identity band, so repeating it in the
        // strip immediately beneath would say the same thing twice.
        infoText={null}
        /*
         * The enquiry page, not the unit home page.
         *
         * This pointed at `/${unit.slug}` — so on every unit site the header
         * button read "Enquire about admission" and reloaded the page the
         * visitor was already on. Worse on the home page itself, where it did
         * nothing visible at all.
         *
         * Taken from `quickLinks`, which is already loaded for the header and
         * only ever holds pages that exist and are published — so this cannot
         * point at a 404, and it costs no extra query. If a unit has no
         * contact page yet, it falls back to the old behaviour rather than
         * rendering a dead button.
         */
        /*
         * THE LABEL IS PER-SECTION, because one section does not offer this.
         *
         * SIWS asked on 2026-09-01 that the Secondary Section carry no
         * admission button anywhere. This button is in the header of every
         * page of every unit site, so it was the most persistent one on that
         * section by a distance — the hero button and the Admissions tab were
         * on one page each.
         *
         * The button itself STAYS on Secondary and only its wording changes.
         * It is the header's one route to Contact, and a section whose header
         * silently loses the affordance the other three have is a navigation
         * bug rather than a content decision. What SIWS objected to was the
         * section advertising an admissions process; "Contact us" does not,
         * and it goes to the same page the old label went to.
         */
        cta={
          unit
            ? {
                label: ['secondary', 'secondary-school'].includes(unit.slug ?? '') ? 'Contact us' : 'Enquire about admission',
                href:
                  quickLinks.find((l) => l.href === `/${unit.slug}/contact`)?.href ??
                  `/${unit.slug}`,
              }
            : null
        }
      />

      <NewsTicker items={tickerItems(updates, units)} />

      <main id="main-content">
        {crumbs.length > 1 ? <Breadcrumbs items={crumbs} /> : null}

        {/* A department write-up, laid out by the template its author chose. */}
        {kind === 'post' && post ? <PostView post={post} /> : null}

        {/* Only shown when a unit has no landing page published yet. */}
        {kind === 'unit-home' && unit && !page ? <UnitPlaceholder unit={unit} /> : null}

        {page ? (
          <>
            {/*
              A hero block carries its own H1, so rendering the page title above
              it too would put two H1s on the page and break the heading outline.
            */}
            {pageHeading === 'block-h1' ? null : pageHeading === 'block-repeats-title' ? (
              /*
               * The first section repeats the page title but as a smaller
               * heading. Printing the title again would show it twice, so the
               * page's one H1 is kept for search engines and screen readers
               * only. Without it the page had no H1 at all.
               */
              <h1 className="sr-only">{page.title}</h1>
            ) : (
              <header className="siws-container pt-12 pb-2">
                <h1>{page.title}</h1>
                {page.intro ? (
                  <p className="mt-4 max-w-3xl text-lg text-ink-muted">{page.intro}</p>
                ) : null}
              </header>
            )}
            {/*
              FR-PRV-14 — a policy page says which version the reader is looking
              at. Earlier versions are kept in the page's version history.
            */}
            {!unit && page.effectiveDate && ['privacy', 'cookies', 'accessibility'].includes(page.slug) ? (
              <p className="siws-container pt-4 text-sm text-ink-muted">
                This version took effect on{' '}
                <time dateTime={page.effectiveDate}>
                  {new Date(page.effectiveDate).toLocaleDateString('en-GB', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                    timeZone: 'Asia/Kolkata',
                  })}
                </time>
                . Earlier versions are kept on record and are available on request.
              </p>
            ) : null}
            {/*
              The main site's Sports and Fencing pages have a design of their
              own, built from the same blocks (SIWS, 2026-10-16). A school's
              Sports page keeps its school's look. The Fine Arts page is laid
              out as a student gallery in the site's own design (2026-10-16).
            */}
            {!unit && SPORT_PAGES.has(page.slug) ? (
              <SportPage blocks={page.layout} />
            ) : !unit && FINE_ARTS_PAGES.has(page.slug) ? (
              <FineArtsPage blocks={page.layout} units={units} />
            ) : (
              <RenderBlocks blocks={page.layout} unit={unit} units={units} />
            )}
          </>
        ) : null}
      </main>

      <SiteFooter unit={unit} quickLinks={navItems} units={footerUnits} />

      {/* This website's popup: a school's own, or the main SIWS site's. */}
      <SitePopup unitId={unit?.id ?? null} isHome={kind === 'unit-home'} />
    </>
  )
}

/**
 * Shown when a unit exists but has no landing page yet.
 *
 * Deliberately not a 404: the unit is real and its other pages work, so the
 * honest state is "nothing published here yet" rather than "does not exist".
 */
const UnitPlaceholder = ({ unit }: { unit: Unit }) => (
  <section className="siws-container py-16">
    <h1>{unit.name}</h1>
    {unit.description ? (
      <p className="mt-5 max-w-2xl text-lg text-ink-muted">{unit.description}</p>
    ) : null}
    <p className="mt-6 text-ink-muted">
      This school&rsquo;s home page has not been published yet.
    </p>
  </section>
)

/*
 * HOW OFTEN THIS PAGE GOES BACK TO THE DATABASE.
 *
 * Every page outside the home page is rendered here, and until this was set
 * there was nothing to re-render them: the content is read through Payload's
 * LOCAL API — a direct database call, not `fetch` — so Next has no request to
 * attach a cache lifetime to and treats the result as static for the life of
 * the build.
 *
 * The symptom was not a page that never updated, which somebody would have
 * questioned immediately. It was a page that updated when it was hard-reloaded
 * and reverted on the way back to it, because a soft navigation is served from
 * the router cache while a reload is not. That reads as "the changes keep
 * coming back", and it sent us looking at the database and the seeds — neither
 * of which was wrong.
 *
 * Sixty seconds, matching the home page. Content here is edited in a CMS and
 * read by parents; a minute is far below the threshold at which anybody
 * notices a stale page, and it keeps the database out of the path of every
 * request.
 */
export const revalidate = 60

export const generateMetadata = async ({ params }: RouteProps): Promise<Metadata> => {
  const { segments } = await params
  const resolved = await resolveRoute(segments)

  if (!resolved) return { title: 'Page not found' }

  const { unit, page, post, kind } = resolved

  /*
   * A write-up carries no `page`, so without this it would fall through to the
   * branch below and inherit the unit's title and description — every news item
   * in the school appearing in search results as "Primary School".
   */
  if (kind === 'post' && post) {
    return {
      title: { absolute: withSite(post.title, unit) },
      description: post.summary ?? undefined,
      alternates: {
        canonical: unit?.slug ? `/${unit.slug}/${post.slug}` : `/${post.slug}`,
      },
      openGraph: {
        title: post.title,
        description: post.summary ?? undefined,
        type: 'article',
        publishedTime: post.date ?? undefined,
      },
    }
  }

  if (!page) {
    return {
      title: unit?.name ?? undefined,
      description: unit?.description ?? undefined,
      alternates: { canonical: unit?.slug ? `/${unit.slug}` : '/' },
    }
  }

  /**
   * A unit's landing page is served at `/{unit}`, so that — not
   * `/{unit}/home` — is its canonical address (BR-SEO-04).
   */
  const canonical =
    kind === 'unit-home' && unit?.slug
      ? `/${unit.slug}`
      : unit?.slug
        ? `/${unit.slug}/${page.slug}`
        : `/${page.slug}`
  const description = page.metaDescription || page.intro || unit?.description || undefined
  const shareImage = resolveShareImage(page, unit)

  /*
   * The title Google shows. A title written under "Search engines" is used
   * exactly as written. Otherwise the page name is followed by its school and
   * Wadala ("Admissions | SIWS Kindergarten, Wadala"): it used to be followed
   * only by the society's name, so a search result never said which school or
   * where. A school's home page is already named after the school.
   */
  const title = page.metaTitle?.trim()
    ? page.metaTitle.trim()
    : kind === 'unit-home'
      ? `${page.title} | South Indians' Welfare Society, Mumbai`
      : withSite(page.title, unit)

  return {
    title: { absolute: title },
    description,
    // BR-SEO-04 — canonical URLs, and per-page indexing directives.
    alternates: { canonical },
    robots: page.noIndex ? { index: false, follow: true } : undefined,
    openGraph: {
      title,
      description,
      url: canonical,
      // A page is part of a website; only news write-ups are articles.
      type: 'website',
      ...(shareImage ? { images: [{ url: shareImage }] } : {}),
    },
  }
}

/** "Wadala" is added unless the school's name already says it. */
const schoolLabel = (unit: Unit): string => {
  const name = unit.name ?? 'SIWS'
  return /wadala/i.test(name) ? name : `${name}, Wadala`
}

/** A page or post name followed by where it is: its school, or SIWS Wadala. */
const withSite = (name: string, unit: Unit | null): string =>
  `${name} | ${unit ? schoolLabel(unit) : 'SIWS Wadala, Mumbai'}`

/** Home › School › Page, as links. */
const Breadcrumbs = ({ items }: { items: { name: string; path: string }[] }) => (
  <nav aria-label="Breadcrumb" className="siws-container pt-5 text-sm text-ink-muted">
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-1">
      {items.map((item, index) => {
        const last = index === items.length - 1
        return (
          <li key={item.path} className="flex items-center gap-x-2">
            {index > 0 ? <span aria-hidden="true">›</span> : null}
            {last ? (
              <span aria-current="page">{item.name}</span>
            ) : (
              <Link href={item.path} className="underline-offset-2 hover:underline">
                {item.name}
              </Link>
            )}
          </li>
        )
      })}
    </ol>
  </nav>
)

/**
 * Who carries the page's one H1.
 *
 * - `block-h1`: the first section renders it (a banner, or a section whose
 *   heading is the page title set as a main heading).
 * - `block-repeats-title`: the first section shows the title, but as a smaller
 *   heading, so the H1 is added for search engines only.
 * - `route`: the route prints the title as the H1 above the sections.
 */
const headingState = (
  layout: Page['layout'],
  title?: string,
): 'block-h1' | 'block-repeats-title' | 'route' => {
  if (!hasOwnHeading(layout, title)) return 'route'
  const first = (Array.isArray(layout) ? layout[0] : undefined) as
    | { blockType?: string; headingLevel?: unknown }
    | undefined
  if (
    first?.blockType === 'heroEnquiry' ||
    first?.blockType === 'hero' ||
    first?.blockType === 'heroMarquee' ||
    first?.headingLevel === 'h1'
  )
    return 'block-h1'
  return 'block-repeats-title'
}

/**
 * True when the first section already renders the page's H1.
 *
 * Checked against the first block only: a hero further down the page would not
 * be acting as the page heading, so the title header still belongs above it.
 */
const hasOwnHeading = (layout: Page['layout'], title?: string): boolean => {
  const first = Array.isArray(layout) ? layout[0] : undefined
  if (!first) return false

  /*
   * A banner always carries the page's heading itself.
   *
   * `heroMarquee` was missing from this list, and the moment the section home
   * pages moved onto it the route began printing the page title above the
   * banner — "SIWS Primary School" in plain type, immediately above a banner
   * already saying it. The block renders its own h1 exactly as `hero` does.
   */
  if (
    first.blockType === 'heroEnquiry' ||
    first.blockType === 'hero' ||
    first.blockType === 'heroMarquee'
  )
    return true

  /*
   * A first section whose heading is the page title is also the page's
   * heading, whatever kind of block it is.
   *
   * Without this the route printed the title above a section that already said
   * the same thing — "Our History" immediately above "Our History". The check
   * is on the heading rather than on a list of block types, so it holds for
   * any block an editor happens to start a page with.
   */
  const heading = (first as { heading?: unknown }).heading
  if (typeof heading !== 'string' || typeof title !== 'string') return false
  return heading.trim().toLowerCase() === title.trim().toLowerCase()
}

/** Page share image, falling back to the unit hero (BR-SEO-05). */
const resolveShareImage = (page: Page, unit: Unit | null): string | null => {
  const candidates: unknown[] = [page.ogImage, unit?.heroImage, unit?.logo]

  for (const candidate of candidates) {
    if (candidate && typeof candidate === 'object') {
      const media = candidate as Media
      // Prefer the 1200×630 derivative generated for social platforms.
      const og = media.sizes?.og?.url
      if (typeof og === 'string' && og.length > 0) return og
      if (typeof media.url === 'string' && media.url.length > 0) return media.url
    }
  }

  return null
}

export default DynamicRoute
