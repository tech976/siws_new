import { loadEnv } from '@/utilities/load-env'

loadEnv()

const { isDeepStrictEqual } = await import('node:util')
const { getPayload } = await import('payload')
const { default: config } = await import('@payload-config')

/**
 * Adds the client's SEO content to the Junior College home page ("SIWS Junior
 * College SEO Content", December 2026):
 *
 *   - the closing line under "Two streams, Standards XI and XII"
 *   - one sentence at the end of "About South Indians' Welfare Society (SIWS)"
 *   - an "FAQs" section of six questions, above "Questions about admission?"
 *
 * The line introducing the two streams was added by hand in the admin. This
 * checks that it is there and leaves it alone.
 *
 * The wording is the client's, exactly as sent. The FAQPage structured data is
 * built from the FAQs section by `faqSchema`, so none is added here.
 *
 * For the LIVE site, where staff edit this page: every other section is left
 * as it is, and the script stops without writing if a section is not what it
 * expects or if unpublished edits are waiting.
 *
 * Usage:  npx tsx src/scripts/update-jc-seo-content.ts [--apply]
 * Without --apply it prints what it would do and writes nothing.
 *
 * SAFE TO RUN TWICE: anything already in place is skipped.
 */

const APPLY = process.argv.includes('--apply')
const SECTION = 'junior-college'

const STREAMS_HEADING = 'Two streams, Standards XI and XII'
const STREAMS_INTRO =
  'Students seeking 11th admission in Mumbai can choose between two streams at SIWS Junior College, Wadala.'
const CLOSING_LINE = 'Enquiries for 11th admission 2027 are open for both streams.'

const ABOUT_HEADING = 'About South Indians’ Welfare Society (SIWS)'
const ABOUT_EXISTING =
  'Founded in 1934, South Indians’ Welfare Society (SIWS) is a trusted educational institution in Mumbai with a legacy spanning nearly a century. The institution is known for its commitment to discipline, values and structured academic learning.'
const ABOUT_ADDED =
  'For students and parents planning 11th admission in Mumbai, SIWS Junior College in Wadala offers Science and Commerce under the Maharashtra State Board, and enquiries for 11th admission 2027 are open.'

const FAQ_HEADING = 'FAQs'
const NEXT_HEADING = 'Questions about admission?'

type Node = { type?: string; text?: string; children?: Node[]; [key: string]: unknown }
type RichText = { root: Node }
type Block = {
  blockType: string
  heading?: string | null
  footnote?: string | null
  intro?: RichText | null
  content?: RichText | null
  items?: { question?: string; answer?: RichText }[]
  [key: string]: unknown
}
type PageDoc = { id: number; title: string; updatedAt: string; _status?: string; layout?: Block[] }

const text = (value: string): Node => ({
  mode: 'normal',
  text: value,
  type: 'text',
  style: '',
  detail: 0,
  format: 0,
  version: 1,
})

const link = (id: string, value: string, url: string): Node => ({
  id,
  type: 'link',
  fields: { url, newTab: false, linkType: 'custom' },
  format: '',
  indent: 0,
  version: 3,
  children: [text(value)],
  direction: 'ltr',
})

const answer = (...children: Node[]): RichText => ({
  root: {
    type: 'root',
    format: '',
    indent: 0,
    version: 1,
    children: [
      { type: 'paragraph', format: '', indent: 0, version: 1, children, direction: 'ltr', textFormat: 0 },
    ],
    direction: 'ltr',
  },
})

const FAQS: { question: string; answer: RichText }[] = [
  {
    question: 'How do I get into standard at SIWS Junior College for 2027?',
    answer: answer(
      text(
        'Just fill out the enquiry form on their website. Someone from the admissions team will ring you up to talk things through and check if you qualify. Then you go see the campus for yourself. They walk you through the paperwork and the documents you need.',
      ),
    ),
  },
  {
    question: 'What streams can you pick at SIWS Junior College?',
    answer: answer(text('There are two: Science and Commerce.')),
  },
  {
    question: 'Which board is SIWS Junior College under?',
    answer: answer(text('It comes under the Maharashtra State Board. Pupils sit the HSC exam in Std. XII.')),
  },
  {
    question: 'Where is SIWS Junior College. How do I reach them?',
    answer: answer(
      text('The address is Sion–Wadala Estate Road, Wadala, Mumbai 400031. You can ring '),
      link('siwsjclink00000000000001', '+91 22 24180390', 'tel:+912224180390'),
      text('. Drop a mail to '),
      link('siwsjclink00000000000002', 'admissions@siwsschool.edu.in', 'mailto:admissions@siwsschool.edu.in'),
      text('.'),
    ),
  },
  {
    question: 'What does SIWS Junior College have on campus?',
    answer: answer(
      text(
        'Classrooms for lectures, a Physics lab, a library with computers and a ground where students play sports and do yoga and meditation.',
      ),
    ),
  },
  {
    question: 'What can someone study at SIWS after Std. XII?',
    answer: answer(
      text(
        'SIWS Degree College runs both postgraduate courses. So you can stay on within the SIWS family if you want to.',
      ),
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

  const streams = layout[only(layout, 'featureList', STREAMS_HEADING)] as Block
  if (plain(streams.intro).trim() !== STREAMS_INTRO) stop('The line introducing the two streams is not as expected.')
  const closing = streams.footnote?.trim() ?? ''
  if (closing === '') {
    streams.footnote = CLOSING_LINE
    changes.push(`Closing line under "${STREAMS_HEADING}": ${CLOSING_LINE}`)
  } else if (closing !== CLOSING_LINE) stop(`The two streams section already has another closing line: "${closing}".`)

  const about = layout[only(layout, 'richText', ABOUT_HEADING)] as Block
  const aboutText = plain(about.content).trim()
  if (aboutText === ABOUT_EXISTING) {
    const paragraphs = about.content?.root.children ?? []
    const words = paragraphs[0]?.children ?? []
    const last = words[words.length - 1]
    if (paragraphs.length !== 1 || typeof last?.text !== 'string') return stop('The About section is laid out differently.')
    last.text = `${last.text.trimEnd()} ${ABOUT_ADDED}`
    changes.push(`Sentence at the end of "${ABOUT_HEADING}": ${ABOUT_ADDED}`)
  } else if (aboutText !== `${ABOUT_EXISTING} ${ABOUT_ADDED}`) stop('The About section text is not as expected.')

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
    block.blockType === 'accordion' || block.heading === STREAMS_HEADING || block.heading === ABOUT_HEADING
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
