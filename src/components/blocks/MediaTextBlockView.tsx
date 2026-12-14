import { CMSLink } from '@/components/CMSLink'
import { Media } from '@/components/Media'
import { RichText } from '@/components/RichText'
import type { MediaTextBlock } from '@/payload-types'

import { Section, SectionHeading, type BlockBackground } from './Section'

/**
 * The ratio is held by the wrapper, with the photograph filling it.
 *
 * Putting an `aspect-*` class on the image itself does nothing: `next/image`
 * writes real width and height attributes from the upload, and the base
 * `img { height: auto }` rule then wins over the ratio — so a portrait
 * snapshot rendered a metre tall beside three lines of text, and the two
 * columns no longer balanced.
 *
 * `4/5` rather than a square or a letterbox: a portrait-ish frame sits level
 * with a column of prose without either side leaving a gap.
 */
/**
 * The frame keeps a fixed ratio while stacked, and matches the text column's
 * height once the two sit side by side.
 *
 * A fixed ratio at every width cannot work here: it ties the picture's height
 * to the column's WIDTH, while the text's height comes from how much of it
 * there is. So the two columns only agreed when a section's prose happened to
 * run to the right length — About SIWS, at four paragraphs, left a 213px step
 * beside its photograph while Our History, at three, looked fine.
 *
 * From `lg` the frame stretches to the row instead, so the columns are level
 * whatever an editor writes. Below `lg` the columns are stacked and there is
 * no row to match, so the ratio is what stops a portrait upload running off
 * the screen.
 *
 * The circle is exempt: a circle stretched to a text column is an ellipse.
 */
const SHAPE_CLASS: Record<string, string> = {
  /*
   * THE FRAME STRETCHES TO THE ROW ON DESKTOP.
   *
   * A fixed ratio was tried here to stop a photograph being cropped, and it
   * cost too much: on the portal, where these sections carry several
   * paragraphs, the picture no longer grew with the text and the History and
   * About bands visibly shrank. The stretch is what makes the image read as
   * the subject of the band rather than as an illustration beside it.
   *
   * The cropping it can cause is fixed at the source instead — by uploading a
   * LANDSCAPE photograph. A portrait upload stretched into a wide frame loses
   * its top and bottom, which is where faces are; that is what went wrong on
   * Primary, and the answer was a better photograph, not a smaller frame.
   */
  rounded: 'rounded-2xl aspect-[5/4] lg:aspect-auto lg:h-full',
  square: 'rounded-none aspect-[5/4] lg:aspect-auto lg:h-full',
  circle: 'rounded-full aspect-square',
  /*
   * The one shape that does NOT stretch to the row.
   *
   * For an upright photograph. The rule above — upload landscape — holds
   * wherever there is a choice, but some pictures only exist upright: three
   * students standing together is one, and stretching 1200x1600 into a frame
   * twice as wide as it is tall keeps the middle 43% and cuts the heads off.
   *
   * So this frame keeps its own height instead of stretching to the row,
   * and the text column centres against it.
   *
   * Square rather than the full 3:4, which is a crop of the CEILING. At 3:4
   * an upright photograph beside two paragraphs left the words floating in
   * the middle of a 900px band with 300px of empty tint above and below
   * them. A square takes a quarter off the height, and the focal point saved
   * with the picture decides which quarter — set it low and the ceiling goes
   * while the faces stay whole. That is the trade the wide frame could not
   * make: it needed to lose HALF the height, which is faces.
   */
  portrait: 'rounded-2xl aspect-square',
  /*
   * For a DOCUMENT — a certificate, an award, anything whose content is the
   * words printed on it.
   *
   * It keeps the ratio the paper was photographed at instead of stretching to
   * the row, because a document cropped at the edges has lost part of itself:
   * the wide frame took the signatures off the foot of this certificate and
   * clipped its border. 3:2 is within about two per cent of the photograph's
   * own shape, so what goes is a sliver of margin.
   */
  document: 'rounded-2xl aspect-[3/2]',
}

/**
 * The length of a block's prose in characters, ignoring the editor's markup.
 *
 * Used for one decision only — whether the words have enough substance to hold
 * a column beside a photograph. See `SHORT_MEASURE` below.
 */
const plainLength = (node: unknown): number => {
  if (!node || typeof node !== 'object') return 0
  const n = node as { text?: unknown; children?: unknown; root?: unknown }
  if (typeof n.text === 'string') return n.text.length
  const children = (n.children ?? (n.root as { children?: unknown } | undefined)?.children) as
    | unknown[]
    | undefined
  if (!Array.isArray(children)) return 0
  return children.reduce<number>((total, child) => total + plainLength(child), 0)
}

/**
 * Below this many characters the side-by-side split stops working.
 *
 * The seven-column photograph takes its height from the row, and the row has a
 * floor under it so a picture is never reduced to a letterbox strip. Three
 * lines of text beside that floor is 85px of words centred in 384px of band —
 * an empty pane of white down one side of the section, whichever side the
 * photograph was put on. It is what "the alignment is not correct" has meant
 * every time it has been raised, on four different pages.
 *
 * Three hundred characters is a short paragraph. Measured against the
 * twenty-one of these bands on the four sites it falls between "Recognised by
 * the State" at 189, which stranded, and "Beyond the classroom" at 336, which
 * fills its column. It is a floor, not a preference: an editor who wants the
 * stacked treatment for LONGER text still chooses `imagePosition: 'above'`
 * from the menu.
 */
const SHORT_MEASURE = 300

export const MediaTextBlockView = ({ block }: { block: MediaTextBlock }) => {
  const imageFirst = block.imagePosition !== 'right'
  const cta = block.cta?.[0]?.link
  /*
   * An upright frame keeps its own height instead of stretching to the row,
   * which changes how the row is put together: the words centre against the
   * picture rather than filling beside it, and they sit CLOSE to it. The wide
   * gutter is there to separate a photograph from a column of prose of the
   * same height; against a tall frame it just reads as a hole between them.
   */
  const upright = block.imageShape === 'portrait'
  /*
   * A document is framed at ITS OWN shape, read from the upload, so nothing
   * printed on it is ever cut: a square poster gets a square frame, a
   * landscape certificate a landscape one. `3/2` stays as the fallback for an
   * upload with no recorded size.
   */
  const docImage = typeof block.image === 'object' && block.image ? block.image : null
  const documentRatio =
    block.imageShape === 'document' && docImage?.width && docImage?.height
      ? `${docImage.width} / ${docImage.height}`
      : undefined
  /*
   * This section IS the top of the page — the route hands its header over to
   * any first block whose heading is the page title. So the words beside the
   * picture are the page's lead paragraph, and they take the lead size the
   * route's own header used to give them, not body size.
   */
  const isPageLead = block.headingLevel === 'h1'

  /*
   * TOO LITTLE TEXT FOR A COLUMN OF ITS OWN — so the band stacks and centres
   * instead of splitting.
   *
   * The upright frame is exempt: it already solves this the other way round,
   * by taking its height FROM the words rather than from a floor, so a short
   * paragraph beside it produces a smaller photograph and no void. Nothing on
   * the four sites uses `portrait` with text this short in any case.
   */
  const stacked = !upright && plainLength(block.content) < SHORT_MEASURE

  /* ------------------------------------------------------------- image above
   *
   * A stacked band: heading, then the photograph across the full measure, then
   * the words beneath it.
   *
   * The side-by-side split is right when the text has enough substance to hold
   * its own column. When it is two or three lines it does not — the column runs
   * out halfway down and leaves a pane of empty white beside a tall picture,
   * which is what "the alignment is not correct" meant. Stacking gives the
   * photograph the whole width, which is the point of choosing this option, and
   * the short text sits under it as a caption would.
   *
   * The frame keeps a wide ratio rather than stretching: there is no text
   * column beside it to match a height to.
   */
  /* ------------------------------------------------------------- figure
   *
   * A single photograph, centred, with its caption underneath — what a print
   * figure does.
   *
   * The `above` band would not serve this: it stretches the picture to the
   * full measure at 21:9, which is right for a wide campus shot and wrong for
   * a portrait group photograph, where it would crop three people down to a
   * strip of their shoulders. Here the frame follows the picture instead —
   * capped in width and left to take its own height.
   *
   * The caption is centred and set in brand weight, so it reads as a label
   * belonging to the image rather than as the first line of the next section.
   */
  if (block.imagePosition === 'figure') {
    return (
      <Section background={block.background as BlockBackground}>
        {block.heading ? (
          <div className="mb-10">
            <span
              aria-hidden="true"
              className="mx-auto mb-5 block h-1 w-12 rounded-full bg-accent"
            />
            <SectionHeading
              heading={block.heading}
              accentWord={block.accentWord}
              level={block.headingLevel}
            />
          </div>
        ) : null}

        <figure className="mx-auto w-full max-w-lg">
          {/*
            `w-full h-auto` with real intrinsic dimensions rather than a fixed
            ratio: the picture keeps its own shape, so nothing is cropped and a
            portrait and a landscape both sit correctly in the same block.
          */}
          <div className="overflow-hidden rounded-3xl bg-brand-tint ring-1 ring-line/70 shadow-[0_2px_6px_rgba(36,39,111,0.06),0_18px_44px_-18px_rgba(36,39,111,0.30)]">
            <Media
              resource={block.image}
              sizes="(min-width: 768px) 32rem, 100vw"
              className="h-auto w-full object-cover"
            />
          </div>

          <figcaption className="mt-6 text-center text-xl font-bold text-balance text-brand">
            <RichText data={block.content} className="siws-centre" />
          </figcaption>
        </figure>
      </Section>
    )
  }

  if (block.imagePosition === 'above') {
    return (
      <Section background={block.background as BlockBackground}>
        <div className="mb-10">
          <span aria-hidden="true" className="mx-auto mb-5 block h-1 w-12 rounded-full bg-accent" />
          <SectionHeading
            heading={block.heading}
            accentWord={block.accentWord}
            level={block.headingLevel}
          />
        </div>

        <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl shadow-card sm:aspect-[21/9]">
          <Media resource={block.image} sizes="100vw" fill className="object-cover" />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-t from-brand/45 via-brand/5 to-transparent"
          />
        </div>

        {/*
          A measured column under a full-width picture. Left to the container
          the line would run the whole 1200px and be unreadable; centred, it
          sits on the same axis as the heading above it.
        */}
        <div className="siws-centre mx-auto mt-10 max-w-3xl">
          <RichText data={block.content} />

          {cta ? (
            <div className="mt-7">
              <CMSLink link={cta} />
            </div>
          ) : null}
        </div>
      </Section>
    )
  }

  /* ------------------------------------------------------- stacked & centred
   *
   * The band a short paragraph gets: heading, photograph, words — all on one
   * centred axis, all on the same measure.
   *
   * WHY NOT THE SPLIT. See `SHORT_MEASURE`. A hundred and sixty characters
   * cannot hold a column against a photograph, and the band renders as a pane
   * of empty white with three lines floating in the middle of it.
   *
   * WHY NOT `imagePosition: 'above'`. That option exists and is the editor's
   * to choose, but it stretches the picture across the full 1200 at 21:9 —
   * right for a wide campus shot, and it would crop a group of students down
   * to a strip of their shoulders. This is narrower and keeps the picture's
   * own shape.
   *
   * NO RATIO ON THE FRAME, so nothing is cropped. The reason the side-by-side
   * frames carry one is that they have a text column to end level with; there
   * is no such column here, so the photograph is free to be whatever shape it
   * was taken at.
   *
   * ONE MEASURE FOR BOTH. The picture and the paragraph are capped at the same
   * 42rem — about 68 characters, the measure `docs/MASTER-LAYOUT.md` sets for
   * body copy. Sharing it is what makes the three elements read as one column
   * rather than as a picture with a caption of a different width under it.
   */
  if (stacked) {
    return (
      <Section background={block.background as BlockBackground}>
        <div className="mb-10">
          <span
            aria-hidden="true"
            className="mx-auto mb-5 block h-1 w-12 rounded-full bg-accent"
          />
          <SectionHeading
            heading={block.heading}
            accentWord={block.accentWord}
            level={block.headingLevel}
          />
        </div>

        <div className="mx-auto w-full max-w-2xl">
          <div
            className={`relative overflow-hidden shadow-card ${
              block.imageShape === 'circle'
                ? 'mx-auto aspect-square w-full max-w-sm rounded-full'
                : block.imageShape === 'square'
                  ? 'rounded-none'
                  : 'rounded-2xl'
            }`}
          >
            <Media
              resource={block.image}
              sizes="(min-width: 768px) 42rem, 100vw"
              className={
                block.imageShape === 'circle'
                  ? 'absolute inset-0 h-full w-full object-cover'
                  : 'h-auto w-full object-cover'
              }
              fill={block.imageShape === 'circle'}
            />
            {/*
              NO BLUE WASH, unlike the split band.

              The wash earns its place there by weighting the foot of a frame
              that stands beside a column of prose, so the two read as one row
              rather than as a picture next to some words. Stacked, there is no
              column beside it — the photograph sits on the section's own
              ground with the text under it, and the tie to the palette is
              already made by the ground itself.

              It also cannot be applied safely here. This frame is the one an
              award or a certificate lands in, and a wash over a certificate
              stops it looking like a certificate and starts it looking like a
              photocopy with something spilled on it. The `figure` band above
              carries none for the same reason.
            */}
          </div>

          {/*
            Justified, which is the house rule for body copy and works here
            because the measure is wide enough for it to — unlike the five
            columns the split band gives the same paragraph, where it is set
            ranged left instead. `.siws-prose` justifies by default, so this
            column asks for nothing.
          */}
          <div className="mt-8">
            <RichText data={block.content} />

            {cta ? (
              <div className="mt-7 flex justify-center">
                <CMSLink link={cta} />
              </div>
            ) : null}
          </div>
        </div>
      </Section>
    )
  }

  return (
    <Section background={block.background as BlockBackground}>
      {/*
        The heading sits above the split, not inside the text column.
        Alternating the photograph left and right is what gives a run of these
        sections any rhythm — but with the heading inside the text column, a
        right-hand photograph pushed the heading to the middle of the page
        while every other section on the site started at the left margin. One
        heading 600px out of line breaks the spine the whole page is read
        against. Lifting it out keeps the alternation and the alignment.
      */}
      <div className="mb-10">
        <span aria-hidden="true" className="mx-auto mb-5 block h-1 w-12 rounded-full bg-accent" />
        <SectionHeading
          heading={block.heading}
          accentWord={block.accentWord}
          level={block.headingLevel}
        />
      </div>

      {/*
        The photograph gets the larger share, 7 columns to the text's 5.
        At an even split the picture was the same width as a column of prose
        and read as an illustration beside the text rather than as the subject
        of the band — which is what "the image is small" meant.
      */}
      {/*
        A FLEX ROW WHEN THE FRAME IS UPRIGHT, so the photograph ends level
        with the words instead of towering over them.

        The twelve-column grid gives the image a share of the WIDTH — seven
        columns — and a square frame then takes whatever height that width
        implies. At 660px wide that was a 660px-tall photograph beside about
        370px of text, and no amount of vertical centring hides 290px of
        difference.

        Here the two are flex items on a stretched line, so both are exactly
        as tall as the taller one — and since the frame has no intrinsic
        height of its own, that is the text. `aspect-square` with an `auto`
        width then works the other way round from usual: the height comes
        from the row and the WIDTH is derived from it. The photograph sizes
        itself down to match the words, and it does so without cropping,
        which is the whole reason this frame exists.
      */}
      <div
        className={
          upright
            ? `flex flex-col items-center gap-8 lg:items-stretch lg:justify-center lg:gap-10 ${
                imageFirst ? 'lg:flex-row' : 'lg:flex-row-reverse'
              }`
            : 'grid items-stretch gap-10 lg:grid-cols-12 lg:gap-14'
        }
      >
        <div
          className={
            upright
              ? // The flex item, and it carries a REAL width.
                //
                // Deriving the width from the stretched height instead —
                // `aspect-square` on an auto-width item — is circular, and
                // the browser resolves it by sizing the cell from content
                // it has not laid out yet: the frame rendered at its full
                // height straight across the words beside it. Flex settles
                // main size before cross size, so the width has to be known
                // going in and the height is what comes out.
                'w-full max-w-sm lg:w-[23rem] lg:max-w-none lg:shrink-0'
              : [
                  // On a phone the image always leads, whichever side was
                  // chosen — `order` only applies once there are two columns.
                  imageFirst ? 'lg:order-1' : 'lg:order-2',
                  'lg:col-span-7',
                  // Passes the stretched row height down to the frame inside.
                  'lg:min-h-96',
                ].join(' ')
          }
        >
          <div
            className={
              upright
                ? // Square on a phone, where the frame has only a width to
                  // work from. From `lg` the ratio steps aside and the frame
                  // takes the row's height, which is the text's — so the two
                  // finish level. The result is near enough square that the
                  // crop stays small, and the focal point saved with the
                  // picture decides which sliver goes.
                  'relative aspect-square w-full overflow-hidden rounded-2xl shadow-card lg:aspect-auto lg:h-full'
                : `relative w-full overflow-hidden shadow-card ${
                    SHAPE_CLASS[block.imageShape ?? 'rounded'] ?? SHAPE_CLASS.rounded
                  }`
            }
            style={documentRatio ? { aspectRatio: documentRatio } : undefined}
          >
            <Media
              resource={block.image}
              sizes={
                upright ? '(min-width: 1024px) 28rem, 24rem' : '(min-width: 1024px) 45vw, 100vw'
              }
              fill
              className={block.imageShape === 'document' ? 'object-contain' : 'object-cover'}
            />
            {/*
              A blue wash rising from the foot of the frame. It ties the
              photographs to the palette so a set of pictures taken on
              different days under different light still reads as one page,
              and it weights the bottom of the frame so the image sits
              against the text column instead of floating beside it.

              Its own justification was that the top two-thirds stay clear, so
              the subject is untouched — which held while these frames carried
              a wide scene with the subject up in it. A picture cropped TO its
              subject has no spare bottom third: at full strength the wash sat
              over three sets of clothes and turned them a flat purple. So the
              upright frame gets a quarter of it — enough to keep the tie to
              the palette, not enough to colour anybody in.
            */}
            {/*
              No wash at all over a document. The tint is there to make a set
              of photographs taken on different days read as one page; run it
              over a certificate and it stops looking like a certificate and
              starts looking like a photocopy with something spilled on it.
              The point of putting the award on the page is that a parent can
              read what it says.
            */}
            {block.imageShape === 'document' ? null : (
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-0 bg-gradient-to-t to-transparent ${
                  upright ? 'from-brand/25 via-brand/5' : 'from-brand/55 via-brand/10'
                }`}
              />
            )}
          </div>
        </div>

        <div
          className={
            upright
              ? // A SET measure, because it is what decides the row height —
                // and therefore the size of the photograph beside it. Left
                // flexible, the width would depend on the image, whose width
                // depends on this height, which depends on this width.
                'flex flex-col justify-center lg:w-[27rem] lg:shrink-0'
              : `flex flex-col justify-center lg:col-span-5 ${imageFirst ? 'lg:order-2' : 'lg:order-1'}`
          }
        >
          {/*
            RAGGED RIGHT, not justified, and this is the one place on the site
            that overrides it.

            `.siws-prose` justifies with `hyphens: auto`, which is right for
            the full-measure columns it was written for. This column is five
            of twelve — about 37 characters a line. Justification works by
            spreading the slack across the word spaces on a line, and with
            only six or seven words to spread it over there is nowhere for it
            to go: the gaps opened up wide enough to read as holes, which is
            what made the paragraph hard to follow. Hyphenation cannot save
            it either, since a line that short often has no breakable word in
            the right place.

            Ragged right puts every space back to its normal width and moves
            the unevenness to the right margin, where the eye does not have
            to travel through it.
          */}
          <RichText
            data={block.content}
            className={
              isPageLead ? 'siws-ranged text-[1.1875rem]' : 'siws-ranged'
            }
          />

          {cta ? (
            <div className="mt-7">
              <CMSLink link={cta} />
            </div>
          ) : null}
        </div>
      </div>
    </Section>
  )
}
