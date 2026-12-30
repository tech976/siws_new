/**
 * How much each address matters, as set out in the SEO team's sitemap
 * ("sitemap - SIWS.xml", December 2026).
 *
 * Their file gives four levels. Most addresses sit on the standard one, so
 * only the exceptions are listed here; a page or notice published later takes
 * the standard level without anybody editing this file.
 */

const HOME = 1
const HIGH = 0.8
const STANDARD = 0.64
const LOW = 0.512

const HIGH_PATHS = new Set([
  '/kindergarten',
  '/primary-school',
  '/secondary-school',
  '/junior-college',
  '/about',
  '/history',
  '/vision-mission',
  '/gallery',
  '/scholarships',
  '/sports',
  '/fine-arts',
  '/contact',
  '/kindergarten/contact',
  '/primary-school/contact',
  '/secondary-school/contact',
  '/junior-college/contact',
  '/kindergarten/annual-competitions-2026',
  '/primary-school/our-students-won-prizes-at-josephite-inter-school-competition',
  '/privacy',
  '/accessibility',
])

const LOW_PATHS = new Set([
  '/kindergarten/download-centre',
  '/primary-school/christmas-celebration',
  '/primary-school/elocution-competition-of-grade-4',
  '/primary-school/gandhiji-jayanthi-celebration',
])

/** The sitemap priority of a path such as `/` or `/kindergarten/about`. */
export const sitemapPriority = (path: string): number => {
  if (path === '/') return HOME
  if (HIGH_PATHS.has(path)) return HIGH
  if (LOW_PATHS.has(path)) return LOW
  return STANDARD
}
