# Stitch to Elementor

Written for: Prajjwal, and anyone else who builds these pages.

A small offline web app with four tools, picked from the tabs at the top:

- **Stitch → Elementor** — paste a Stitch HTML export in, get one importable
  Elementor Free template per section out.
- **Images** — resize and convert images for the web, without uploading them
  anywhere.
- **Crop Images** — crop multiple images to custom height and width with interactive drag alignment, and download as WebP or ZIP.
- **Palette** — drop an event's brochure in and find out which colour replaces
  which on the site.

## Running it

Open **`index.html`** in Chrome. There is nothing to install and no server to
start.

Two things need the internet: the **Download all as ZIP** button (it loads
JSZip from a CDN) and the **Load sample** button. Everything else — the
conversion itself — runs fully offline. Without internet, download the files
one at a time instead.

## Using it

1. Paste the whole HTML file into the box, or drop the `.html` file on it
2. Check the options
3. **Convert** — or **Elementor Pro**, see below
4. **Download all as ZIP**, or download sections one by one
5. In WordPress: **Templates → Saved Templates → Import Templates**, one JSON
   at a time, in file-name order
6. Edit the page → folder icon → **My Templates** → insert

> **Import from the dashboard, not from inside the editor.** The folder icon in
> the Elementor editor has an *Import* screen too, but current Elementor
> versions answer **"This source does not support import"** there whatever file
> you give it — [a known Elementor
> bug](https://github.com/elementor/elementor/issues/35416), not a problem with
> the template. Use the folder icon only to *insert* a template you have
> already imported.

The file names are numbered in page order, so importing 01, 02, 03… and
inserting in that order rebuilds the page top to bottom.

If you would rather not do that ten times, tick **One template for the whole
page** — then step 4 is a single file, step 5 is one import, and step 6 drops
the whole page in at once. One file per section is still the better way in when
you want to drop a single section into a page that already exists.

## Options

| Option | What it does |
|---|---|
| **Apply CMS brand fonts** | Lora for headlines, Open Sans for titles and buttons, Carlito for body copy — the CMS branding sheet. Leave this on for CMS work. |
| **Keep image URLs** | Off by default. Off means image widgets arrive empty so you pick from the Media Library; a dead CDN URL in a template looks broken on import, an empty placeholder looks intentional. |
| **Skip the header** | On by default. Elementor Free has no Nav Menu widget and no Theme Builder, so the header and its mobile menu come from the WordPress theme. |
| **One template for the whole page** | Off by default. On, you get a single `.json` holding every section in page order — one import, one insert, instead of one file per section. It arrives as a **page** template rather than a section, because it holds more than one section. Tick or untick it any time after converting; the view switches without reconverting. |

## The two buttons

**Convert** builds Elementor **Free** widgets only. This is the one to use for
the CMS sites.

**Elementor Pro** builds the same page, plus the two things Free simply cannot
do with a Stitch export:

| In the HTML | Free | Pro |
|---|---|---|
| A `<form>` with its fields | dropped altogether | a **Form** widget: field types, labels, placeholders, required marks, and the field and button styling |
| The header's `<nav>` | header skipped, menu comes from the theme | a **Nav Menu** widget that collapses to a burger below desktop |

Clicking **Elementor Pro** also unticks *Skip the header*, so you can see why
the header suddenly appears in the list. Tick it back and press the button
again if you would rather keep the theme's header.

Two things to know:

- The Form widget arrives with **no recipient**. Open it and set
  **Email → To** before you publish, or the messages go nowhere.
- The Nav Menu widget needs a **WordPress menu** to point at. Build it under
  *Appearance → Menus* first — the app lists the link labels it found so you
  can copy them — then pick it in the widget.
- These templates need **Elementor Pro active on the site**. Import them on a
  Free site and those two widgets come in but will not render.

Everything else is identical between the two. Pro's Loop Grid, Loop Carousel,
Posts and Portfolio widgets are deliberately **not** used: they render a query
over WordPress posts or products, so pointing one at a Stitch page would throw
away the card text that is actually in your export.

## Which HTML it works on

It is really a **Tailwind to Elementor** converter — Stitch is just the tool
that produces that kind of HTML. In practice:

| Your file | What you get |
|---|---|
| **Any Tailwind page** — Stitch, v0, Lovable, something an AI wrote, or hand-written Tailwind | Everything: columns, card styling, colours, type, spacing, responsive widths |
| **Plain HTML with its CSS in a `<style>` block** in the same file | Also everything, as long as the rules are flat ones (`.card { … }`, `h2 { … }`). `display: grid`, `grid-template-columns`, `display: flex` and `gap` are read, so the columns come across too |
| **HTML whose CSS is in a separate `.css` file**, Bootstrap, Webflow, a WordPress export | Only the text and the running order. No colours, no columns — you would rebuild the layout in Elementor |

The reason is simple: the app never opens your page in a browser, it reads what
is in the file you paste. A linked stylesheet is not in that file, and
Bootstrap's `col-md-4` means nothing without Bootstrap's own CSS. If you have
such a page, paste the contents of the `.css` file into a `<style>` block in
the HTML first and most of it will come through.

## What it reads from your HTML

- **Sections** — every outermost `<section>`, `<header>` and `<footer>`,
  wherever they sit. Newer Stitch exports bury them in
  `<main><div class="flex flex-col">…`, which is handled. If the file has
  `SECTION n: NAME` comments (Stitch writes these), the numbers and names are
  used for the file names; otherwise the section's `id` or its first heading
  names it.
- **Colours** — the `tailwind.config` block, however it is minified. Your
  custom names (`royal`, `primary`, `surface-container-lowest`…) resolve to
  their hex values, nested groups flatten (`outline: { soft: … }` →
  `outline-soft`), opacity suffixes like `border-skyblue/30` become rgba, and
  `--css-variables` from a `<style>` block are read too. The page background on
  `<body>` becomes the fallback background for sections that set none.
- **The rest of the config** — the `fontSize`, `fontFamily`, `spacing` and
  `borderRadius` scales, so `text-headline-xl`, `font-body-md`, `px-margin` and
  `rounded-xl` resolve to real numbers instead of being ignored.
- **Layout** — `grid` containers and *horizontal* `flex` containers become
  Elementor rows. A `flex-col` stack stays a stack. Column widths come from
  `w-1/2`, `w-[40%]`, `grid-cols-4` and `col-span-7`, and the responsive
  prefixes (`sm:`, `md:`, `lg:`) become the tablet and mobile widths, so a
  `grid-cols-1 sm:grid-cols-2 xl:grid-cols-4` row arrives as 4 / 2 / 1, and
  `grid-cols-1 lg:grid-cols-12` with `lg:col-span-7` arrives as a 58 / 42
  split that stacks on a phone. A grid that runs onto a second line in the
  browser becomes a second row here.
- **Tablet and mobile** — besides the column widths, every section gets its
  own padding per device, headings and body text step down, card insets
  shrink, and the row offsets that line columns up on a wide screen are
  dropped once the columns stack. A desktop 48px gutter becomes 24px on a
  phone even when the design never says so, because Stitch's container
  carries one padding for every screen.
- **Hairlines** — `border-l`, `border-t` and `divide-x` on the cells of a row
  become column borders, which is how the rule between key figures survives.
- **Quote and callout boxes** — a left accent bar, a panel, a radius, a shadow
  and the padding that goes with them travel onto the text widget itself, so a
  pull quote still reads as a pull quote.
- **The page's own stylesheet** — Stitch puts a lot of the design in a
  `<style>` block rather than in classes: card backgrounds, borders, radii and
  shadows, the eyebrow label's size and tracking, the section rhythm, the
  container width and gutter, the heading font and colour. All of that is read
  as long as the rule is a plain one (`.editorial-card { … }`, `h1, h2 { … }`).
  Rules that need a state or a relationship — `:hover`, `::before`, `.a .b`,
  `@media` — are skipped, so hover lifts and transitions do not come across.
- **Type** — `text-2xl`, `text-[26px]`, the custom size names, `font-bold`,
  `uppercase`, `italic`, `tracking-wide`, `text-center` and the `lg:` variants,
  so headings step down on tablets and phones.
- **Spacing and shape** — `py-`, `px-`, `p-`, `mb-`, `gap-` and `rounded-*`,
  plus `max-w-[1200px]` for the section's content width.

## What becomes what

| In the HTML | In Elementor |
|---|---|
| `<h1>`…`<h6>` | heading |
| `<p>`, `<blockquote>` | text-editor |
| `<ul>`, `<ol>` | text-editor, list kept |
| `<img>` | image |
| `<a>` with a button class | button, link and target kept; an outline button stays an outline button |
| A bare `<a>` (`tel:`, `mailto:`) | text-editor with the link kept, carrying its own colour and weight so the theme cannot recolour it |
| `<iframe>` pointing at Google Maps | google_maps, address read from the URL |
| A stack of slides with `background-image` | image-carousel |
| A thin coloured `<div>` used as a rule | divider |
| An icon tile — a small coloured box holding an `<svg>` | an **Icon** widget with the same box colour, size, padding and shape, and a placeholder star to swap for the right Font Awesome icon |
| An inline `<svg>` inside a link, and `material-symbols` icons | skipped |
| `hidden`, `lg:hidden`, `fixed` elements | skipped — mobile drawers and sticky bars are the theme's job |

## Limits worth knowing

- **The icon drawings are not converted.** An icon *tile* comes through as an
  Icon widget with the right colour, size and shape, but it carries a
  placeholder star — open each one and pick the Font Awesome icon you want.
  An `<svg>` sitting inside a line of text is dropped.
- **Colours are pinned, not global.** Every colour is written onto the widget
  and marked as *not* a Global Colour, so your site's palette cannot repaint
  the imported page. If an imported page still looks wrong, run
  **Elementor → Tools → Regenerate Files & Data** — Elementor caches its CSS.
- **Only Elementor Free widgets** are produced. No forms, tabs, posts, nav
  menu, or sticky effects — none of those exist in Free.
- **`image-carousel` and `google_maps` are Free but can be restricted** on a
  multisite. Check they appear in your widget panel before relying on them.
- **Two levels of columns, no more.** Classic Elementor cannot put an inner
  section inside an inner section. The page's main row becomes the section's
  own columns, and one row inside each of those columns becomes an inner
  section — a grid nested deeper than that emits its widgets in order instead.
- **Custom CSS is not carried over.** Anything that only existed in a
  `<style>` block (hover transitions, pseudo-elements, animations) is dropped.

## The Images tab

Pick images, or drop them on the box. Everything happens inside the browser —
nothing is uploaded, and it works with the internet off.

| Option | What it does |
|---|---|
| **Resize** | Caps the **longest edge** at 1200, 1600 (the default), 2000, or a number you type. Portrait and landscape are both handled, and a photo already smaller than the cap is left alone — nothing is ever enlarged. |
| **Convert to WebP** | On by default. The browser does the encoding itself. Turn it off to get JPEG. The quality slider (60–95, default 82) applies either way. |
| **Keep original file names** | Off by default, so names are tidied: lowercase, spaces and underscores become dashes. `DSC_6924.JPG` becomes `dsc-6924.webp`. |

The results table shows each image before and after, with a thumbnail, the new
size and dimensions, and how much was saved. Download them one at a time, or
all at once as a ZIP.

Three things worth knowing:

- Photos from a phone or DSLR come out the right way up; the rotation flag is
  read for you.
- If converting would make a file **bigger** — a small flat PNG can grow as
  WebP — the original is kept instead and the row says *kept original*.
- **HEIC** (iPhone's own format) cannot be read by Chrome. Those rows are
  skipped with a note; save them as JPEG first.

## The Crop Images tab

Crop multiple images to exact pixel dimensions with an interactive drag preview.

1. **Set Target Width and Height**: Pick a width preset (1200, 1600 default, 2000, or Custom); enter your custom target height (e.g. 900 for 16:9, 1000, 1200, or any px value).
2. **Drop or choose images**: Multiple JPEG, PNG, or WebP images can be loaded at once.
3. **Adjust crop, zoom & rotate**: Drag the image inside the box to adjust what gets cropped. Hold **Ctrl + Mouse Wheel** to zoom in and zoom out on that particular image. Use the **↶ 90°** / **↷ 90°** buttons for orientation, and the **Straighten** slider (-45° to +45°) to easily level tilted photos without leaving empty corners. Quick **Top**, **Center**, **Bottom** and **Reset** buttons are also available.
4. **Download**: Click **Download WebP** on any image to save it individually, or click **Download all as ZIP** at the bottom to download all cropped images in a single ZIP file.

## The Palette tab

Every event reuses the same site with a different set of colours, and those
colours are in the event's brochure. This works out which brochure colour
takes the place of which colour on the site.

1. **Drop the brochure in** — a PDF, or a PNG / JPG of the artwork. A
   multi-page PDF shows thumbnails; click one to see it larger.
2. **Check the site palette** — the seven CONCORD colours are there by
   default. Edit them, add to them or remove them for a different site; the
   tool reads its rules from whatever is in those fields.
3. **Extract & map.**

### How it decides

**It does not hunt the brochure for the colours the site already has.** It
works the other way round:

1. **Every page is read**, and the colours that keep coming back become the
   brochure's own palette. A colour on one page out of thirty is a
   photograph; one on a dozen pages is the brand. The swatches say how much of
   the colour each covers and how many pages it is on.
2. **Both palettes are put in order of lightness and matched in order** — the
   brochure's darkest takes the place of the site's darkest, its lightest of
   the site's lightest, and everything in between follows the same ladder.
3. **Each result is pulled back toward the lightness it replaces**, as far as
   the *allowed shift* slider says. Lower it and the palette stays closer to
   the site's original lightness; raise it and the brochure's own lightness
   comes through more strongly.

Brochures usually give fewer colours than the site has roles — two or three
against seven is normal — so the colours in between are read off the ramp, and
every role still ends up with a shade of its own.

Three things are protected whatever the brochure holds:

- **A pale section background stays pale.** This one has no override. Put a
  dark colour where the pale background was and no text on the page would be
  readable, so those roles keep their lightness and take the brochure's hue
  instead. The row says *tinted*.
- **Warm stays warm.** `beige` and `lightbeige` take the brochure's warm
  colour if it has one. If it has none, they take their place on the ladder
  and the tool tells you rather than inventing a tan.
- **Body text keeps its near-neutral tone** — a hint of the brand hue, not a
  wash of it.

A row marked *from the brochure* is a colour lifted straight off the page.
*Tinted* means the hue came from the brochure but the lightness was held
where the site needed it.

### Checking and changing it

The **Contrast** panel checks the pairs that actually appear on the site
(white on navy, body text on the pale backgrounds, and so on) against 4.5:1.
Anything too low gets a **Fix contrast** button that nudges the lightness
until it passes and leaves the hue alone.

The automatic answer is right most of the time and never all of it, so every
row has an editable hex, a dropdown of every colour found, an **eyedropper**
(click it, then click the brochure) and a **reset**. A colour you choose
yourself is still checked, and you get a warning if it leaves its band —
a warning, not a block.

The **Preview** shows the real site components in the new colours, so you can
tell at a glance whether the palette will work.

### What you get

Four blocks, each with a copy button:

| Block | For |
|---|---|
| **Mapping** | reading, and for the record |
| **Tailwind config** | pasting into the HTML pages |
| **Find and replace** | old hex → new hex, to run over your files |
| **PowerShell palette** | the `$Royal`, `$DeepNavy`… block the Elementor generator uses, with `$BeigeDark` derived for you |

Plus **Download palette.json** with everything in it.

The brochure is read by [pdf.js](https://mozilla.github.io/pdf.js/), which is
kept in the `vendor/` folder rather than loaded from the internet, so this tab
works offline like the rest of the app.

## Files

| File | What it is |
|---|---|
| `index.html` | The app: both tools' UI and wiring |
| `converter.js` | The Stitch engine: HTML → Elementor JSON |
| `images.js` | The Images engine: resizing and re-encoding |
| `palette.js` | The Palette engine: OKLCH maths, extraction and mapping |
| `vendor/` | pdf.js, kept locally so brochures open offline |
| `styles.css` | App styling, light and dark |
| `samples/concord-2026.html` | A real Stitch export to try it on |
| `samples/portfolio-elena.html` | A second one, in the newer Stitch format |
| `tests/regression.html` | Open it in a browser to check the converter still behaves — it runs both samples and prints a pass or fail for each check |
