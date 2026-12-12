# CLAUDE.md

Context for any Claude session working in this folder, so the user does not
have to explain it again.

## What this is

An offline, single-page web app with **four tools**, picked from a tab bar in
the header:

1. **Stitch → Elementor** — the original tool, and the default tab. Paste a
   Stitch (Tailwind) HTML export, get one importable **Elementor Free** section
   template (`.json`) per section. It exists because the user designs pages in
   Stitch and then has to rebuild them by hand in Elementor.
2. **Images** — pick or drop images from the machine, resize them to a maximum
   long edge, re-encode them as WebP or JPEG, download them singly or as a ZIP.
   Nothing is uploaded; every pixel stays in the browser.
3. **Crop Images** — crop multiple images to exact custom height & width with
   interactive drag adjustment. Exports as WebP or ZIP.
4. **Palette** — load an event's brochure, pull the brand colours out of it,
   and work out which one replaces each colour on the site. The site layout
   never changes between events; only the colours do.

Open `index.html` in a browser. There is no build step, no server, no package
manager, no dependencies to install.

## Who the user is and how to work with them

- Prajjwal works at **City Montessori School (CMS), Lucknow** and builds their
  event and campus sites on WordPress.
- He writes in **Hinglish**. Reply in Hinglish — it is what he uses and
  understands fastest. Keep code and technical terms in English.
- He is building real pages under deadline. Give him the change, then a short
  note of what to watch for. Don't lecture.

## Hard constraints — these are not negotiable

1. **Elementor Free by default.** The **Convert** button must never emit a Pro
   widget: no forms, posts, nav menu, countdown, flip box, call to action,
   theme builder, sticky or scroll effects, and the header is skipped.
   There is now a second button, **Elementor Pro**, which is an explicit
   opt-in (`opts.pro`) and the only path that may emit `form` and `nav-menu`.
   Anything added to Pro mode must leave the Free output byte-identical —
   `tests/regression.html` checks that.
2. **No custom CSS, no HTML widget.** The user's account is on a WordPress
   **multisite** and lacks `unfiltered_html`, so Elementor hides the HTML
   widget and the Customizer's Additional CSS is unavailable to him. Every
   design detail must be reachable through Elementor's own Style / Advanced
   panels. If something can only be done with CSS, drop it — do not suggest it.
3. **Supplied copy goes in verbatim.** If the user pastes content, reproduce it
   character for character: same wording, same capitalisation (`PROF. GEETA
   GANDHI KINGDON` stays in caps), same punctuation (a hyphen stays a hyphen,
   not an en-dash). If something looks like a typo, leave it and mention it
   separately. Only layout and styling are yours to change.
4. **CMS brand fonts.** The CMS branding sheet sets: **Lora** Bold for main
   headlines, **Open Sans** Bold for titles and subheads, **Carlito** for body
   copy. All three are on Google Fonts and in Elementor's font picker. The
   brand sheet's *colours* are deliberately **not** used — each site keeps its
   own palette.

## Architecture

| File | Role |
|---|---|
| `index.html` | Tools' markup and wiring. Plain DOM JS in inline `<script>` blocks, no framework. One `<main>` per tab, toggled by `hidden`. |
| `converter.js` | The Stitch engine. `Converter.convert(html, opts)` → `{ sections, whole, colors, notes }`. |
| `images.js` | The Images engine. `ImageTool.process(file, opts)` → `{ blob, name, width, height, … }`, plus the naming and size helpers. |
| `crop.js` | The Crop engine. `CropTool.processCrop(file, opts)` → `{ blob, name, width, height, … }`, interactive offset & math helpers. |
| `palette.js` | The Palette engine. OKLCH maths, `extract(imageData)`, `map(source, found)`, `enforceOrder`, `checks` / `fixContrast`, `outputs`. |
| `vendor/pdf.min.js`, `vendor/pdf.worker.min.js` | Mozilla's pdf.js 3.11.174, **kept locally** so the app still reads brochures with the internet off. Nothing else lives in `vendor/`. |
| `styles.css` | App styling. Light and dark via `prefers-color-scheme` plus a `data-theme` override. |
| `samples/concord-2026.html` | A real Stitch export — the older format. |
| `samples/portfolio-elena.html` | A real Stitch export — the current format, with the design in a `<style>` block. |
| `tests/regression.html` | 199 checks over both samples plus built-in plain-CSS and palette checks. Run it after every engine change. |
| `README.md` | End-user documentation. |

One external dependency from a CDN, shared by the *Download all as ZIP*
buttons: **JSZip**. One vendored dependency on disk: **pdf.js**, which the
Palette tool needs and which is local so that brochures still open offline.
Everything else is the browser's own. Do not add a third.

Never edit these files with `Get-Content | Set-Content` in PowerShell: the
default encoding mangles every em dash and arrow in them. Use the Edit tool,
or `[System.IO.File]::ReadAllBytes` / `WriteAllText` with an explicit
`UTF8Encoding($false)`.

### How `converter.js` is laid out

Read it in this order; the sections are in the file in this order too:

1. **ids / controls** — `newId`, `sz`, `lh`, `box`, `widget`, `column`,
   `section`, `typo`. These mirror Elementor's control shapes. `typo` takes
   `{ d, t, m }` triples so every size has a tablet and mobile value.
2. **config reader** — `sliceBalanced`, `parseEntries`, `cssLen`,
   `readConfig(html)`. Pulls `colors`, `fontSize`, `fontFamily`, `spacing` and
   `borderRadius` out of the pasted file's `tailwind.config`, plus any
   `--css-variables`.
2b. **style block reader** — `parseDecls`, `stripAtRules`, `readStyles(html)`,
   `parseShadow`. The page's own stylesheet, keyed by tag and by class.
3. **palette** — `BASE_COLORS` (a slice of default Tailwind), `lookupColor`
   (token → hex, used by the engine and by `pageBackground`), and
   `pageBackground(doc, cfg)` which reads the `<body>` background.
4. **class helpers** — `splitBp` (breakpoint prefix), `bodiesAt`, `hasClassAt`,
   `alignOf`.
5. **`makeEngine(opts)`** — everything that needs the options closure: colour
   and size resolution, typography, visibility tests, widget builders,
   `walkOne` / `walkChildren` dispatch, `rowColumns` / `buildRow`,
   `buildSection`.
6. **`findBlocks(doc)`** — collects every outermost `section` / `header` /
   `footer` anywhere in the body, reading `SECTION n: NAME` comments for
   numbering.
7. **`convert()`** — the public entry point.

### Output shape (do not change this)

```json
{ "version":"0.4", "title":"<Section Name>", "type":"section",
  "content":[ <one section node> ], "page_settings":[], "metadata":{} }
```

Legacy **Section → Column → (inner Section → inner Columns) → Widgets**, not
Containers — this pastes into both old and new Elementor sites. Every node
needs `id`, `elType`, `settings` and `elements` (`[]` for widgets).

`convert()` also returns `whole`: the same section nodes, all of them, in one
template for the *One template for the whole page* option. That one is
`"type":"page"` with every section in `content` — Elementor's importer expects
`page`, not `section`, once there is more than one top-level section. The
section nodes are shared, so the two outputs can never drift apart.

## Gotchas already found and fixed — do not reintroduce

- **Stitch keeps half the design in a `<style>` block.** `.editorial-card`
  (background, border, radius, shadow), `.eyebrow-label` (size, weight,
  tracking, colour), `.section-py` (120px rhythm), `.custom-scroll-container`
  (the 1440 max-width and the 48px gutter) and `h1,h2,h3,h4` (family and
  colour) are plain CSS, not utility classes. `readStyles()` reads flat
  selectors — one tag or one class, no states, no descendants, no media
  queries — and `cssAt(el, bp)` merges them in. Without this, cards import
  flat and unpadded and every heading is the wrong size.
- **Layout is read from the stylesheet too, not only from utilities.**
  `display: grid` / `display: flex`, `grid-template-columns` (`repeat(3, 1fr)`
  or a track list), `flex-direction: column` and `gap` all count, so an
  ordinary hand-written page converts with its columns instead of collapsing
  into one stack. CSS has no breakpoints we read, so a stylesheet grid is
  assumed to go full count on desktop, two up on tablet, one on mobile.
  This makes the app a **Tailwind *or* plain-CSS** converter; only a linked
  `.css` file is out of reach, because it is not in the pasted text.
- **`max-width` on a paragraph is not the page container.** `.intro
  { max-width: 700px }` is a measure for the text. Treating it as the container
  made `hostsOf` return a `<p>`, and four whole sections of a hand-written page
  came out as a single spacer. A container must have element children and hold
  at least half the section's text.
- **Content also lives between the sections.** A loose `<div>` of fact cards
  sitting between two `<section>`s is part of the page; `findBlocks` picks up
  those siblings in document order rather than only the section tags.
- **Text directly inside a container used to vanish.** `<div class="quote">Some
  words<small>a footnote</small></div>` kept the footnote and lost the quote.
  Inline-only children mean the whole box is one text widget; block children
  mean the loose text becomes its own widget first.
- **Every colour must say it is not global.** Elementor lets any colour
  control bind to one of the site's Global Colours, and a widget that says
  nothing can pick up the kit's default binding — at which point the site
  palette paints straight over the colour this tool read out of the HTML, and
  the page imports in the wrong colours however carefully they were parsed.
  `unbind(settings, keys)` writes `__globals__: { title_color: '' }`, which is
  how Elementor itself records "not global". Every widget that sets a colour
  goes through it. If colours ever stop showing on an imported page, check
  this first, then **Elementor → Tools → Regenerate Files & Data**.
- **A link must carry its own colour inline.** A WordPress theme styles `a`
  itself, and that beats the colour the text widget sets on its paragraph —
  which is how a royal-blue "Read More" arrives in the theme's crimson with an
  underline it never had. `linkStyle()` writes `color`, `font-weight` and
  `text-decoration` onto the `<a>`. All three survive `wp_kses_post`, so this
  needs no `unfiltered_html` and breaks no constraint; it is content, not a
  stylesheet.
- **A styled link is a link, not a button.** `<a class="text-royal font-bold">
  Read More</a>` has no background and no padding — `isButtonish()` is right
  to leave it as text, and turning it into a Button widget would be inventing
  a design the page does not have.
- **A quote or a callout is a box, and the box has to travel.** A pull quote
  is `<figure class="border-l-4 border-skyblue pl-8"><blockquote>…` and a
  callout is `<div class="bg-white rounded border-l-4 border-royal shadow p-7">
  <p>…`. The wrapper collapses into the one text widget inside it, so unless
  the accent bar, panel, radius, shadow and padding move onto that widget's
  Advanced controls (`_background_*`, `_border_*`, `_border_radius`,
  `_box_shadow_*`, `_padding`) they are simply gone. `applyBoxStyle()` does it
  when a wrapper produced exactly one widget; `boxUsed` stops a card being
  drawn twice, once by its column and again by the widget inside.
- **`BASE_COLORS` is the whole stock Tailwind palette, every family and
  shade**, built from `TW_FAMILIES`. It used to be a hand-picked slice, and a
  page writing `bg-sky-100` or `border-rose-500` — nothing exotic — had those
  colours resolve to nothing and import without them. If a colour ever goes
  missing, check the family is in that table before looking anywhere else.
- **An icon tile is not an empty box.** A card's icon is
  `<div class="w-12 h-12 rounded bg-royal …"><svg class="w-6 h-6">…</svg></div>`
  — no text, so it used to be dropped and the card read as broken. The drawing
  cannot cross over, but the tile can: `iconWidget()` emits Elementor's own
  **Icon** widget, `view: stacked` with the tile colour as the box, the tile's
  ink as the glyph, the svg's size, the tile's padding and radius, and a
  placeholder `fas fa-star` to swap. An inline `<svg>` inside a text link is
  left alone — only a holder with no text of its own becomes an icon.
- **Invisible text is the worst possible output.** A stylesheet says
  `h2 { color: navy }` and then `.dark h2 { color: white }` in a descendant
  selector this tool does not read, so a heading can end up navy on navy.
  `fixContrast()` flips anything below a 1.8:1 ratio against its own
  background. The threshold is deliberately low — a deliberate accent like
  clay on cream sits near 2.5:1 and must be left alone.
- **Free mode always skips the header**, whatever the checkbox says. Clicking
  *Elementor Pro* unticks that box, and before this was enforced the unticked
  box carried into the next Free conversion and produced a header of stacked
  link widgets.
- **A utility class beats the stylesheet; the stylesheet beats nothing.**
  That order holds in every reader (`bgOf`, `radiusOf`, `paddingAt`,
  `textStepAt`, `fontWeight`, `extrasOf`, `detectedFont`, `alignOf`).
- **`hover:` and `selection:` are not breakpoints.** `splitBp` returns
  `bp: '!'` for any state variant so it is never read as a plain class.
  `<body class="selection:bg-sage/20">` is not the page background, and
  `hover:bg-deep-slate/5` is not the button's colour — both were being
  applied before the guard existed.
- **Which axis `items-center` acts on depends on how the container runs *on
  desktop*, not at the base breakpoint.** `flex flex-col lg:flex-row
  items-center` is a **row** on desktop, so `items-center` is vertical and
  says nothing about text — reading it as centring put the whole Managing
  Director message, name, body copy and button down the middle of a page that
  is left-aligned. Only a container that is still a column on desktop centres
  its children that way. On a row it is `justify-center` that centres, which
  is how a centred pair of buttons is marked up. `alignOf` asks
  `isRowAtDesktop()` and picks the matching property.
- **The button widget follows `alignOf` like everything else.** Its `align`
  used to be hardcoded to `left`, so a centred pair of buttons came in left
  however the markup was written.
- **`.btn-royal` / `.btn-beige` fall back to CONCORD's colours only when the
  page has no rule of its own.** Those stand-ins predate `readStyles()`; left
  unconditional they overwrote a page whose own `.btn-royal` is `#0B5FA8`
  with CONCORD's `#0B57A8` — a different blue on every button on the page.
- **`text-center` must be inherited from the wrapper** — it is almost never on
  the heading itself.
- **Padding on a wrapper has nowhere to go.** Once a padded `<div>` becomes a
  run of widgets, `applyBoxPadding()` pushes its sides onto each widget's
  margin and its top and bottom onto the first and last; `padUsed` stops it
  being applied twice when a column already took it.
- **`tailwind.config` is minified onto one line.** Any regex that expects a
  newline before `</script>` finds nothing, and then every `bg-primary` and
  `text-headline-xl` silently resolves to null — which is exactly how a page
  imports with no colours and no fonts. `readConfig` brace-matches instead.
- **Stitch defines its own scales.** `fontSize`, `fontFamily`, `spacing` and
  `borderRadius` in the config are not decoration: `px-margin`, `gap-space-md`,
  `text-body-lg` and `font-headline-xl` mean nothing without them.
- **Scan every matching class, not the last one.** `bg-cover bg-center
  bg-surface` and `text-body-md text-on-surface` both put a non-colour class
  next to the colour. Take the first token that *resolves*.
- **`flex flex-col` is a stack, not a row.** Building columns from it is what
  squeezed a whole hero into 20%-wide columns, one word per line. Only a
  container that is horizontal on desktop (`grid`, `flex`, or
  `flex-col lg:flex-row`) becomes a row.
- **`col-span-7` is seven twelfths, not a twelfth.** Stitch writes
  `grid-cols-1 lg:grid-cols-12` with `lg:col-span-4/5/6/7/8`. Dividing 100 by
  the column count alone gives every column 8.33% — the single most visible
  way this tool breaks a page. `spanFor()` reads the span at each breakpoint.
- **One CSS grid can need several Elementor rows.** A `grid-cols-12` holding
  spans of 6, 6, 4, 4, 4 is two lines in CSS; Elementor's row does not wrap on
  desktop, so `gridChunks()` cuts it into one row per line. Same for six cards
  in a three-column grid.
- **Classic Elementor allows exactly one inner-section level.** So the top
  level row becomes the *section's own columns* (`rowColumns(host, el, 0,
  false)`), which leaves one level for a grid inside a column. Anything deeper
  emits its widgets in order.
- **Walk past packaging.** The row is usually one plain `<div>` below the
  `max-w` container. Treating that wrapper as the host spends the only nesting
  level on nothing, and then the hero's button pair and its key figures
  flatten into a stack. `unwrap()` in `buildSection` descends through
  single-child wrappers; `padHosts` keeps the wrapper for its padding.
- **The page background lives on `<body>`.** Sections that set no background
  of their own must inherit it, or the whole page imports white.
- **Line heights must be `em`.** A bare `sz(1.7)` becomes `1.7px`. Use `lh()`,
  which switches to `em` for anything under 4.
- **Button and image children do not style their column.** A column whose only
  child is a button must not take the button's `bg-primary` as a card
  background.
- **Skip what the desktop design does not show**: `material-symbols` spans
  (they render as the word "call"), `hidden` / `lg:hidden` mobile drawers, and
  `fixed` / `sticky` bars.
- **Card styling belongs on the column, not the widget.** Background, border,
  radius, shadow and padding on the inner column make every card in a row the
  same height with no CSS.
- **Gaps come from column `margin`** with the row's `gap: 'no'`. Elementor's
  own gutter is unpredictable.
- **The 1440 container is often itself the row.** If the section's
  `max-w-*` div is a flex/grid box, build a row *from it*, don't walk past it —
  otherwise the columns flatten into a stack. See `contentOf` in
  `buildSection`.
- **Side gutter often lives on the inner container**, not the section, so
  `withGutter()` supplies a fallback.
- **JSON must be UTF-8 without BOM** or Elementor's importer rejects it. The
  download path uses a plain `Blob`, which is already BOM-free — keep it that
  way.
- **"This source does not support import" is not our bug.** Current Elementor
  versions throw it for *any* `.json` imported through the folder icon inside
  the editor; the same file imports fine from **Templates → Saved Templates →
  Import Templates** in the dashboard
  ([elementor#35416](https://github.com/elementor/elementor/issues/35416)).
  Before chasing it, validate the file: parse it, check `version` / `type` /
  `content`, check every node has `id` / `elType` / `settings` / `elements`,
  and check the bytes for a BOM. If all that passes, the file is fine and the
  answer is which screen he imported from. The app's post-import hint says so.
- **Every inner column needs all three widths** (`_inline_size`,
  `_inline_size_tablet`, `_inline_size_mobile`) or Elementor falls back to its
  defaults and the layout breaks on tablet.
- **Desktop spacing has to be capped for the narrow screens.** Stitch's
  container sets one padding with no media query, so a 48px gutter and 120px
  of vertical rhythm would follow the page onto a 360px phone. `capPad()`
  holds mobile to 24 / 96 and tablet to 40 / 112, and card insets drop from
  32 to 20 through `_margin_mobile`. Widths alone are not responsiveness.
- **The row's negative side margin must go once the columns stack.** It exists
  to line the columns up with the section gutter; at 100% width it only pushes
  the row off the screen, so `margin_tablet` / `margin_mobile` zero it unless
  that device still has columns side by side.

## Known limits (documented in README, don't treat as bugs)

- An icon **tile** comes through as an Icon widget with the right box, colours
  and size, but the drawing itself cannot — the user picks the Font Awesome
  glyph. An inline `<svg>` inside a link or a run of text is dropped.
- Flat rules in a `<style>` block are read; anything needing a state or a
  relationship is not — `:hover`, `::before`, `.a .b`, `@media`, `@keyframes`.
  Hover lifts and transitions are gone by design, not by accident.
- `max-w-2xl` on a text block is ignored, so a centred paragraph runs the full
  column width and breaks its lines later than the design does.
- Nesting stops at two column levels (the section's own columns, then one
  inner section inside them); deeper layouts emit widgets in order. Classic
  Elementor itself cannot go further.
- `material-symbols` icon spans, `hidden` / `lg:hidden` mobile duplicates and
  `fixed` bars are dropped on purpose.
- `image-carousel` and `google_maps` are Free but a multisite can restrict
  them. The app says so in its post-import hint.

## The Images tool (`images.js`)

The browser does every part of this job already, so **do not go looking for a
library** — there is none to add, and the CDN list stays at JSZip alone.

| Job | What does it |
|---|---|
| EXIF rotation | `createImageBitmap(file, { imageOrientation: 'from-image' })` — never parse EXIF by hand |
| Resizing | `canvas.drawImage`, with `ctx.imageSmoothingQuality = 'high'` |
| WebP | `canvas.toBlob(cb, 'image/webp', 0.82)` — Chrome and Edge both encode it |

Things that are in there for a reason:

- **Two-step downscale.** 6000px straight down to 1600px aliases badly.
  `drawScaled()` halves repeatedly until the source is within 2× of the
  target, then draws the final size.
- **One image at a time, and `bmp.close()` every time.** Fifty 24-megapixel
  photos decoded at once take the tab down. The run loop also yields with a
  `setTimeout(0)` between files so the progress counter actually paints.
- **Never upscale.** `targetSize()` returns the original size when the long
  edge is already under the maximum.
- **If re-encoding makes the file bigger, keep the original.** A small flat
  PNG as lossy WebP can grow by a third. When nothing was resized and nothing
  was saved, `process()` returns the original file with its own extension and
  sets `keptOriginal`, and the row shows a *kept original* pill.
- **WebP support is checked once** with a one-pixel `toDataURL`; if it is
  missing the checkbox is disabled and the note says output will be JPEG.
- **Names**: lowercase, spaces and underscores to dashes, doubles collapsed —
  `DSC_6924.JPG` → `dsc-6924.webp`. `uniqueName()` adds `-2` when two files
  tidy down to the same name, or the ZIP would keep only the last one.

## The Palette tool (`palette.js`)

Every CMS event reuses the same site with a different set of colours, and
those colours live in the event's brochure. The tool reads the brochure and
says which colour takes the place of which.

**Everything is done in OKLCH, never in hex.** OKLCH keeps lightness (L),
colourfulness (C) and hue (H) apart, which is the only way to swap a hue while
leaving the palette's lightness ladder exactly where it was. The
sRGB → OKLab → OKLCH maths is in the file; there is no colour library and
there should not be one.

### How the mapping works, and how it must not

**Do not go back to searching for each role separately.** The first version
asked, for every role, "which brochure colour sits within ±10 of this one's
lightness?" — which is really asking the brochure to already contain the
palette the site has. On a real brochure almost nothing matched, every role
fell through to a derived tint of the colour it was meant to replace, and the
output was the old palette with a wash over it. That is the failure mode to
watch for: lots of rows saying *derived*.

What it does instead, in three steps:

1. **Read every page** and keep what recurs. `combine()` clusters the colours
   from all pages; a colour on one page out of thirty is a photograph, one on
   twelve pages is the brand. Score is coverage × √(pages it appears on).
2. **Put both palettes in order of lightness** — the site's roles and the
   brochure's colours — and match them rank for rank. The brochure's darkest
   takes the place of the site's darkest, its lightest of the site's lightest.
3. **Clamp each result toward the lightness it replaces** by the *allowed
   shift* (default ±22, a slider). This is what keeps the ladder usable when
   the brochure's range is narrower than the site's.

The details that stop it going wrong:

- **A brochure gives fewer colours than the site has roles** — two or three is
  normal against seven. Snapping each role to the nearest ramp entry hands the
  same hex to several roles and the site loses distinctions it is built on, so
  `sampleRamp()` reads lightness off the ramp **continuously**. A final pass
  nudges any remaining collision.
- **Hue and chroma are taken whole from the nearest real colour, never
  blended.** A brochure with a green half and a red half would otherwise
  produce the olive that lies between them, which is in neither.
- **A pale background stays pale, whatever the slider says.** `PALE_FROM` 85,
  `PALE_DRIFT` 8. Put a dark colour where the pale section background was and
  the page stops being readable — this is the one rule with no override.
- **Warm stays warm.** Hue 20–110 counts as warm. A warm role takes the
  nearest warm colour the brochure actually has; with none, it takes its place
  on the ladder and the UI says so rather than inventing a tan.
- **A near-neutral role stays near-neutral** (source chroma under 0.045). Body
  text given a saturated brand colour puts a cast on every paragraph, so it
  keeps its own chroma and takes only the hue.
- **The ladder holds inside a family, not across the palette.** `deepnavy` <
  `royal` < `skyblue` < `lightsky`, and separately `beige` < `lightbeige`.
  Ranking warm against cool would distort one to satisfy the other.
- **Contrast is checked and repairable by lightness only.** `fixContrast()`
  walks L until the pair reaches 4.5:1 and never touches the hue.

Extraction, per page, in `extract()`:

- Near-greys (chroma under 0.03) are dropped first — that is the paper, the
  shadows and the photographic mush. Shares are then reported against the
  *coloured* area, which is what makes them meaningful.
- Median cut runs to **28** buckets, not 16. Large areas soak up every split,
  and at 16 a small lime and a small gold shared one bucket and averaged into
  an olive that was in neither — costing the palette its only warm colour.
- Merging two buckets needs the hue to agree within 25°, not just a short
  OKLab distance, for the same reason.
- Anything under 1% of the coloured area is not a brand colour.

The automatic answer is right most of the time and never all of it, so every
role has an editable hex, a dropdown of the found colours, an eyedropper that
picks from the rendered brochure, and a reset.

## Pro mode (`opts.pro`)

Only two Pro widgets are worth generating from a Stitch export, and both
recover content that Free throws away:

| Markup | Pro widget |
|---|---|
| `<form>` with its inputs, labels and submit button | `form` — field types, labels, placeholders, required flags, plus the field and button styling |
| `<nav>` inside the header | `nav-menu`, set to collapse to a burger below desktop |

Everything else Pro offers either cannot be read from static markup
(Animated Headline, Countdown, Table of Contents) or needs **WordPress content
rather than HTML** — Loop Grid, Loop Carousel, Posts, Portfolio and Archive
widgets render a query over posts or products. Pointing one of those at a
Stitch page would throw away the card text that is in the export, so the cards
stay as real widgets. Do not "upgrade" them.

Clicking **Elementor Pro** also unticks *Skip the header* so the Nav Menu has
something to build from; the checkbox moves visibly so the change is not a
surprise. The Form widget imports with no recipient — the UI says to set
**Email → To** before publishing.

## Testing

**Run `tests/regression.html` after every engine change.** It converts both
samples plus built-in plain-CSS and palette checks, and checks 199 things that have broken
before: stylesheet-driven layout and card styling, column widths from
`col-span`, the `<style>` block being read, card backgrounds and shadows,
centring, image heights, the mobile gutter and vertical padding caps, rows
adding up to 100% across the desktop, no nested inner sections, no duplicate
ids, and that Free mode still emits no Pro widgets. Open it in a browser, or:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless --disable-gpu `
  --no-sandbox --allow-file-access-from-files --virtual-time-budget=8000 `
  --dump-dom "file:///E:/Prajjwal/Project Prajjwal/tests/regression.html"
```

The tally at the end of the DOM says `all N checks passed` or `N failed`.
`--allow-file-access-from-files` is what lets the page `fetch` the samples; in
an ordinary browser you can drop the two sample files onto the page instead.

There is **no Node on this machine**, so `node --check` and any JS test runner
are unavailable. Beyond the suite, verify by opening `index.html` in a browser and
pressing **Load sample** (if the browser blocks the `fetch` on `file://`, paste
`samples/concord-2026.html` into the box instead). Check the section table,
then **View** a template and read the JSON.

### Testing the Images and Palette tools

The Palette tool's **judgement** — the OKLCH maths, the lightness bands, the
derivation, the warm rule, the family ladder, the contrast repair and the
output blocks — is all in `tests/regression.html` and runs headless. Its
**pixels** (pdf.js rendering, extraction from a canvas, the eyedropper) need a
real browser, the same as the Images tool.

**Headless Chrome cannot do the pixel half.** `createImageBitmap(file)` never resolves
under `--virtual-time-budget` (in either headless mode), and without that flag
`--dump-dom` fires before any async work finishes. Do not spend time on it
again — the pure helpers (`cleanName`, `targetSize`, `uniqueName`,
`formatBytes`, `supportsWebP`) do run headless, but the pixel pipeline does not.

For the real thing, drive an ordinary Chrome window and have the page hand its
findings back as a **download**:

1. Make a throwaway profile whose `Default/Preferences` sets
   `download.default_directory` to a temp folder and
   `prompt_for_download: false`.
2. Copy `index.html`, `images.js`, `styles.css` and some test images into one
   folder, and append a driver `<script>` to the copy of `index.html` that
   clicks through the UI and finally does
   `a.href = URL.createObjectURL(new Blob([report])); a.download = 'result.txt'; a.click();`
3. Launch `chrome.exe --user-data-dir=<profile> --no-first-run
   --allow-file-access-from-files <page>`, poll for `result.txt`, then kill the
   process.

Files to drop on the page can be built in the driver with `DataTransfer` and
dispatched as a `DragEvent('drop')`. Test images come from PowerShell's
`System.Drawing`. Worth covering: a large landscape, a portrait (the long edge
is the height), a tiny PNG (must not be upscaled, and must keep the original),
`DSC_6924.JPG` and `1 -  7x5 8 copy.jpeg` for the naming rules.

A test **brochure PDF** can be written by hand in PowerShell — a two-page PDF
of coloured rectangles is under a kilobyte of plain text (`r g b rg x y w h re
f` per rectangle, with real `xref` offsets). Give page one a few bold colours
and one warm one so the warm rule and the derivation both get exercised, and
page two different colours so page selection can be seen to work.

**Headless Chrome is a working test runner for the converter**, which beats
reading the JSON by eye:

```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless --disable-gpu `
  --no-sandbox --virtual-time-budget=5000 --dump-dom "file:///<dir>/harness.html"
```

`--dump-dom` prints the DOM *after* the scripts have run, so a harness page
that loads `converter.js`, converts a sample and writes its findings into a
`<pre>` gives real pass/fail output. Two things to know: keep the harness and
its copy of `converter.js` in the same folder (file:// blocks `fetch`, and
cross-directory loads are unreliable), and pass the sample HTML in as a
`var SAMPLE = "…"` script rather than fetching it — PowerShell writes one with
`ConvertTo-Json -InputObject $raw` (the `-InputObject` matters; piping a string
in wraps it in an object). The same trick drives the whole app: append a script
to a copy of `index.html` that clicks `#runBtn` and reads `#out`.

If you change the engine, check these four against the sample, because they
exercise the tricky paths:

| Section | What it proves |
|---|---|
| Hero | full-bleed section, `.hero-slide` stack → image-carousel |
| Why Participate | `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` → 4 / 2 / 1 widths |
| MD Message | the `max-w-*` container *is* the row, 40/60 split |
| Host Campus + Venue | Google Maps iframe → `google_maps`, `tel:` links kept |

## Related work

`E:\Prajjwal\Events\Concord\Website\stitch_concord_2026_website_landing_page\`
holds the CONCORD 2026 page: the Stitch `code.html`, plus a **PowerShell**
generator (`build-sections.ps1` + `sections.ps1`) that produces the same kind
of Elementor templates by hand-written section definitions, and
`check-responsive.ps1` which audits the output.

That generator is the more controlled route — use it when a specific page needs
exact output. **This app is the general route** — paste any Stitch export, get
something close, adjust in Elementor. The two share the same output shape and
the same gotchas list above.
