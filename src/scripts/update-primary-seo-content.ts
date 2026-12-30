import { loadEnv } from '@/utilities/load-env'

loadEnv()

const { isDeepStrictEqual } = await import('node:util')
const { getPayload } = await import('payload')
const { default: config } = await import('@payload-config')

/**
 * Adds the client's SEO content to the Primary School home page ("SIWS Primary
 * School SEO Content", December 2026):
 *
 *   - new phrases in the two paragraphs of "A caring, inclusive and
 *     stimulating school" and of "Safe, Secure & Disciplined Campus"
 *   - an "FAQs" section of eight questions, above "Come and see the school for
 *     yourself"
 *
 * The wording is the client's, except "follows it,." which is a slip for
 * "follows it." The FAQPage structured data is built from the FAQs section by
 * `faqSchema`, so none is added here.
 *
 * For the LIVE site, where staff edit this page: every other section is left
 * as it is, and the script stops without writing if a section is not what it
 * expects or if unpublished edits are waiting.
 *
 * Usage:  npx tsx src/scripts/update-primary-seo-content.ts [--apply]
 * Without --apply it prints what it would do and writes nothing.
 *
 * SAFE TO RUN TWICE: anything already in place is skipped.
 */

const APPLY = process.argv.includes('--apply')
const SECTION = 'primary-school'

const FAQ_HEADING = 'FAQs'
const NEXT_HEADING = 'Come and see the school for yourself'

/** Each paragraph as it stands on the page, and as the client wants it. */
const EDITS: { heading: string; paragraph: number; from: string; to: string }[] = [
  {
    heading: 'A caring, inclusive and stimulating school',
    paragraph: 0,
    from: 'At SIWS Primary School, we are committed to nurturing every child in a caring, inclusive and stimulating environment. Our focus extends beyond academic excellence to developing confident, responsible and compassionate individuals.',
    to: 'At SIWS Primary School, one of the established Maharashtra State Board schools in Mumbai, we are committed to nurturing every child in a caring, inclusive and stimulating environment. Our focus extends beyond academic excellence to developing confident, responsible and compassionate individuals.',
  },
  {
    heading: 'A caring, inclusive and stimulating school',
    paragraph: 1,
    from: 'At SIWS Primary School, we don’t just educate children — we inspire lifelong learners, responsible citizens and future leaders.',
    to: 'At SIWS Primary School, we don’t just educate children — we inspire lifelong learners, responsible citizens and future leaders, preparing them for the higher classes at SIWS, among the trusted SSC schools in Mumbai.',
  },
  {
    heading: 'Safe, Secure & Disciplined Campus',
    paragraph: 0,
    from: 'The safety and well-being of every child is our highest priority. The entire school campus — including classrooms, corridors, entrances and common areas — is monitored through a comprehensive CCTV surveillance system to ensure a secure learning environment.',
    to: 'The safety and well-being of every child is our highest priority. The entire school campus — including classrooms, corridors, entrances and common areas — is monitored through a comprehensive CCTV surveillance system to ensure a secure learning environment, a standard parents expect from Maharashtra State Board schools in Mumbai.',
  },
  {
    heading: 'Safe, Secure & Disciplined Campus',
    paragraph: 1,
    from: 'Well-defined safety protocols, disciplined practices and vigilant supervision provide parents with confidence that their children are learning in a safe, caring and protected atmosphere.',
    to: 'Well-defined safety protocols, disciplined practices and vigilant supervision provide parents comparing SSC schools in Mumbai with confidence that their children are learning in a safe, caring and protected atmosphere.',
  },
]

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

const answer = (value: string): RichText => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    children: [
      {
        type: 'paragraph',
        format: '',
        indent: 0,
        version: 1,
        children: [{ mode: 'normal', text: value, type: 'text', style: '', detail: 0, format: 0, version: 1 }],
        direction: 'ltr',
        textFormat: 0,
      },
    ],
    direction: 'ltr',
  },
})

const FAQS: { question: string; answer: RichText }[] = [
  {
    question: 'Is SIWS an SSC school?',
    answer: answer(
      'Yes. SIWS follows the Maharashtra State Board, so it is counted among the SSC schools in Mumbai. Children move from SIWS Primary into SIWS Secondary School (Std. V to X), where they appear for the SSC examination in Std. X.',
    ),
  },
  {
    question: 'Which grades does SIWS Primary School cover?',
    answer: answer(
      'Grades 1 to 4. SIWS Kindergarten (Jr. KG and Sr. KG) comes before it and SIWS Secondary School follows it. A child continues into the higher classes without changing school.',
    ),
  },
  {
    question: 'Where is SIWS Primary School located?',
    answer: answer(
      'On Sion–Wadala Estate Road, Wadala, Mumbai 400031.',
    ),
  },
  {
    question: 'How experienced are the teachers at SIWS Primary School?',
    answer: answer(
      'Teachers have an average of 20+ years of teaching experience and use child-centred, activity-based methods, so lessons are understood rather than memorised.',
    ),
  },
  {
    question: 'Is the SIWS campus safe for young children?',
    answer: answer(
      'Yes. Classrooms, corridors, entrances and common areas are monitored through CCTV surveillance, supported by defined safety protocols and vigilant supervision.',
    ),
  },
  {
    question: 'Does SIWS Primary School have classrooms?',
    answer: answer(
      'Yes. Classrooms have interactive panels, with multimedia lessons and digital resources.',
    ),
  },
  {
    question: 'What does SIWS Primary offer beyond academics?',
    answer: answer(
      'Sports, art, music, dance, competitions and leadership activities, alongside value education and life skills.',
    ),
  },
  {
    question: 'Does SIWS give attention to each child?',
    answer: answer(
      'Yes. Teachers give attention and remedial support wherever a learner needs it, with continuous assessment through the year.',
    ),
  },
]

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

/** The layout with the client's content in it, and a line for each change. */
const withContent = (current: Block[]): { layout: Block[]; changes: string[] } => {
  const layout = structuredClone(current)
  const changes: string[] = []

  for (const edit of EDITS) {
    const paragraphs = (layout[only(layout, 'richText', edit.heading)] as Block).content?.root.children ?? []
    const words = paragraphs[edit.paragraph]?.children ?? []
    const now = words.map(plain).join('').trim()
    if (now === edit.to) continue
    const word = words.length === 1 ? words[0] : undefined
    if (paragraphs.length !== 2 || now !== edit.from || typeof word?.text !== 'string') {
      return stop(`Paragraph ${edit.paragraph + 1} of "${edit.heading}" is not as expected.`)
    }
    word.text = edit.to
    changes.push(`new wording for paragraph ${edit.paragraph + 1} of "${edit.heading}": ${edit.to}`)
  }

  const next = only(layout, 'callToAction', NEXT_HEADING)
  const lists = layout.filter((block) => block.blockType === 'accordion')
  if (lists.length === 0) {
    layout.splice(next, 0, {
      blockType: 'accordion',
      heading: FAQ_HEADING,
      headingLevel: 'h2',
      background: 'tint',
      allowMultipleOpen: true,
      items: structuredClone(FAQS),
    })
    changes.push(`"${FAQ_HEADING}" section above "${NEXT_HEADING}":`, ...FAQS.map((faq) => `    ${faq.question}`))
  } else {
    const same =
      lists.length === 1 &&
      isDeepStrictEqual(
        (lists[0]?.items ?? []).map((item) => [item.question?.trim(), plain(item.answer).trim()]),
        FAQS.map((faq) => [faq.question, plain(faq.answer)]),
      )
    if (!same) stop('The page already has a different question-and-answer section.')
  }

  return { layout, changes }
}

const main = async () => {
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

  // Read it back: the content must be in place and every other section untouched.
  const after = (await readPage()).layout ?? []
  const edited = (block: Block) =>
    block.blockType === 'accordion' || EDITS.some((edit) => edit.heading === block.heading)
  const intact = isDeepStrictEqual(
    after.filter((block) => !edited(block)),
    before.filter((block) => !edited(block)),
  )
  if (withContent(after).changes.length > 0 || !intact) {
    console.error('!! Saved, but the page does not read back as expected. Restore it from its Versions tab.')
    process.exit(1)
  }
  console.log('  Written, and every other section is unchanged.')
  process.exit(0)
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? `!! ${error.message}` : error)
  process.exit(1)
})
