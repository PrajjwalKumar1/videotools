# HTML brief — writing pages that convert to Elementor

Written for: whoever writes the HTML (developer, or Codex).

Hand this file over with the task. The pages go through an HTML → Elementor
converter that reads **flat CSS only**. Markup that ignores these rules still
looks right in a browser but imports into Elementor stripped of its design.

---

## The one-line version

Put all CSS in one `<style>` block using **flat selectors** — a single tag or a
single class, nothing else — no descendant, `>`, `:hover`, `:nth-child` or
`@media`; and give any box that has a background, border or shadow **exactly
one** text element inside it, or make it the direct child of a
`display:grid` / `display:flex` parent.

---

## Paste this into Codex

```
HTML ko ek HTML-to-Elementor converter se guzarna hai. Converter sirf flat CSS
padhta hai, isliye in rules ko follow karo — warna design import par gayab ho
jaata hai.

CSS SELECTORS
1. Saara CSS ek <style> block me. Selector sirf ek tag (h2) ya ek class
   (.card) ho sakta hai.
2. Ye bilkul mat likho — inka rule poora discard ho jaata hai:
   descendant (.card p), child (.a > .b), chained (.a.b),
   pseudo (:hover, :first-child, :last-child, :nth-child, ::before),
   attribute ([data-x]), universal (*).
   Comma-group chalega, par har part flat hona chahiye.
   BAD   .category-list li { background:#eee }
   GOOD  .category-card   { background:#eee }   <li class="category-card">
3. @media ka poora block strip ho jaata hai. Responsive ke liye Tailwind
   prefixes use karo (sm: md: lg: xl:) — converter unhe breakpoint-wise padhta hai.

PAINTED BOXES (sabse important)
4. Jis div par background / border / border-radius / box-shadow hai, usme
   ya to exactly EK text element ho, ya wo div kisi
   display:grid / display:flex parent ka direct child ho.
   Ek box jisme 2+ children hain aur jo grid cell nahi hai — uska
   background aur border import par gayab ho jayega.
   BAD   <div class="fee-panel"><p>Label</p><p>Amount</p></div>
   GOOD  <div class="fee-row"><div class="fee-panel"><p>Label</p><p>Amount</p></div></div>
         .fee-row{display:grid;grid-template-columns:1fr}

5. Khaali decorative div (<div class="bar"></div>) drop ho jaata hai.
   Accent bar parent par border-left/border-top se banao.
   Icon tile tabhi aayega jab uske andar <svg> ho.

6. <ul> / <ol> / <li> styled cards ke liye kabhi mat use karo. Converter
   poori list ko ek plain bullet list bana deta hai aur har <li> ki class
   phenk deta hai — chahe class flat hi kyun na ho.
   BAD   <ul class="cards"><li class="card">…</li></ul>
   GOOD  <div class="cards grid grid-cols-2"><div class="card"><p>…</p></div></div>
   Sirf aisi jagah list rakho jahan plain bullet list hi chahiye.

VALUES
7. Length sirf px / rem / em / % me. clamp(), vw, calc() null ho jaate hain.
   Font sizes plain px me do.
8. Har colour explicit hex me, Tailwind token ya flat class me.

STRUCTURE
9. Har top-level <section> ke upar comment: <!-- SECTION 3: Registration -->
   Converter isse section ka naam aur number leta hai.
10. Ek hi class system use karo — unused/dead CSS mat chhodo.
11. Elementor Free target hai: koi custom CSS, koi HTML widget nahi. Jo sirf
    CSS se ho sakta hai (hover lift, transition, ::before) wo waise bhi
    import nahi hoga — mat likho.

FONTS (CMS brand sheet)
12. Lora Bold = main headlines, Open Sans Bold = titles/names/buttons,
    Carlito = body copy.

CONTENT
13. Jo copy di gayi hai wo character-for-character waisi hi — wording, CAPS,
    punctuation, dash, apostrophe. Typo lage to alag se batao, page par
    theek mat karo. Koi extra heading/caption/tagline add nahi karni.
```

---

## Why each rule exists

The converter's `readStyles()` throws away any selector containing
`:` `>` `[` `]` `+` `~` `*` or a **space**:

```js
if (!s || /[:>\[\]+~*\s]/.test(s)) return;
```

Comma groups are split first, so `h2, .title` keeps both, but `.card p, .card h3`
keeps neither.

Box styling travels onto a widget only when the wrapper produced exactly one
widget:

```js
// converter.js
if (out.length === 1 && !boxUsed.has(el)) { applyBoxStyle(out[0], el); }
```

Otherwise the box must be a column in a row — a direct child of a grid or flex
container — because card styling lands on the Elementor column.

Lengths go through `cssLen()`, which matches `px`, `rem`, `em` and `%` only;
`clamp()`, `vw` and `calc()` return `null` and the value is dropped.

`@media` and `@keyframes` are removed wholesale by `stripAtRules()` before any
selector is read.

---

## Worked example — the same page, two outcomes

Both of these are in the same stylesheet on the same page. One survived the
import, one did not.

| Markup | Children | Result in Elementor |
|---|---|---|
| `<div class="form-item"><span>…</span></div>` | 1 | White card + blue border imported |
| `<div class="fee-panel"><p>…</p><p>…</p></div>` | 2 | Navy background gone |

Same flat class, same stylesheet. The only difference is the child count.

---

## Reference pages

`code.html`, `event-concept.html` and `host-campus.html` in this folder are
written to these rules and convert as-is. Use them as the pattern.
