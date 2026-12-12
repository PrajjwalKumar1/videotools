# Prompt — Palette tool (brochure PDF se colours)

Ye poora text copy karke `E:\Prajjwal\Project Prajjwal` wale Claude session me paste kar dijiye.

---

App me ek teesra tool add karna hai. Abhi do hain — Stitch→Elementor converter aur Images
tool. Ab **Palette** naam ka ek aur tab chahiye.

## Pehle ye karo

`CLAUDE.md` padh lo (project ke rules), phir `index.html`, `converter.js` aur `styles.css`
dekh lo. Nav me teesra tab add karna hai, purane do tabs bilkul na toote.

## Problem kya hai

Mai CMS ke events ki websites banata hoon. Site ka layout har baar same rehta hai, bas
**colours badalte hain** — har event ka apna brand colour hota hai jo uske brochure me
hota hai.

Abhi mujhe brochure dekh kar manually har colour dhoondhna padta hai, phir socho ki
site ke kis colour ki jagah kaunsa aayega. Ye tool wahi kaam karega.

## Tool kya karega

1. Mai ek **brochure PDF upload** karun
2. Tool usme se colours nikaale
3. Tool bataye ki **site ke har colour ki jagah kaunsa naya colour** aayega
4. Mai ready-to-paste code copy kar lun

## Source palette (jo replace hona hai)

Ye CONCORD site ki palette hai. Ise app me **editable** rakhna — har role ka naam aur
hex ek input field ho, taaki agle event me alag palette bhi daal sakoon. Default ye:

| Role | Hex | Site par kahan |
|---|---|---|
| `deepnavy` | `#08285A` | Page title bar, footer, dark bands |
| `royal` | `#0B57A8` | Buttons, headings ka highlight, links, icons |
| `skyblue` | `#4FA8E8` | Accents, card borders, dark bands par highlight |
| `lightsky` | `#DCEEFB` | Light section background, cards |
| `beige` | `#C9AE86` | Secondary button, footer headings, rules |
| `lightbeige` | `#F4ECDD` | Warm section background |
| `neutraltext` | `#2B3445` | Body text |

## Sabse zaroori rule — lightness band

**Light ka replacement light hi hona chahiye, dark ka dark.** Ye tool ka sabse important
kaam hai. Agar `lightsky` (bahut halka blue, section background) ki jagah koi gehra colour
aa gaya to poori site ka text padhna band ho jayega.

Isko aise karo:

1. Colours ko hex ki jagah **OKLCH** me convert karo. Usme `L` (lightness), `C` (chroma)
   aur `H` (hue) alag-alag milte hain, to lightness ko sambhalte hue hue badalna aasan
   hai. CSS `color-mix` ya koi chhota conversion function likh lo — library mat laao,
   sRGB→OKLab→OKLCH ka maths 40 lines ka hai.

2. **Source palette se hi har role ki target `L` nikaalo — hardcode mat karna.** Jo
   palette fields me hoga, uski apni lightness ladder use karo. Isse alag palette daalne
   par bhi tool sahi kaam karega.

3. Har role ko sirf **usi lightness band ka** extracted colour assign karo (±8 ya ±10 ka
   tolerance theek rahega).

4. **Agar brochure me us band ka koi colour hai hi nahi** — aur aksar nahi hota,
   brochures bold colours use karti hain, halke tints nahi — to **kisi anjaan colour ko
   mat uthana**. Brochure ke primary hue ko lekar **khud us lightness ka version bana
   lo**. Matlab `lightsky` = brochure ke primary blue ka hue + original `lightsky` ki
   `L` aur uske aas-paas ki `C`. Isse palette ek family ki lagti hai, bikhri hui nahi.

5. **Warm/cool bhi preserve karo.** `beige` aur `lightbeige` warm hain (hue ~60-90°).
   Inki jagah warm tone hi aaye — thanda grey ya blue nahi. Agar brochure me koi warm
   colour hai hi nahi, to neutral warm tint bana do, par mujhe UI me saaf bata do ki
   "brochure me warm colour nahi mila, derive kiya hai".

6. **Relative order na toote.** `deepnavy` hamesha `royal` se gehra rahe, `royal` hamesha
   `skyblue` se gehra, `skyblue` hamesha `lightsky` se gehra. Mapping ke baad ek check
   chalao aur order galat ho to lightness adjust kar do.

## Contrast check

Mapping ke baad ye pairs check karo aur UI me pass/fail dikha do:

| Foreground | Background | Chahiye |
|---|---|---|
| White | `deepnavy` | 4.5:1 ya zyada |
| White | `royal` | 4.5:1 ya zyada |
| `deepnavy` | `beige` | 4.5:1 ya zyada |
| `neutraltext` | `lightsky` | 4.5:1 ya zyada |
| `neutraltext` | `lightbeige` | 4.5:1 ya zyada |
| `deepnavy` | White | 4.5:1 ya zyada |

Fail ho to ek **"Fix contrast"** button do jo us colour ki `L` thodi adjust kar ke pass
kara de — hue na badle, sirf lightness. Aur bata do ki kya badla.

## PDF padhna

- **pdf.js** use karo (Mozilla). CDN se load kar lo, ya file download karke folder me
  rakh do taaki offline bhi chale — jo tumhe theek lage, par README me likh dena.
- PDF ke pages canvas par render karo (scale ~1.5 kaafi hai)
- Multi-page PDF ho to **thumbnails dikhao aur mujhe chunne do** ki kaunse page se
  colours lene hain. Default: pehla page.
- Rendered page bada dikhao aur **us par click karke colour pick** karne ka option do
  (eyedropper). Ye sabse kaam ka feature hai jab automatic galat ho.

## Colours nikalna — shor hatana

Brochure me photos hoti hain. Grass, skin tone, sky, shadows — ye sab bhi extract ho
jayenge aur brand colours ke saath mix ho jayenge. Isliye:

- **Quantization** — median-cut ya k-means, ~16 dominant colours nikaalo
- **Near-grey hatao** — bahut kam chroma wale (C < 0.03) colours chhod do, kyunki wo
  photos ke shadows aur paper ka white hote hain
- **Bahut kam frequency wale hatao** — jo 1% se kam area ghere, wo brand colour nahi hai
- **Bahut similar colours merge karo** — jo ek doosre se bahut paas hain (ΔE chhota),
  unko ek hi maan lo
- Nikale hue colours ko **frequency ke hisaab se sorted swatches** me dikhao, har ek par
  hex aur kitne % area me hai

## Manual override — ye zaroori hai

Automatic mapping ~70-80% sahi aayega, 100% kabhi nahi. Isliye har role ke saamne:

- Naya colour ka swatch + hex (editable text field)
- Ek dropdown jisme saare extracted colours hon, taaki mai badal sakoon
- Eyedropper button (PDF preview par click karke pick)
- Ek chhota "reset" jo automatic wala wapas le aaye

Mera badla hua colour bhi **lightness check se guzre** aur warning dikhe agar mai band se
bahar ja raha hoon — par rokna mat, warning kaafi hai.

## Live preview

Mapping ke saath ek chhota preview dikhao jisme site ke asli components naye colours me
dikhein. Itna kaafi hai:

- Deep navy page title bar, usme white heading aur beige rule
- Ek royal button aur ek beige button
- Light sky background par ek white card jisme navy heading aur body text
- Light beige band par ek paragraph

Isse mujhe turant pata chal jayega ki palette chalegi ya nahi.

## Output — 4 cheezein, har ek par copy button

**1. Mapping table**
```
deepnavy    #08285A  →  #1B3A2F
royal       #0B57A8  →  #2E7D5B
...
```

**2. Tailwind config block** (mere HTML pages isi se chalte hain)
```js
colors: {
  royal: '#2E7D5B',
  deepnavy: '#1B3A2F',
  ...
}
```

**3. Find & replace list** — purana hex → naya hex, taaki mai apni HTML files me seedha
replace kar sakoon

**4. PowerShell palette block** — mere Elementor templates ek PowerShell generator se
bante hain jisme variables aise hain:
```powershell
$Royal      = '#0B57A8'
$DeepNavy   = '#08285A'
$SkyBlue    = '#4FA8E8'
$LightSky   = '#DCEEFB'
$Beige      = '#C9AE86'
$BeigeDark  = '#BA9D73'
$LightBeige = '#F4ECDD'
$TextBody   = '#2B3445'
```
Isi shakal me naya block banao. `$BeigeDark` beige ka thoda gehra version hai (button
hover ke liye) — use bhi derive kar dena.

Saath me ek **"Download palette.json"** bhi de do jisme sab kuch ho.

## Jo nahi karna

- Koi npm, build step, bundler nahi — plain HTML/CSS/JS, double-click se chale
- pdf.js ke alawa koi nayi dependency mat jodna
- PDF kahin upload mat karna — sab browser ke andar
- Converter aur Images tabs ka code mat todna
- `styles.css` ke existing tokens hi use karna, naya colour scheme mat banana

## Aakhir me

`README.md` aur `CLAUDE.md` update kar dena — naya tool, lightness-band wala rule, aur
ye ki pdf.js kahan se aa rahi hai.

Ban jaye to batana ki test kaise karun — mai ek asli brochure PDF daal kar dekhunga.
