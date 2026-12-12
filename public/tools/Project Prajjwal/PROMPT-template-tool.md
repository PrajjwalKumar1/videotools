# Prompt — Templates tool (content se converter-ready HTML)

Ye poora text copy karke ChatGPT ko de dijiye, **saath me ye HTML files attach kar
dijiye** (yahi reference hain, inhi se patterns uthane hain):

```
E:\Prajjwal\Events\Concord\Website\stitch_concord_2026_website_landing_page\
    code.html, event-concept.html, host-campus.html,
    message-founder-director.html, message-managing-director.html,
    message-head-qaid.html, message-convenor.html,
    rules-and-regulations.html, schedule.html

E:\Prajjwal\Events\Matheletics\Website\
    code.html, event-concept.html, host-campus.html,
    schedule-matheletics-2026.html, rules-and-regulations-matheletics-elementor.html,
    message-*.html (6 files), dr-jagdish-gandhi-biography-matheletics.html

E:\Prajjwal\Events\SAM\Website\
    code.html, event-concept.html, organisers.html, general-guidelines.html,
    message-*.html (4 files), schedule.html, event-sam-melody-maestro.html
```

Aur ye do files bhi:

```
E:\Prajjwal\Project Prajjwal\CLAUDE.md          (project ke rules)
E:\Prajjwal\Project Prajjwal\converter.js       (jo tool in pages ko padhega)
```

---

## Kaam kya hai

Mere offline single-page app me abhi teen tools hain — **Stitch → Elementor**,
**Images**, aur **Palette**. Ab chautha tab chahiye: **Templates**.

Ye tab ek **deterministic HTML generator** hai. Koi AI call nahi, koi server nahi,
koi nayi dependency nahi — app `index.html` browser me khulta hai, na build step hai
na package manager. Naya engine `templates.js` me jayega, `converter.js` / `images.js`
/ `palette.js` ki tarah.

### Flow

1. Mai **page type** chunta hoon (dropdown): Home / Event Concept / Host Campus /
   General Guidelines / Message / Schedule / Event Detail
2. Mai **palette** chunta hoon (CONCORD / Matheletics / SAM / Custom — 7 hex fields)
3. Mai us page type ke **fields bharta hoon** (headings, paragraphs, cards, rows…)
4. Tab ek **poori standalone HTML file** banata hai
5. Mai wo HTML **Convert tab** me paste karta hoon aur Elementor JSON nikal leta hoon

Yaani is tab ka output seedha Convert tab ka input hai. Dono tabs ek hi app me hain,
to ek "Send to Converter" button bhi rakh dena jo output ko Convert tab ke textarea me
daal de.

---

## Sabse zaroori — generated HTML in rules ko todh nahi sakta

`converter.js` ki apni limits hain. Generator ko **hamesha** aisa HTML nikaalna hai jo
in rules par khara utre. Ye negotiable nahi hain — inme se koi bhi toota to design
Elementor me import hote hi gayab ho jayega.

### 1. CSS selectors — sirf flat

`readStyles()` me ye line hai:

```js
if (!s || /[:>\[\]+~*\s]/.test(s)) return;
```

Selector me `:` `>` `[` `]` `+` `~` `*` **ya space** aaya — poora rule discard.
Comma-group pehle split hota hai, phir har part alag judge hota hai.

- ✅ `.card { }` , `h2 { }` , `.a, .b { }`
- ❌ `.card p { }` , `.a > .b { }` , `.a.b { }` , `:hover` , `:first-child` ,
  `:nth-child` , `::before` , `[data-x]`

Class name bhi `^[A-Za-z0-9_-]+$` hona chahiye.

### 2. `@media` poora strip ho jaata hai

`stripAtRules()` selector padhne se pehle hi `@media` aur `@keyframes` nikaal deta hai.
Responsive sirf **Tailwind prefixes** se — `sm: md: lg: xl: 2xl:`. Browser ke liye
`@media` likhna ho to likh do, par uspar koi design mat tango.

### 3. Painted box — ya ek child, ya grid cell

```js
// converter.js
if (out.length === 1 && !boxUsed.has(el)) { applyBoxStyle(out[0], el); }
```

Jis div par `background` / `border` / `border-radius` / `box-shadow` hai, usme:

- ya to **exactly ek** block child ho (ek `<p>`, ek `<span>`), **ya**
- wo div kisi `display:grid` / `display:flex` parent ka **direct child** ho, aur us
  parent me **do ya zyada** cells hon

Ek-track grid (`grid-cols-1`) row nahi banti. Do children wala painted div jo grid cell
nahi hai — uska background gir jayega.

### 4. `<ul>` / `<li>` kabhi styled cards ke liye nahi

`listWidget()` har `<li>` ko **bare `<li>`** me rebuild karta hai — class, id,
attribute sab phenk deta hai — aur poori list ek plain text widget ban jaati hai.

- ✅ `<div class="cards grid grid-cols-3"><div class="card"><p>…</p></div></div>`
- ❌ `<ul class="cards"><li class="card">…</li></ul>`

List sirf wahan jahan plain bullet list hi chahiye (jaise footer ke links).

### 5. `<table>` ka koi reader nahi

Schedule jaisi cheezein div grid se banani hain. Pattern neeche Schedule section me hai.

### 6. Inline `style=` text ke andar survive nahi karta

`inlineHtml()` me `<span>` khol diya jaata hai aur uska `style` phenk diya jaata hai.
Text / heading widget ke andar sirf ye bachte hain, wo bhi **bina attributes ke**:

```js
const KEEP = { STRONG:'strong', B:'strong', EM:'em', I:'em', U:'u',
               SUP:'sup', SUB:'sub', BR:'br', A:'a' };
```

Sirf `<a>` apna colour le jaata hai (uske liye `linkStyle()` alag se likha hai).

**Natija: do-rang wali heading nahi ban sakti.** Isliye:

> Heading hamesha **ek hi colour** ki. Accent colour heading ke **upar wali eyebrow
> line** me daalo — wo apna alag widget hai, to apna colour rakhti hai.

### 7. `clamp()` / `vw` / `calc()` null ho jaate hain

`cssLen()` sirf `px`, `rem`, `em`, `%` padhta hai. Font size plain `px` me.

### 8. Class me `sticky` / `fixed` → poora element skip

```js
if (cls.indexOf('fixed') > -1 || cls.indexOf('sticky') > -1) return true;
```

Page header par chal jayega (Free mode header waise bhi skip karta hai), **par kisi aur
element par nahi**. `lg:sticky lg:top-28` lagaya to wo heading gayab.

### 9. CSS tracks aur Tailwind `col-span` ek saath nahi

Agar markup me `grid grid-cols-12` + `lg:col-span-4` hai, to stylesheet me us container
par `grid-template-columns` **mat likho**. Do CSS tracks ke against `span 4` har cell ko
apni row me dhakel deta hai. Layout Tailwind chalayega, CSS sirf paint karegi.

### 10. Border — ek colour, uniform width

Elementor ke column ka border ek hi colour leta hai, aur per-side width stylesheet se
nahi aati. To `border:1px solid #ACCENT` likho — grey frame + coloured top edge wala
combo import par bikhar jayega.

### 11. Dark band hamesha `<section>` par

`fixContrast()` widget ka apna `_background_color` padhta hi nahi (wo
`background_background` dhoondhta hai). Isliye navy **widget** par light text hamesha
dark flip ho kar invisible ho jaata hai. Dark background hamesha `<section>` par lagao —
section par lagane se white text bach jaata hai.

### 12. Khaali decorative div drop ho jaata hai

`<div class="bar"></div>` gayab. Accent bar parent par `border-left` se banao.
Icon tile tabhi aayega jab uske andar `<svg>` ho.

### 13. Har top-level section ke upar comment

```html
<!-- SECTION 3: Registration -->
```

`findBlocks()` isse section ka naam aur number uthata hai.

---

## Design system — ye har page par same rehta hai

Teeno events (CONCORD, Matheletics, SAM) ek hi skeleton par bane hain. Generator ko
yahi reproduce karna hai, sirf palette aur content badalta hai.

### Container aur rhythm

| Cheez | Value |
|---|---|
| Container | `max-w-[1440px] w-full mx-auto px-5 lg:px-6` |
| Body | `w-full max-w-[1920px] mx-auto overflow-x-hidden bg-white` |
| Section padding | `py-14 md:py-20 lg:py-[88px]` |
| Page title bar padding | `py-12 md:py-16 lg:py-[72px]` |
| Schedule day padding | `py-14 md:py-20 lg:py-[80px]` |
| Grid gap | `gap-10 lg:gap-14` (editorial) · `gap-5 lg:gap-6` (cards) |

### Typography — CMS brand sheet, kabhi nahi badalta

```css
body { font-family:'Carlito',sans-serif; color:#2B3445; background:#FFFFFF; margin:0; padding:0; -webkit-font-smoothing:antialiased }
html { scroll-behavior:smooth; scroll-padding-top:96px }
.heading-lora { font-family:'Lora',serif }
.title-sans   { font-family:'Open Sans',sans-serif }
nav a, nav button, .btn-royal, .btn-accent { font-family:'Open Sans',sans-serif }
.body-copy { font-size:18px; line-height:1.75 }
.lead-copy { font-size:21px; line-height:1.65 }
.figure-hi      { color:var(--royal);  font-weight:700 }
.figure-hi-dark { color:var(--accent); font-weight:700 }
.lead-in        { font-family:'Open Sans',sans-serif; font-weight:700; color:var(--deepnavy) }
```

Google Fonts link:

```html
<link href="https://fonts.googleapis.com/css2?family=Lora:ital,wght@0,400;0,600;0,700;1,400;1,700&family=Open+Sans:ital,wght@0,400;0,600;0,700;1,400&family=Carlito:ital,wght@0,400;0,700;1,400;1,700&display=swap" rel="stylesheet">
```

(`var(--x)` sirf samjhane ke liye likha hai — generator asli hex likhe, CSS variables
nahi, kyunki converter unhe resolve nahi karta.)

### Palette roles

Saat roles, har event me wahi, sirf hex badalte hain:

| Role | CONCORD | Matheletics | SAM |
|---|---|---|---|
| `deepnavy` | `#08285A` | `#0A1A3C` | `#07194B` |
| `royal` | `#0B57A8` | `#0B5FA8` | `#13437E` |
| accent | `#4FA8E8` skyblue | `#38B6F0` skyblue | `#2FE3FD` cyan |
| light band 1 | `#DCEEFB` lightsky | `#E4F1FB` lightsky | `#E4F7FD` lightsky |
| secondary | `#C9AE86` beige | `#9AA5B1` grey | `#F2B50A` gold |
| light band 2 | `#F4ECDD` lightbeige | `#EEF1F5` lightgrey | `#EEF1F5` lightgrey |
| `neutraltext` | `#2B3445` | `#2B3445` | `#2B3445` |

Ye `tailwind.config` ke `theme.extend.colors` me jaate hain. Button text ke liye koi bhi
accent use karne se pehle contrast check karna — white text ke liye 4.5:1 chahiye.
(SAM me cyan button fill nahi ban sakta, isliye `royal` primary hai.)

### Band rhythm

Sections ka background rotate hota hai, do same background kabhi lagataar nahi:

```
navy (title bar) → white → light band 1 → white → light band 2 → navy → white → navy (footer)
```

### Accent rules (chhoti lakeerein)

| Kahan | Class |
|---|---|
| Page title bar ke h1 ke neeche | `w-24 h-1 bg-{accent} rounded-full mt-5` |
| Section heading ke neeche | `w-20 h-1 bg-royal rounded-full mt-5` |
| Opening section ke sabse upar | `w-16 h-1 bg-royal rounded-full mb-8` |

---

## Reusable blocks — har page me jaate hain

### Page title bar

```html
<!-- SECTION 1: Page Title -->
<section class="w-full bg-deepnavy relative overflow-hidden" style="background-image:url('images/pattern-light.svg');background-repeat:repeat">
<div aria-hidden="true" class="absolute -right-24 -top-24 w-[420px] h-[420px] rounded-full bg-royal/30 blur-2xl"></div>
<div aria-hidden="true" class="absolute inset-x-0 bottom-0 h-1 bg-{accent}"></div>
<div class="relative max-w-[1440px] w-full mx-auto px-5 lg:px-6 py-12 md:py-16 lg:py-[72px]">
<h1 class="heading-lora text-3xl sm:text-4xl lg:text-5xl font-bold text-white tracking-wide">{PAGE TITLE}</h1>
<div class="w-24 h-1 bg-{accent} rounded-full mt-5"></div>
</div>
</section>
```

### Editorial two-column (sabse zyada use hone wala pattern)

```html
<section class="w-full bg-white py-14 md:py-20 lg:py-[88px]">
<div class="max-w-[1440px] w-full mx-auto px-5 lg:px-6">
<div class="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
<div class="lg:col-span-4">
<h2 class="heading-lora text-2xl sm:text-3xl lg:text-[40px] font-bold text-deepnavy leading-tight">{HEADING}</h2>
<div class="w-20 h-1 bg-royal rounded-full mt-5"></div>
</div>
<div class="lg:col-span-8 space-y-6 max-w-[860px]">
<p class="lead-copy text-deepnavy">{FIRST PARAGRAPH}</p>
<p class="body-copy text-neutraltext">{PARAGRAPH}</p>
</div>
</div>
</div>
</section>
```

### Dark navy band (page par ek hi baar)

Wahi editorial grid, par:
- section: `bg-deepnavy relative overflow-hidden`
- glow: `<div aria-hidden="true" class="absolute -left-32 -bottom-32 w-[460px] h-[460px] rounded-full bg-royal/25 blur-2xl"></div>`
- inner container par `relative`
- heading `text-white`, rule `bg-{accent}`, paragraphs `body-copy text-gray-200`

### Numbered cards

```html
<div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5 lg:gap-6 items-stretch">
<div class="bg-white rounded border border-{accent}/50 shadow-sm hover:shadow-md transition-shadow p-6 lg:p-7 flex flex-col">
<span class="heading-lora text-royal/25 text-4xl font-bold leading-none mb-4">01</span>
<h3 class="title-sans font-bold text-deepnavy text-lg mb-2">{CARD TITLE}</h3>
<p class="text-[17px] leading-relaxed text-neutraltext">{CARD BODY}</p>
</div>
</div>
```

### Icon cards (home page)

```html
<div class="bg-lightsky p-6 lg:p-7 rounded border border-{accent}/40 flex flex-col justify-start h-full text-left shadow-sm hover:shadow-md transition-shadow">
<div class="w-12 h-12 rounded bg-royal flex items-center justify-center text-white mb-5 flex-shrink-0 shadow-sm">
<svg class="w-6 h-6" fill="currentColor" viewBox="0 0 24 24"><path d="{MATERIAL ICON PATH}"></path></svg>
</div>
<h4 class="title-sans font-bold text-deepnavy text-lg lg:text-xl mb-3">{TITLE}</h4>
<p class="text-[16px] leading-relaxed text-neutraltext">{BODY}</p>
</div>
```

Icon ek Material-style single `<path>` ho. Converter ise Icon widget banata hai (glyph
Font Awesome se manually chunna padta hai, par tile ka colour, size aur padding aa jaate
hain).

### Ruled rows (lambi lists ke liye, cards ki jagah)

```html
<p class="body-copy text-neutraltext border-b border-gray-200 pb-5 mb-5">{LINE}</p>
```
Aakhri line par border/margin nahi.

### Closing callout

```html
<div class="bg-white rounded border-l-4 border-royal shadow-sm p-7 lg:p-9 max-w-[1100px]">
<p class="body-copy text-neutraltext">{TEXT}</p>
</div>
```

### Pull-quote (message pages)

```html
<figure class="m-0 mb-4 bg-lightsky border-l-4 border-{accent} p-6 lg:p-7">
<blockquote class="heading-lora text-xl sm:text-2xl lg:text-[26px] italic leading-relaxed text-deepnavy m-0">{QUOTE}</blockquote>
</figure>
<p class="title-sans text-royal font-semibold text-[15px] mb-8">— {ATTRIBUTION}</p>
```

Attribution box ke **bahar** — box ke andar do children ho jaate to background gir jaata.

### Buttons

```css
.btn-royal { background-color:{royal}; color:#FFFFFF; font-weight:600; font-size:16px;
  padding:14px 32px; border-radius:3px; display:inline-flex; align-items:center;
  justify-content:center; text-decoration:none; transition:background-color .2s ease }
.btn-royal:hover { background-color:{deepnavy} }
.btn-accent { background-color:{secondary}; color:{deepnavy}; /* baaki same */ }
```

---

## Page types — har type ka section recipe

Dropdown me ye saat. Har type ke liye tab alag form fields dikhaye.

### 1. Home page

| # | Section | Layout | Band |
|---|---|---|---|
| 1 | Header | logo + nav + hamburger (`xl` se neeche) | white |
| 2 | Hero | poster left + image carousel right, `border-y-4 border-royal`, `h-[380px] sm:h-[520px] lg:h-[680px]` | — |
| 3 | MD / Manager message | 40/60, square portrait `max-w-[380px] lg:max-w-[500px] aspect-square` | light band 1 |
| 4 | About the event | 50/50, text left photo right (`order-2 lg:order-1` / `order-1 lg:order-2`) | light band 2 |
| 5 | Why participate | centred heading + intro, icon cards row, centred closing | white |
| 6 | Two buttons | `flex flex-col sm:flex-row justify-center gap-4 sm:gap-8`, `sm:min-w-[280px] h-[52px]` | white |
| 7 | UN SDGs | centred heading + rule, artwork card, 4 cards | light band 1 |
| 8 | Our Inspiration | centred heading + rule, cut-out PNG left + text right | light band 2 |
| 9 | Convenor message | 40/60 | white |
| 10 | Events | category heading (`border-l-4 border-{accent} pl-4`) + cards 3-up | light band 1 |
| 11 | Contact | 50/50 | light band 2 |
| 12 | Footer | 2 columns — logo + about para / Important Links 2-across | navy |

Hero carousel ka CSS + JS teeno events me byte-for-byte same hai — `code.html` se
copy karna (`.hero-slide`, `.hero-arrow`, `.hero-dot`, 4500ms autoplay, hover par pause,
arrows, dots, keyboard, touch swipe).

**Fields:** event name, tagline, dates, venue, hero images, message person (naam/role/
portrait/paragraphs), about paragraphs, 3–5 why-cards, SDG items, inspiration text,
convenor(s), event cards (naam + ek line + Read More), contact details, footer para.

### 2. Event Concept

1. Title bar
2. Opening — `w-16 h-1` rule, editorial 4/8, pehla paragraph `lead-copy`, do square
   photos (`aspect-square border-4 border-white shadow-xl`) neeche
3. Vision — **navy band**, editorial 4/8
4. Objectives — numbered cards `01`–`06`, heading ke saath right par
   `{EVENT} aims to:` (`flex flex-col lg:flex-row lg:items-end lg:justify-between`)
5. (optional) References block ya closing callout

**Fields:** page title, section 1 heading + paragraphs (+ highlight figures), vision
heading + paragraphs, objectives list (title + body), references.

### 3. Host Campus / Organisers

1. Title bar
2. Opening — `w-16 h-1` rule, 6/6 standfirst (`lead-copy` left, `body-copy` right)
3. Portraits — light band, 2-up, `aspect-[3/4] border-4 border-white` + name card
   (`border-t-4 border-royal pt-4`)
4. Achievements / Excellence — numbered ya ruled rows
5. Closing statement — **navy band**, ek badi line

### 4. General Guidelines / Rules & Regulations

Har numbered section ek editorial 4/8:

- Rail me: `<span class="heading-lora text-royal/25 text-4xl font-bold leading-none block mb-3">01</span>`
  phir heading phir `w-20 h-1` rule
- Body me ruled rows; jahan sub-list hai wahan 2-up ya 3-up cards
- Band har section par alternate
- Aakhir me coordinators — campus heading (`border-l-4`) + contact cards

### 5. Message page

1. Title bar
2. `bg-{light band 2}` section, `grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-11 items-start`
   - `lg:col-span-3` → `bg-lightsky p-6 lg:p-7` panel:
     portrait `aspect-[3/4] max-w-[260px] mx-auto border-4 border-white shadow-xl`,
     neeche naam `border-l-4 border-royal pl-4 pb-2`, role lines `border-l-4 border-royal pl-4 py-1`
   - `lg:col-span-9` → `bg-white p-7 lg:p-10 border border-gray-200 max-w-[1000px]`:
     pull-quote + attribution + `body-copy text-neutraltext mb-7` paragraphs,
     aakhiri line chahe to `bg-lightsky border-l-4 border-royal` callout me

Do convenors wale page par left rail me do portraits stack ho jaate hain.

### 6. Schedule

Title bar, phir **har din ek section**: 4/8 grid — left rail me din ka heading
(`heading-lora text-xl sm:text-2xl lg:text-[32px]`) + `w-20 h-1` rule, right me grid:

```html
<div class="sched">
<div class="sched-head grid grid-cols-12">
<div class="sched-head-cell col-span-4"><p class="sched-head-text">TIME</p></div>
<div class="sched-head-cell col-span-8"><p class="sched-head-text">ACTIVITY</p></div>
</div>
<div class="sched-row grid grid-cols-1 sm:grid-cols-12">
<div class="sched-time sched-time-{kind} sm:col-span-4"><p class="sched-time-text">{TIME}</p></div>
<div class="sched-act sm:col-span-8"><p class="sched-act-text">{ACTIVITY}</p><p class="sched-venue-text">{VENUE}</p></div>
</div>
</div>
```

```css
.sched{width:100%;background-color:#FFFFFF;border:1px solid #C3D2E2}
.sched-head{background-color:{deepnavy}}
.sched-head-cell{padding:14px 20px}
.sched-head-text{font-family:'Open Sans',sans-serif;font-size:11.5px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#FFFFFF;margin:0}
.sched-row{border-bottom:1px solid #D8E1EC}
.sched-time{padding:14px 20px;border-left:3px solid transparent}
.sched-time-a{border-left:3px solid {royal}}
.sched-time-b{border-left:3px solid {accent}}
.sched-time-meal{border-left:3px solid {secondary}}
.sched-time-text{font-family:'Open Sans',sans-serif;font-size:16.5px;font-weight:600;line-height:1.6;color:{royal};margin:0}
.sched-act{padding:14px 20px;border-left:1px solid #D8E1EC}
.sched-act-text{font-family:'Carlito',sans-serif;font-size:16.5px;line-height:1.6;color:#2B3445;margin:0}
.sched-venue-text{font-family:'Carlito',sans-serif;font-size:15px;line-height:1.5;color:#5A6B82;margin:4px 0 0}
@media(max-width:639px){.sched-head{display:none}.sched-act{border-left:0;padding-top:0}.sched-time{padding-bottom:3px}.sched-time-text{font-size:13.5px}}
```

Row kind se left accent ka colour aata hai (meal / sport / art / music…).
**Dhyan:** `.sched-head` aur `.sched-row` par CSS me `grid-template-columns` mat likhna —
Tailwind `grid-cols-12` + `col-span-4/8` hi layout chalayenge (rule 9).

### 7. Event Detail page

1. Title bar
2. Opening — `w-16 h-1` rule, 6/6 (strapline `lead-copy` left, intro `body-copy` right),
   do square photos
3. Event Details — 3 cards (Category / Theme / Team Size)
4. Rules and Guidelines — editorial 4/8, ruled rows
5. Evaluation Criteria — numbered cards + ek "Total" card (`border-l-4 border-royal`)
6. Closing — **navy band**, editorial 4/8, aakhiri line `heading-lora text-xl lg:text-2xl font-bold text-{accent}`

---

## Output

- Ek **standalone HTML file**: doctype, `<head>` (meta, Google Fonts, Tailwind CDN,
  `tailwind.config`, `<style>`), header, sections, footer
- UTF-8, **BOM ke bina**
- `<title>` = `{Page Title} | {Event Name} | CMS Lucknow`
- Saare images `src="images/..."` placeholder, `alt=""` khaali (words user denge)
- Jo links abhi nahi bane unpar `<!-- TODO: point at … -->` comment
- Download button + "Send to Converter" button

### Generate karne ke baad khud check karo

Generator ek **self-check** chalaye aur output ke upar result dikhaye:

1. Koi bhi `<style>` selector me space / combinator / pseudo? → **fail**
2. Koi `<ul>` ya `<li>` footer ke links ke alawa? → **fail**
3. Koi `clamp(` / `vw` / `calc(`? → **fail**
4. Kisi class me `sticky` / `fixed` (page header ke alawa)? → **fail**
5. Painted div jisme 2+ children hain aur jo grid cell nahi hai? → **fail**
6. Khaali `<div></div>` jisme na text na svg? → **fail**
7. Ek hi container par CSS `grid-template-columns` + Tailwind `col-span-*`? → **fail**
8. Har top-level `<section>` ke upar `<!-- SECTION n: … -->`? → nahi to **warn**
9. 390px par horizontal overflow? → **warn**

---

## Testing

`tests/regression.html` me naye checks add karna, aur har page type ka ek sample
generate karke `Converter.convert()` se guzaarna. Har sample par ye hone chahiye:

- `PRO = 0` (koi Pro widget nahi)
- khaali text widget = 0
- duplicate id = 0
- cards ke column par `background_color` aur `border_color` aaye
- column widths 50/50 na hon jahan 33/67 ya 25/75 hona chahiye

Headless se chalane ka tareeka `CLAUDE.md` me likha hai.

---

## Jo mat karna

- Koi nayi dependency mat laana (CDN par sirf JSZip hai, disk par sirf pdf.js)
- Purane teen tabs ko mat todna
- Elementor Pro widget mat emit karna
- Custom CSS ya HTML widget par bharosa mat karna (mera WordPress multisite hai,
  `unfiltered_html` nahi hai)
- Content kabhi mat badalna — jo copy di gayi hai wo character-for-character waisi hi,
  wording, CAPS, punctuation, dash, apostrophe sab. Typo lage to alag se batana,
  page par theek mat karna.
