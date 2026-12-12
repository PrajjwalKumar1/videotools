# ChatGPT ko dene ke liye — Templates tab

Poora folder ChatGPT ko de dijiye. Pehla kaam: **`01-prompt/PROMPT-template-tool.md`
padhna** — wahi asli brief hai, baaki sab uska support hai.

## Padhne ka order

| # | Folder | Kya hai | Kyun |
|---|---|---|---|
| 1 | `01-prompt/` | **PROMPT-template-tool.md** | Asli brief: tab kya karega, kaunse page types, har block ka exact markup |
| 2 | `01-prompt/` | HTML-BRIEF-for-Elementor-converter.md | Chhota version — sirf wo rules jinpar HTML kharaa utarna chahiye |
| 3 | `02-converter/` | **converter.js** | Jo tool is HTML ko padhega. Saare rules isi code se aaye hain — shaq ho to yahi dekhna |
| 4 | `02-converter/` | CLAUDE.md | Project ke rules: Elementor Free only, koi nayi dependency nahi, offline |
| 5 | `03-working-tool/` | **template-tool.html** | **Chalta hua implementation** — ye kaam already karta hai |
| 6 | `04-reference-html/` | 41 asli pages | Teen events ke bane hue pages — layouts inhi se uthane hain |

## Sabse zaroori baat

`03-working-tool/template-tool.html` **pehle se chalta hai**. Browser me khol kar
dekh lijiye. Usme ye sab hai:

- 7 page types ke presets
- 14 block types, har ek ka renderer
- 3 palettes (CONCORD / Matheletics / SAM) + custom
- 9-point self-check
- Generate / Copy / Download / Preview

Isko **zero se dobara mat likhwaiye**. ChatGPT ka kaam hai ise app ke chauthe tab me
dhalna — `index.html` me nav item + panel, aur engine `templates.js` me, bilkul waise
hi jaise `converter.js`, `images.js`, `palette.js` alag files me hain.

> **Purane teen tabs ko mat chhedna.** Wo theek chal rahe hain.

## Reference pages — kya dekhna hai kisme

Teeno events ek hi skeleton par bane hain; sirf palette aur content badalte hain.

| Page type | Sabse saaf reference |
|---|---|
| Home | `sam/code.html`, `matheletics/code.html`, `concord/code.html` |
| Event Concept | `matheletics/event-concept.html`, `sam/event-concept.html` |
| Host Campus / Organisers | `matheletics/host-campus.html`, `sam/organisers.html` |
| General Guidelines / Rules | `sam/general-guidelines.html`, `matheletics/rules-and-regulations-matheletics-elementor.html` |
| Message page | `sam/message-head-qaid.html`, `matheletics/message-head-qaid-matheletics.html` |
| Schedule | `sam/schedule.html`, `matheletics/schedule-matheletics-2026.html` |
| Event Detail | `sam/event-sam-melody-maestro.html`, `matheletics/event-mystery-matrix.html` |

`sam/_base-template.html` sirf shell hai (header + footer + styles), content nahi.

`sam/PALETTE.md` me likha hai ki SAM ki palette banner ke pixels se kaise nikali gayi —
agle event me bhi yahi tareeka chalega.

`sam/images/pattern-*.svg` texture tiles hain. Section par background image ki tarah
lagte hain, `repeat`. Elementor me Section &rarr; Style &rarr; Background &rarr; Image.

## Teen cheezein jo har generated page me honi hi chahiye

1. **Convert hona chahiye.** Har page type ka ek sample `Converter.convert()` se
   guzaar kar dekhna: `PRO = 0`, khaali text widget = 0, duplicate id = 0.
2. **Column proportions sahi hon.** Messages 40/60, editorial 33/67, message page
   25/75, icon cards 20&times;5, event cards 33/33/33 — 50/50 par mat girne dena.
3. **Content kabhi na badle.** Jo copy di gayi hai wo character-for-character waisi hi:
   wording, CAPS, punctuation, dash, apostrophe. Typo lage to alag se batana, page par
   theek mat karna.
