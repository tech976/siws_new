import Image from 'next/image'
import Link from 'next/link'

import type { Unit } from '@/payload-types'

import { PrimaryNav, type HeaderCta, type NavItem } from './PrimaryNav'
import type { QuickLink } from './QuickLinks'
import { SectionSwitcher } from './SectionSwitcher'

interface SiteHeaderProps {
  /** The unit whose site is being viewed, or null on the main portal. */
  unit?: Unit | null
  /** Every section, for the switcher along the top. */
  units?: Unit[]
  navItems: NavItem[]
  /** SRS 5.24 — most-requested destinations, right of the header. */
  quickLinks?: QuickLink[]
  /** The sea strip beneath the bar. */
  infoText?: string | null
  cta?: HeaderCta | null
}

/**
 * The main SIWS site's enquiry button.
 *
 * The main site belongs to no one school, so instead of a single link the
 * button opens a short list of sections, and each choice goes to the page
 * that section's own "Enquire about admission" button opens. The sections
 * listed are the ones SIWS asked for on 2026-12-15.
 */
const PORTAL_CTA: HeaderCta = {
  label: 'Enquire about admission',
  href: '/kindergarten/contact',
  options: [
    { label: 'Kindergarten', href: '/kindergarten/contact' },
    { label: 'Primary', href: '/primary-school/contact' },
    { label: 'Secondary', href: '/secondary-school/contact' },
    { label: 'Junior College', href: '/junior-college/contact' },
  ],
}

/**
 * The site header, in three bands — the structure SIWS asked for after seeing
 * siwscollege.edu.in:
 *
 *   1. SECTIONS      every SIWS section, on the blue bar. Always the same.
 *   2. IDENTITY      crest, wordmark, and the name of the section you are in.
 *   3. NAVIGATION    that section's own menu — About, Academics, Admissions…
 *
 * The split is what makes the group legible. Band 1 answers "which school is
 * this, and what else is there?"; band 3 answers "what is on this school's
 * site?". Collapsing them into one menu, as the previous header did, made a
 * five-school institution look like one site with a long menu.
 *
 * Only band 3 is interactive on the client; 1 and 2 render on the server.
 */
export const SiteHeader = ({ unit, units = [], navItems, quickLinks = [], infoText, cta }: SiteHeaderProps) => {
  // On the main site (no unit) the enquiry button is always the section chooser.
  const headerCta = unit ? cta : (cta ?? PORTAL_CTA)
  const home = unit?.slug ? `/${unit.slug}` : '/'
  const title = unit?.name ?? "South Indians' Welfare Society"

  /**
   * The line under the name. `tagline` is the section's own — "Maharashtra
   * State Board | Grades 1 to 4" — and the PORTAL, which has no unit, prints
   * the institution line. Nothing is invented: the college's "NAAC
   * Re-Accredited A Grade with 3.15 CGPA" belongs to the college and is not
   * repeated over a school.
   *
   * A SECTION THAT CARRIES NO TAGLINE PRINTS NOTHING, which is why this is a
   * ternary on `unit` rather than `unit?.tagline ?? …`. Junior College asked
   * for its line to be taken off; with `??` the empty field fell through to
   * the institution motto, so the line a school had removed came back reading
   * "From KG to PG" over a Standard XI page.
   */
  const tagline = unit ? unit.tagline : 'From KG to PG — Inspiring Excellence Since 1934'

  const place = [unit?.addressLine2, unit?.city, unit?.postalCode].filter(Boolean).join(', ')

  /**
   * Both office numbers, in the order the school gives them, with the
   * blanks dropped so a section carrying one prints one.
   */
  const phones = (
    unit?.hidePhoneInHeader ? [] : [unit?.phone, unit?.phoneAlt]
  ).filter((value): value is string => typeof value === 'string' && value.length > 0)

  return (
    <>
      {/*
       * The section bar is pinned, and sits OUTSIDE <header> to make that work.
       *
       * `position: sticky` holds an element only while its containing block is
       * on screen. Nested inside <header>, the bar would unstick the moment the
       * identity band scrolled past — about 200px in. As a direct child of the
       * page its containing block is <body>, so it stays for the whole scroll.
       *
       * It keeps its own `<nav aria-label="SIWS sections">`, which is a landmark
       * in its own right, so nothing is lost by taking it out of the banner.
       */}
      <div className="sticky top-0 z-50">
        <SectionSwitcher units={units} currentSlug={unit?.slug ?? null} />
      </div>

    <header className="relative z-40 bg-white">

      {/* --- Band 2: identity ------------------------------------------- */}
      {/*
        A SHALLOWER BAND than it was (SIWS, 2026-10-06: "reduce the size of the
        header a bit"). `py-5` with a 6rem crest put the first words of a page
        well below the fold on a laptop. `py-2.5`, a 5rem crest and tighter
        gaps between the four lines of type take about 40px off every page —
        roughly what the news strip below costs — without shrinking the
        school's name, which is the one thing here a visitor reads at a glance.
      */}
      <div className="siws-container flex items-center gap-5 py-2.5 sm:gap-7">
        <Link href={home} className="shrink-0" aria-label={`${title} — home`}>
          <Image
            src="/brand/logo.png"
            alt="South Indians' Welfare Society (SIWS) crest"
            width={220}
            height={220}
            priority
            className="h-14 w-auto sm:h-16 lg:h-20"
          />
        </Link>

        <div className="min-w-0">
          <Link href={home} className="block">
            {/*
              `notranslate` — the acronym is a proper noun and Google
              transliterates it into the target script ("एसआईडब्ल्यूएस"),
              which is not the school's name in any language. The same class
              guards the section names below, for the same reason: a parent
              looking for "SIWS High School, Wadala" is looking for those
              words, and a school whose own name changes with the language
              selector is not identifiable.
            */}
            <span
              className="notranslate block text-2xl leading-none tracking-wide text-brand sm:text-3xl"
              style={{ fontFamily: 'var(--font-display)' }}
              translate="no"
            >
              SIWS!!
            </span>
            <span className="mt-1 block text-sm leading-snug font-bold text-brand uppercase sm:text-base">
              {title}
            </span>
          </Link>

          {tagline ? <p className="mt-0.5 truncate text-sm text-ink-soft">{tagline}</p> : null}

          {place ? (
            <p className="mt-0.5 text-xs text-ink-muted sm:text-sm">
              {place}
              {/*
                BOTH numbers, not the first one. A section with two office
                lines was printing half of what a parent needs, because the
                unit used to carry a single `phone`. Joined with "or" —
                the same wording the section's own contact page uses, so
                the pair reads the same wherever it is met.
              */}
              {/*
                Tap-to-call links since the SEO audit (2026-10-21): on a phone
                a parent can ring the office straight from the header, and the
                call can be counted as an enquiry.
              */}
              {phones.length > 0 ? ' | ' : null}
              {phones.map((number, index) => (
                <span key={number}>
                  {index > 0 ? ' or ' : null}
                  <a href={`tel:${number.replace(/[^\d+]/g, '')}`} className="hover:underline">
                    {number}
                  </a>
                </span>
              ))}
            </p>
          ) : null}
        </div>
      </div>

      {/* --- Band 3: this section's own navigation ---------------------- */}
      {navItems.length > 0 || headerCta ? (
        <div className="relative border-y border-line">
          {/*
            WRAPS RATHER THAN SQUASHES. A unit with nine top-level items
            (Primary) left the enquiry button 83px wide, truncated mid-word,
            while a unit with seven (Kindergarten) gave it 224px. The row
            drops the controls to a second line when the menu is long, so the
            call to action is readable on every section instead of only the
            short ones.

            Since 2026-09-02 the menu itself also wraps internally — see
            `PrimaryNav` — because Kindergarten now publishes thirteen
            top-level pages and no single line holds them.

            `items-start` at every width, so the enquiry cluster sits level
            with the FIRST row of links. It was `items-center` up to 1200px,
            which centred that cluster against the full height of a two-row
            menu and left the enquiry button floating well below the links it
            belongs beside — the thing SIWS flagged on 2026-09-02.
          */}
          <div className="siws-container flex flex-wrap items-start gap-x-4 gap-y-2 py-2">
            <PrimaryNav items={navItems} quickLinks={quickLinks} cta={headerCta} />
          </div>
        </div>
      ) : null}

      {infoText ? <p className="info-strip">{infoText}</p> : null}
    </header>
    </>
  )
}
