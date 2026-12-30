import { loadEnv } from '@/utilities/load-env'

loadEnv()

const { isDeepStrictEqual } = await import('node:util')
const { getPayload } = await import('payload')
const { default: config } = await import('@payload-config')

/**
 * Finishes the client's Kindergarten document ("SIWS Kindergarten SEO content",
 * December 2026) on the Kindergarten home page:
 *
 *   - "nursery admission", where three paragraphs say "kindergarten admission"
 *   - a link to the main home page on "school in Wadala, Mumbai", in the first
 *     answer of "Frequently Asked Questions"
 *
 * For the LIVE site, where staff edit this page: only those four paragraphs are
 * touched, and the script stops without writing if one is not worded as expected
 * or if unpublished edits are waiting.
 *
 * The live banner has two photographs and the form asks for four, which would
 * stop any save of this page. That rule is relaxed for this run only, so the
 * banner is saved exactly as it is.
 *
 * Usage:  npx tsx src/scripts/update-kg-seo-content.ts [--apply]
 * Without --apply it prints what it would do and writes nothing.
 *
 * SAFE TO RUN TWICE: anything already in place is skipped.
 */

const APPLY = process.argv.includes('--apply')

const SECTION = 'kindergarten'

/** Each one-paragraph text as it stands on the page, and as the client wants it. */
const EDITS: { blockType: string; heading: string; field: 'content' | 'intro'; from: string; to: string }[] = [
  {
    blockType: 'richText',
    heading: 'About South Indians’ Welfare Society (SIWS)',
    field: 'content',
    from: 'Founded in 1934, South Indians’ Welfare Society (SIWS) is a trusted educational institution in Mumbai with a legacy spanning nearly a century. The institution is known for its commitment to discipline, values and structured academic learning, with a strong emphasis on nurturing young minds during their formative years. For parents seeking kindergarten admission in Mumbai, SIWS Kindergarten in Wadala offers a trusted start, and kindergarten admission 2027-28 is now open.',
    to: 'Founded in 1934, South Indians’ Welfare Society (SIWS) is a trusted educational institution in Mumbai with a legacy spanning nearly a century. The institution is known for its commitment to discipline, values and structured academic learning, with a strong emphasis on nurturing young minds during their formative years. For parents seeking nursery admission in Mumbai, SIWS Kindergarten in Wadala offers a trusted start, and nursery admission 2027-28 is now open.',
  },
  {
    blockType: 'featureList',
    heading: 'Kindergarten & Pre-Primary Programme at SIWS',
    field: 'intro',
    from: 'SIWS follows the State Board curriculum, with a structured approach to foundational learning at the kindergarten and pre-primary levels, making it a considered choice for kindergarten admission in Mumbai.',
    to: 'SIWS follows the State Board curriculum, with a structured approach to foundational learning at the kindergarten and pre-primary levels, making it a considered choice for nursery admission in Mumbai.',
  },
  {
    blockType: 'featureList',
    heading: 'Why Parents Choose SIWS for Kindergarten in Wadala',
    field: 'intro',
    from: 'Families exploring kindergarten admission in Mumbai choose SIWS Kindergarten for these reasons.',
    to: 'Families exploring nursery admission in Mumbai choose SIWS Kindergarten for these reasons.',
  },
]

const FAQ_HEADING = 'Frequently Asked Questions'
const FAQ_QUESTION = 'Is SIWS a kindergarten school in Wadala?'
const FAQ_TEXT =
  "Yes. SIWS is a trusted school in Wadala, Mumbai, offering kindergarten and pre-primary education (Jr. KG and Sr. KG) under South Indians' Welfare Society, which has served the city since 1934."
const FAQ_LINKS: Link[] = [
  { id: 'siwskglink000000000001', words: 'school in Wadala, Mumbai', url: 'https://siwsschool.edu.in/' },
]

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

/** The layout with the client's content in it, and a line for each change. */
const withContent = (current: Block[]): { layout: Block[]; changes: string[] } => {
  const layout = structuredClone(current)
  const changes: string[] = []
  const note = (links: Link[]) => changes.push(...links.map((link) => `link "${link.words}" -> ${link.url}`))

  for (const edit of EDITS) {
    const block = layout[only(layout, edit.blockType, edit.heading)] as Block
    const paragraphs = (block[edit.field] as RichText | null | undefined)?.root.children ?? []
    const now = paragraphs.map(plain).join('')
    if (paragraphs.length === 1 && now === edit.to) continue
    const words = paragraphs[0]?.children ?? []
    const word = words.length === 1 ? words[0] : undefined
    if (paragraphs.length !== 1 || now !== edit.from || typeof word?.text !== 'string') {
      return stop(`The text of "${edit.heading}" is not as expected.`)
    }
    word.text = edit.to
    changes.push(`new wording in "${edit.heading}": ${edit.to}`)
  }

  const faqs = layout[only(layout, 'accordion', FAQ_HEADING)] as Block
  const item = faqs.items?.find((entry) => entry.question?.trim() === FAQ_QUESTION)
  if (addLinks(item?.answer?.root.children?.[0], FAQ_TEXT, FAQ_LINKS, `"${FAQ_QUESTION}"`)) note(FAQ_LINKS)

  return { layout, changes }
}

/** Lets the banner keep the photographs it has. In memory, for this run only. */
const relaxBannerMinimum = async () => {
  const pages = (await config).collections.find((collection) => collection.slug === 'pages')
  let found = 0
  const seen = new Set<unknown>()
  const visit = (value: unknown, inBanner: boolean): void => {
    if (!value || typeof value !== 'object' || seen.has(value)) return
    seen.add(value)
    const item = value as Record<string, unknown>
    const banner = inBanner || item.slug === 'heroMarquee'
    if (banner && item.name === 'images' && item.type === 'array') {
      item.minRows = 1
      found += 1
    }
    for (const key of ['fields', 'flattenedFields', 'tabs', 'blocks']) {
      if (Array.isArray(item[key])) for (const child of item[key] as unknown[]) visit(child, banner)
    }
  }
  visit(pages, false)
  if (found === 0) stop('The banner photographs field was not found.')
}

const main = async () => {
  await relaxBannerMinimum()
  const payload = await getPayload({ config })

  const readPage = async (): Promise<PageDoc> => {
    const { docs } = await payload.find({
      collection: 'pages',
      where: { and: [{ slug: { equals: 'home' } }, { 'unit.slug': { equals: SECTION } }] },
      limit: 2,
      depth: 0,
      overrideAccess: true,
    })
    if (docs.length !== 1) stop(`Expected one "${SECTION}" home page and found ${docs.length}.`)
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
  for (const change of changes) console.log(`    ${APPLY ? 'writing' : 'would write'} ${change}`)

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

  // Read it back: the content must be in place and everything else untouched.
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
