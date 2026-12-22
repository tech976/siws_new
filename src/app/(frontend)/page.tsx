import type { Metadata } from 'next'
import { draftMode } from 'next/headers'
import Link from 'next/link'

import { RenderBlocks } from '@/components/blocks/RenderBlocks'
import { EmergencyNoticeBanner } from '@/components/emergency/EmergencyNoticeBanner'
import { SitePopup } from '@/components/popup/SitePopup'
import { SiteFooter } from '@/components/layout/SiteFooter'
import { SiteHeader } from '@/components/layout/SiteHeader'
import { NewsTicker } from '@/components/layout/NewsTicker'
import {
  getInstitutionPage,
  getLatestUpdates,
  getNavItems,
  getQuickLinks,
  getUnits,
} from '@/lib/site'
import { tickerItems } from '@/lib/ticker'
import { faqSchema, organisationSchema, serialise, websiteSchema } from '@/lib/structured-data'

/** Banners that print the page's H1 themselves. */
const H1_BANNERS = new Set(['hero', 'heroEnquiry', 'heroMarquee'])

/**
 * Regenerate at most once a minute.
 *
 * Without this the portal is prerendered at build time and its content is
 * frozen until the next deploy — a content manager's change would never appear.
 * Sixty seconds also matches the ceiling FR-EMG-12 sets for a notice to reach
 * cached pages.
 */
export const revalidate = 60

const TAGLINE = 'From KG to PG — Inspiring Excellence Since 1934'

/**
 * SRS 4.1 — the main SIWS portal.
 *
 * The page body comes from an ordinary institution-wide CMS page (slug `home`,
 * no unit), so SIWS staff edit the front page exactly as they edit any other.
 * It was previously hard-coded in this file, which meant the one page most
 * likely to need updating was the only one nobody could change.
 *
 * The fallback below renders only when that page has not been published yet.
 */
const PortalHome = async () => {
  const { isEnabled: draft } = await draftMode()

  const [units, navItems, quickLinks, page, updates] = await Promise.all([
    getUnits(),
    getNavItems(null, null),
    getQuickLinks(null, null),
    getInstitutionPage('home', draft),
    /*
     * What an administrator has ticked for the main homepage, from any
     * school. It was every school's, unpicked; SIWS asked for a selection.
     */
    getLatestUpdates(null),
  ])

  const footerUnits = units.map(({ id, slug, shortName }) => ({ id, slug, shortName }))

  return (
    <>
      {/* BR-SEO-03 — the institution itself, for the portal's own page. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serialise(organisationSchema(null)) }}
      />
      {/* The website and its search box, which Google can show under the result. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serialise(websiteSchema()) }}
      />
      {/* The home page's question-and-answer section, as the unit pages already do. */}
      {faqSchema(page) ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serialise(faqSchema(page)) }}
        />
      ) : null}

      {/* FR-EMG-01 — the portal belongs to no school, so institution-wide notices only. */}
      <EmergencyNoticeBanner unitId={null} units={units} />

      <SiteHeader units={units} navItems={navItems} quickLinks={quickLinks} infoText={TAGLINE} />

      <NewsTicker items={tickerItems(updates, units)} />

      <main id="main-content">
        {page ? (
          <>
            {/*
              The banner normally carries the page's one H1. If the page is ever
              rebuilt to start with something else, the H1 is kept for search
              engines and screen readers so the home page is never without one.
            */}
            {H1_BANNERS.has(String((page.layout?.[0] as { blockType?: string } | undefined)?.blockType)) ? null : (
              <h1 className="sr-only">{page.title || "South Indians' Welfare Society (SIWS)"}</h1>
            )}
            <RenderBlocks blocks={page.layout} units={units} />
          </>
        ) : (
          <FallbackIntro unitCount={units.length} />
        )}
      </main>

      <SiteFooter quickLinks={navItems} units={footerUnits} />

      {/* The main SIWS website's popup (Content → Popups, no school chosen). */}
      <SitePopup unitId={null} isHome />
    </>
  )
}

/**
 * Shown only before the portal's own page exists — on a fresh install, or if it
 * were ever unpublished. Deliberately minimal: anything richer here would be a
 * second copy of the front page that nobody maintains.
 */
const FallbackIntro = ({ unitCount }: { unitCount: number }) => (
  <section className="siws-container py-20">
    <h1>
      South Indians&rsquo; Welfare Society <span className="heading-accent">(SIWS)</span>
    </h1>
    <p className="mt-5 max-w-2xl text-lg text-ink-muted">{TAGLINE}</p>

    {unitCount === 0 ? (
      <p className="mt-8 text-ink-muted">
        No schools have been published yet. Add them under{' '}
        <strong>Configuration → Schools</strong> in the admin panel.
      </p>
    ) : (
      <p className="mt-8">
        <Link href="/kindergarten" className="btn-primary">
          Visit SIWS Kindergarten
        </Link>
      </p>
    )}
  </section>
)

export const generateMetadata = async (): Promise<Metadata> => {
  const page = await getInstitutionPage('home')

  return {
    // Absolute, so the site name is not added to it a second time.
    title: {
      absolute: page?.metaTitle?.trim() || "SIWS Wadala, Mumbai | KG to PG School & Junior College since 1934",
    },
    description:
      page?.metaDescription ||
      page?.intro ||
      'SIWS has served Mumbai since 1934, offering a complete educational journey from Kindergarten to Postgraduate studies.',
    alternates: { canonical: '/' },
  }
}

export default PortalHome
