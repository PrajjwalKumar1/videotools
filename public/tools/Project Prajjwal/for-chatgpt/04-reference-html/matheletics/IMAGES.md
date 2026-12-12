# Matheletics 2026 — images needed for `code.html`

Written for: whoever collects and crops the artwork before the page goes into WordPress.

Every `src` in `code.html` points at `images/<name>`. Create an `images` folder
beside `code.html` and drop the files in with exactly these names, or change the
`src` to match whatever you upload to the WordPress media library.

Sizes below are the **minimum** — bigger is fine, smaller will look soft. All
photographs as JPG (quality ~80), the founder cut-out and the logo as
transparent PNG.

## Section 2 — Hero Banner

| File | Where | Size | Notes |
|---|---|---|---|
| `hero-poster.jpg` | Hero, left half | **1400 × 1980** (A4 portrait) | The event poster / brochure cover, exported as an image. Set to `object-contain` on a deep-navy field so it is never cropped — the title, the dates and the contact strip all stay readable. The navy field matches the poster's own background, so there is no visible letterbox. |
| `banner-01.jpg` | Hero carousel, slide 1 | **1440 × 1020** | From the "Banner Images" set. |
| `banner-02.jpg` | Hero carousel, slide 2 | **1440 × 1020** | " |
| `banner-03.jpg` | Hero carousel, slide 3 | **1440 × 1020** | " |
| `banner-04.jpg` | Hero carousel, slide 4 | **1440 × 1020** | " |

**All four carousel images must be cropped to the same shape.** The slot is
landscape on wide screens and close to square at 1440px, so keep the subject
centred and leave room at the left and right edges to be cropped away.

To use more or fewer than four slides, add or delete `<figure class="hero-slide">`
blocks — the script builds one dot per slide automatically.

**Captions are not on the page.** The content document says "images for carousels
with captions to be added alongside", but no caption text was supplied, so none
was written. Send the captions and I will add them.

The `alt` attributes on the four banner slides are deliberately left empty for
the same reason — alt text is not visible copy, but it still has to be written,
and I would rather you give me the words than invent them.

## Section 3 — Managing Director Message

| File | Who | Size | Notes |
|---|---|---|---|
| `prof-geeta-gandhi-kingdon.jpg` | Prof. Geeta Gandhi Kingdon | **1000 × 1000** | **Square crop**, same as CONCORD's MD portrait. Aligned `object-top`, so the face stays in shot however the photo is cropped. |

## Section 4 — About the Event

| File | Where | Size | Notes |
|---|---|---|---|
| `about-the-event.jpg` | Right half | **1200 × 1100** | A photograph of the event. On desktop it stretches to the full height of the text column (`object-cover`), on phones it sits at 4:3 above the text — so keep the subject centred, the top and bottom get cropped on desktop. |

## Section 7 — United Nations SDGs

| File | Where | Size | Notes |
|---|---|---|---|
| `sdg-goals.jpg` | Centred card above the four goal cards | **1600 × 700** | The SDG artwork. `object-contain` inside a white card, so any aspect ratio works — it will letterbox rather than crop. |

## Section 8 — Our Inspiration

| File | Who | Size | Notes |
|---|---|---|---|
| `dr-jagdish-gandhi.png` | Dr Jagdish Gandhi | **920 × 1120** | **Transparent-background PNG cut-out**, exactly as on the CONCORD page. It sits unframed and uncropped directly on the light-grey band, so the background must be knocked out — a rectangular photo will look wrong here. |

## Section 9 — Message from the Convenor

| File | Who | Size | Notes |
|---|---|---|---|
| `ms-anupama-checker.jpg` | Ms. Anupama Checker | **1000 × 1000** | **Square crop**, matched to the Geeta Gandhi portrait above — same head size, same amount of shoulder. The two are the only portraits on the page and they sit in identical frames, so a mismatch between them shows. |

## Section 12 — Footer

| File | Where | Size | Notes |
|---|---|---|---|
| `matheletics-logo.png` | Footer, left column | **384 × 384** | Transparent PNG of the Matheletics mark. Displayed in a 96 × 96 box with `object-contain`, so a non-square logo still works — it will be letterboxed inside the square. Must read against **deep navy**, so the light/silver version of the mark, not the dark one. |

## Background textures (already made — nothing to supply)

Three small SVG tiles ship with the page in `images/`. They are the "technical"
layer: faint mathematical glyphs, orbital rings and circuit traces, the same
motifs the brochure uses. They carry **no words** and tile seamlessly.

| File | Used on | How it is applied |
|---|---|---|
| `pattern-math-light.svg` | Footer (deep navy) | White glyphs at 6%, cyan circuit traces |
| `pattern-math-dark.svg` | Section 7, UN SDGs (light sky) | Royal glyphs at 5%, cyan circuit traces |
| `pattern-grid.svg` | Sections 4 and 8 (light grey) | 48px graph paper, royal lines at 3.5% |

**In Elementor:** Section → Style → Background → Background Type: Classic →
Image → choose the SVG → **Repeat: repeat**, Size: auto. No custom CSS, no HTML
widget. (WordPress blocks SVG uploads by default — either enable SVG uploads, or
ask me and I will export these as PNG tiles instead.)

To dial a texture back, lower the `fill-opacity` / `stroke-opacity` numbers in
the SVG. To remove one, delete the background image from that section.

Sections 3, 5, 6, 10 and 11 are deliberately left plain, so the texture appears
in a rhythm rather than everywhere.

## Sections with no image

Section 5 (Why Be Part of Matheletics) uses three icon tiles drawn in SVG, not
images. Section 10 (Student Engagement Event) is text cards only — if you want a
picture on each of the twelve event cards, say so and I will add the slots.
Section 11 (Contact Us) uses an embedded Google map of the Gomti Nagar Extension
campus, not an image file.
