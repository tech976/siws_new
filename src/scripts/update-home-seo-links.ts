import { loadEnv } from '@/utilities/load-env'

loadEnv()

const { isDeepStrictEqual } = await import('node:util')
const { getPayload } = await import('payload')
const { default: config } = await import('@payload-config')

/**
 * Adds the five links in the client's homepage document ("SIWS Homepage SEO
 * content", December 2026). The wording itself is already on the page:
 *
 *   - Kindergarten, Primary School, Secondary School and Junior College, in the
 *     second paragraph of "About South Indians' Welfare Society"
 *   - "sports programme", in the last answer of "Frequently Asked Questions"
 *
 * For the LIVE site, where staff edit this page: only those two paragraphs are
 * touched, and the script stops without writing if either is not worded as
 * expected or if unpublished edits are waiting.
 *
 * Usage:  npx tsx src/scripts/update-home-seo-links.ts [--apply]
 * Without --apply it prints what it would do and writes nothing.
 *
 * SAFE TO RUN TWICE: anything already in place is skipped.
 */

const APPLY = process.argv.includes('--apply')

const ABOUT_HEADING = "About South Indians' Welfare Society"
const ABOUT_TEXT =
  'The SIWS educational group comprises Kindergarten, Primary School, Secondary School, Junior College and Degree College, providing a seamless learning journey under one trusted institution, a continuity that sets it apart among schools in Mumbai. While firmly rooted in Indian values, SIWS embraces innovation, technology, and modern teaching methodologies to prepare students for a rapidly evolving world.'
const ABOUT_LINKS: Link[] = [
  { id: 'siwshomelink000000000001', words: 'Kindergarten', url: '/kindergarten' },
  { id: 'siwshomelink000000000002', words: 'Primary School', url: '/primary-school' },
  { id: 'siwshomelink000000000003', words: 'Secondary School', url: '/secondary-school' },
  { id: 'siwshomelink000000000004', words: 'Junior College', url: '/junior-college' },
]

const FAQ_HEADING = 'Frequently Asked Questions'
const FAQ_QUESTION = 'What facilities and activities does SIWS offer beyond academics?'
const FAQ_TEXT =
  'SIWS has science laboratories, a sports programme, an Arts, Fine Arts and Philosophical Centre, yoga and meditation, and scholarships for deserving students.'
const FAQ_LINKS: Link[] = [{ id: 'siwshomelink000000000005', words: 'sports programme', url: '/sports' }]

type Link = { id: string; words: string; url: string }
type Node = { type?: string; text?: string; children?: Node[]; [key: string]: unknown }
type RichText = { root: Node }
type Block = {
  blockType: string
  heading?: string | null
  content?: RichText | null
  items?: { question?: string; answer?: RichText }[]
  [key: string]: unknown
}
type PageDoc = { id: number; title: string; updatedAt: string; _status?: string; layout?: Block[] }

const plain = (value: unknown): string => {
  const node = value as (Node & { root?: Node }) | null | undefined
  if (!node) return ''
  if (node.root) return plain(node.root)
  if (typeof node.text === 'string') return node.text
  return (node.children ?? []).map(plain).join('')
}

const stop = (reason: string): never => {
  throw new Error(`${reason} Nothing was written.`)
}

const only = (layout: Block[], blockType: string, heading: string): number => {
  const found = layout.flatMap((block, index) =>
    block.blockType === blockType && block.heading?.trim() === heading ? [index] : [],
  )
  if (found.length !== 1) stop(`Expected one "${heading}" section and found ${found.length}.`)
  return found[0] as number
}

const linksIn = (paragraph: Node): string[][] =>
  (paragraph.children ?? [])
    .filter((node) => node.type === 'link')
    .map((node) => [plain(node), (node.fields as { url?: string } | undefined)?.url ?? ''])

/** Turns the given words of a one-piece paragraph into links. False if already done. */
const addLinks = (paragraph: Node | undefined, expected: string, links: Link[], where: string): boolean => {
  if (!paragraph || plain(paragraph) !== expected) return stop(`The wording in ${where} is not as expected.`)
  if (isDeepStrictEqual(linksIn(paragraph), links.map((link) => [link.words, link.url]))) return false
  const whole = paragraph.children?.length === 1 ? paragraph.children[0] : undefined
  if (whole?.type !== 'text') return stop(`${where} already has other formatting or links.`)

  const children: Node[] = []
  let rest = expected
  for (const link of links) {
    const at = rest.indexOf(link.words)
    if (at < 1) return stop(`"${link.words}" was not found in ${where}.`)
    children.push(
      { ...whole, text: rest.slice(0, at) },
      {
        id: link.id,
        type: 'link',
        fields: { url: link.url, newTab: false, linkType: 'custom' },
        format: '',
        indent: 0,
        version: 3,
        children: [{ ...whole, text: link.words }],
        direction: 'ltr',
      },
    )
    rest = rest.slice(at + link.words.length)
  }
  paragraph.children = [...children, { ...whole, text: rest }]
  return true
}

/** The layout with the client's links in it, and a line for each change. */
const withContent = (current: Block[]): { layout: Block[]; changes: string[] } => {
  const layout = structuredClone(current)
  const changes: string[] = []
  const note = (links: Link[]) => changes.push(...links.map((link) => `link "${link.words}" -> ${link.url}`))

  const about = layout[only(layout, 'mediaText', ABOUT_HEADING)] as Block
  if (addLinks(about.content?.root.children?.[1], ABOUT_TEXT, ABOUT_LINKS, `"${ABOUT_HEADING}"`)) note(ABOUT_LINKS)

  const faqs = layout[only(layout, 'accordion', FAQ_HEADING)] as Block
  const item = faqs.items?.find((entry) => entry.question?.trim() === FAQ_QUESTION)
  if (addLinks(item?.answer?.root.children?.[0], FAQ_TEXT, FAQ_LINKS, `"${FAQ_QUESTION}"`)) note(FAQ_LINKS)

  return { layout, changes }
}

const main = async () => {
  const payload = await getPayload({ config })

  const readPage = async (): Promise<PageDoc> => {
    const { docs } = await payload.find({
      collection: 'pages',
      where: { and: [{ slug: { equals: 'home' } }, { unit: { exists: false } }] },
      limit: 2,
      depth: 0,
      overrideAccess: true,
    })
    if (docs.length !== 1) stop(`Expected one main home page and found ${docs.length}.`)
    return docs[0] as unknown as PageDoc
  }

  const page = await readPage()
  console.log(`  ${page.title} (page ${page.id})`)
  if (page._status !== 'published') stop('The page is not published.')

  const { docs: versions } = await payload.findVersions({
    collection: 'pages',
    where: { parent: { equals: page.id } },
    sort: '-updatedAt',
    limit: 1,
    depth: 0,
    overrideAccess: true,
  })
  const latest = versions[0] as unknown as { version: { _status?: string } } | undefined
  if (latest?.version._status === 'draft') stop('The page has unpublished edits waiting. Publish or discard them first.')

  const before = page.layout ?? []
  const { layout, changes } = withContent(before)

  if (changes.length === 0) {
    console.log('  Everything is already in place.')
    process.exit(0)
  }
  for (const change of changes) console.log(`    ${APPLY ? 'adding' : 'would add'} ${change}`)

  if (!APPLY) {
    console.log('\n  Nothing was written. Re-run with --apply to do it.')
    process.exit(0)
  }

  await payload.update({
    collection: 'pages',
    id: page.id,
    data: { layout, _status: 'published' } as never,
    depth: 0,
    overrideAccess: true,
  })

  // Read it back: the links must be in place and everything else untouched.
  const after = (await readPage()).layout ?? []
  const intact = isDeepStrictEqual(after, layout)
  if (withContent(after).changes.length > 0 || !intact) {
    console.error('!! Saved, but the page does not read back as expected. Restore it from its Versions tab.')
    process.exit(1)
  }
  console.log('  Written, and everything else on the page is unchanged.')
  process.exit(0)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? `!! ${error.message}` : error)
  process.exit(1)
})
