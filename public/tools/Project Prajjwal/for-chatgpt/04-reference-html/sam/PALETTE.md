# SAM International 2026 — colour palette

Written for: whoever builds or edits the SAM pages.

Every hex below was **sampled from the banner** (`images/sam-banner.jpg`), not
guessed. The method: subsample the image, drop near-greys and dark pixels,
bucket what is left by colour, and take the average of each large bucket. The
background was taken from the dominant dark bucket, the three accents from
targeted scans of the wordmark and the two pills.

## The palette

| Role | Hex | Where it comes from on the banner |
|---|---|---|
| `deepnavy` | **`#07194B`** | the whole background field (49,655 px — the largest cluster by far) |
| `royal` | **`#13437E`** | the mid-blue in the background wash; the one blue dark enough to carry white text |
| `cyan` | **`#2FE3FD`** | the **SAM** wordmark, the tagline, and the date pill (the single biggest ink on the banner, ~32% of all saturated pixels) |
| `pink` | **`#F52987`** | **(SPORTS** |
| `gold` | **`#F2B50A`** | **MUSIC)** and the border of the "Organised by" pill |
| `lightsky` | **`#E4F7FD`** | derived — `cyan` taken up to a page-band lightness |
| `lightgrey` | **`#EEF1F5`** | derived — the neutral second band |
| `neutraltext` | **`#2B3445`** | CMS body-copy ink, unchanged across every event site |

## How the roles are used

- **`deepnavy`** — page title bar, the one dark band per page, the footer.
- **`royal`** — buttons, links, card accents. White on `royal` is **9.8:1**, so
  it is the only blue safe for button text.
- **`cyan`** — the signature colour. Rules, dividers, eyebrow lines, and accents
  **on navy** (11:1 against `deepnavy`). It is too light for white text on it,
  so never use it as a button fill.
- **`pink`** and **`gold`** — second and third accents, for distinguishing the
  three strands (Sports / Arts / Music). `pink` on `deepnavy` is 4.5:1, fine for
  headings and labels, not for long body copy.
- **`lightsky`** / **`lightgrey`** — the two light bands, alternating with white.

## Three strands, three accents

The event is Sports, Arts and Music, and the banner gives each its own colour.
Where a page lists or separates the three, use them in this order:

| Strand | Colour |
|---|---|
| Sports | `pink` `#F52987` |
| Arts | `cyan` `#2FE3FD` |
| Music | `gold` `#F2B50A` |

## Fonts

Unchanged — the CMS branding sheet applies to every event site:

| Role | Font |
|---|---|
| Main headlines | **Lora** Bold |
| Titles, names, card headings, buttons | **Open Sans** Bold |
| Body copy | **Carlito** |

The banner's own display face is not used on the site, exactly as the brochure
face was not used for CONCORD or Matheletics.

## Event details taken from the banner

```
Event      : The 4th SAM INTERNATIONAL
Strands    : (SPORTS ARTS MUSIC)
Tagline    : United with Creativity
Organised  : CMS Asharfabad Campus & CMS Ayodhya Road Campus
Dates      : 20th to 23rd December 2026
Venue      : WUCC, Kanpur Road
```

## Least confident

- **`royal` `#13437E`** is the weakest of the set. The banner has no button, so
  there is no real "primary blue" on it — this is the mid-blue out of the
  background wash, chosen because it is the one that carries white text. If a
  brochure turns up with a proper primary blue, swap this first.
- **`lightsky`** and **`lightgrey`** are derived, not sampled. The banner is all
  dark, so it offers nothing for a light band.

Send the brochure and I will re-sample across its pages; a multi-page document
gives a much better read than one banner.
