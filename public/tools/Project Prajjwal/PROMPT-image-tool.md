# Prompt — Images tool add karna

Ye poora text copy karke `E:\Prajjwal\Project Prajjwal` wale Claude session me paste kar dijiye.

---

Is app me ek naya page add karna hai. Abhi app me sirf ek cheez hai — Stitch HTML ko
Elementor templates me badalne wala converter. Ab isme ek **Images** tool bhi chahiye.

## Pehle ye karo

`CLAUDE.md` padh lo — usme project ke rules hain (Elementor Free only, no build step,
Hinglish me reply, etc). Phir `index.html`, `converter.js` aur `styles.css` dekh lo
taaki existing structure aur design tokens samajh aa jayein.

## Navigation

Upar header me ek simple do-tab wala nav chahiye:

```
[ Stitch → Elementor ]   [ Images ]
```

- Default tab wahi rahe jo abhi hai (converter) — mera purana workflow na toote
- Tab switch bina page reload ke ho (dono panels ek hi `index.html` me, ya do alag
  HTML files jo `styles.css` share karein — jo tumhe saaf lage)
- Mobile par bhi dono tabs dikhein

## Images tool ko kya karna hai

Local machine se images lo, process karo, aur wapas download do. **Sab kuch browser me,
koi server nahi, koi upload nahi.**

### Input
- File picker se multiple images chunein, **aur** drag-and-drop bhi chale
- JPEG, PNG, WebP, HEIC (HEIC na chale to saaf error dikha dena)
- Ek saath 50+ files handle kar le

### Options (dono checkbox, dono by default ON)

**☑ Resize**
- Preset buttons: `1200` · `1600` (default) · `2000` · `Custom`
- Ye **long edge** ka max hai — portrait ho ya landscape, dono sambhal le
- **Upscale kabhi mat karo** — chhoti image chhoti hi rahe

**☑ Convert to WebP**
- Quality slider: 60–95, default **82**
- Off ho to JPEG me hi output do (quality slider tab bhi lage)

### Yahan dhyan dena — ye zaroori hai

1. **WebP ke liye koi library ya tool mat dhoondhna.** Browser khud karta hai:
   ```js
   canvas.toBlob(blob => { … }, 'image/webp', 0.82)
   ```
   Chrome aur Edge dono support karte hain. Page load par ek baar check kar lena ki
   support hai ya nahi, aur na ho to WebP checkbox disable karke ek line me bata dena.

2. **EXIF rotation** — DSLR aur phone ki photos me rotation flag hota hai. Manually EXIF
   parse mat karna, ye use karo:
   ```js
   const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
   ```
   Isse photo apne aap sahi orientation me aa jaati hai.

3. **Quality** — resize karte waqt canvas par
   `ctx.imageSmoothingQuality = 'high'` set karna, warna output kharab dikhega.
   Bahut badi image (6000px) ko seedha 1600 par laane se aliasing aata hai; do-step
   downscale (pehle aadha, phir target) behtar result deta hai.

4. **Memory** — ek saath 50 files × 24 megapixel browser ko mar dega. Ek-ek karke
   process karo, aur har image ke baad `bmp.close()` zaroor call karna.

### Output

Ek table dikhao, har row me:

| Original | Size + dimensions | → | New name | New size + dimensions | Saved % |

- Neeche total: `82.3 MB → 1.66 MB (98% saved)` jaisa
- Har row par **Download** button
- Sabse neeche **Download all as ZIP** — JSZip pehle se app me load hai, wahi use karo
- Ek chhota preview thumbnail bhi har row me ho to accha rahega

### File naming

- Lowercase
- Spaces aur underscores → dash
- Double dash → single dash
- Extension `.webp` ya `.jpg`

`DSC_6924.JPG` → `dsc-6924.webp`
`1 -  7x5 8 copy.jpeg` → `1-7x5-8-copy.webp`

Ek checkbox do: **"Keep original file names"** — kisi ko exact naam chahiye to.

### Progress

Processing ke dauraan ek progress bar ya `3 / 12` counter dikhao. Badi files me 2-3
second lag sakte hain, to user ko pata chalna chahiye ki kuch ho raha hai.

## Design

Jo `styles.css` me tokens hain wahi use karna — `--accent`, `--surface`, `--line`,
`--radius`, aur light/dark dono modes. Naya color scheme mat banana. Converter page aur
Images page dekhne me ek jaise lagne chahiye.

## Jo nahi karna

- Koi npm package, build step, bundler nahi — abhi jaisa hai waisa hi plain HTML/CSS/JS
  rahe, double-click se chale
- JSZip ke alawa koi nayi CDN dependency mat jodna
- Converter ka existing code mat todna
- Koi image kahin upload mat karna — sab browser ke andar

## Aakhir me

`README.md` aur `CLAUDE.md` dono update kar dena — naya tool, uske options, aur ye baat
ki WebP browser se banti hai (taaki agli baar koi fir se tool dhoondhne na lage).

Ban jaye to batana ki test kaise karun.
