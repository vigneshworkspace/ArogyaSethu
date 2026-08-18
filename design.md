# Frosted Care — design system

Style prompt for every new screen in this patient app. Match it exactly; do not introduce colours, fonts, radii or effects that are not listed here.

---

## 1. Voice of the style

Pearl-grey glass. A quiet, almost-white canvas with two barely-there colour clouds behind it; the few blocks that carry real weight float on frosted panels with hairline white rims. Everything else is separated by hairlines and generous space, not by boxes. Type does the hierarchy: one oversized numeral or greeting per screen, everything else small and calm. No drop-shadow cards on flat backgrounds, no coloured headers, no gradients as decoration.

Three rules that keep it coherent:
1. **Glass is earned.** Only 2–4 elements per screen sit on glass — the primary object (appointment, booking card), the primary list block, the floating pill/composer, and the search field. Everything else is bare on the background.
2. **One big thing.** Each screen has exactly one oversized element (a 40px greeting, a 64px metric). Never two competing.
3. **Ink, not colour, for actions.** Primary buttons are near-black. Colour appears only in service tints, the assistant orb, and small status text.

---

## 2. Canvas

```
background: linear-gradient(180deg,#F7F7F9 0%,#F2F2F5 52%,#EDEDF1 100%)
```

Two ambient orbs, absolutely positioned, behind all content (they give the blur something to refract — without them glass reads as flat grey):

```html
<div style="position:absolute;top:90px;left:-90px;width:300px;height:300px;border-radius:50%;
  background:radial-gradient(circle at 40% 40%,rgba(143,123,216,.16),rgba(143,123,216,0) 70%)"></div>
<div style="position:absolute;bottom:60px;right:-100px;width:320px;height:320px;border-radius:50%;
  background:radial-gradient(circle at 40% 40%,rgba(200,168,150,.16),rgba(200,168,150,0) 70%)"></div>
```

Opacity stays at `.16`. Higher and it becomes a candy wash — that was explicitly rejected.

Bottom scrim above any fixed pill/composer:
```
height:140px; background:linear-gradient(180deg,rgba(237,237,241,0),rgba(237,237,241,.72) 55%,rgba(237,237,241,.94) 85%); pointer-events:none
```

Device frame: `390 × 844`, `border-radius:46px`, `overflow:hidden`, `box-shadow:0 40px 80px -30px rgba(30,24,60,.4), 0 0 0 1px rgba(30,24,60,.05)`.

---

## 3. Colour

| Role | Value |
|---|---|
| Ink (headings, primary buttons, user bubble) | `#1D1A28` |
| Body text | `#1D1A28` at 15px, or `#7C7890` for secondary |
| Muted / labels / placeholder | `#8E8AA0` |
| Hairline rule | `rgba(29,26,40,.1)` (`.09` inside glass, `.07` for list rows) |
| Positive status | `#4E9C7F` (text), `rgba(227,243,236,.85)` (chip fill), `#2C7C60` (chip text) |
| Alert accent | `#D98C7F` (4px bar only — never a red panel) |
| Avatar / accent gradient | `linear-gradient(150deg,#C9B8F5,#8F7BD8)` |
| Progress ring | `#8F7BD8` on `rgba(29,26,40,.1)` |

**Service tints** — always this set, always this pairing of tile, icon stroke, and label:

| Service | Tile gradient | Icon stroke | Label |
|---|---|---|---|
| Doctors | `rgba(243,238,251,.8) → rgba(232,226,247,.62)` | `#7B69B8` | `#463A76` |
| Meds | `rgba(251,241,227,.8) → rgba(247,231,210,.62)` | `#C08541` | `#8A5D1B` |
| Records | `rgba(233,240,250,.8) → rgba(219,230,246,.62)` | `#4E7BB8` | `#33578A` |
| Labs | `rgba(232,243,238,.8) → rgba(216,236,227,.62)` | `#3C8F76` | `#2A6B57` |

Extend only if a new service is genuinely needed; derive the tint in the same lightness band (~92% L, low chroma) and keep icon/label two steps darker.

Assistant orb (the only saturated object on screen):
```
background: conic-gradient(from 210deg,#C9B8F5,#9FD4F0,#F7C0D5,#FCE1B6,#C9B8F5)
box-shadow: inset 0 -4px 8px rgba(255,255,255,.85), inset 0 4px 8px rgba(120,110,180,.28)
animation: orbSpin 9s linear infinite
```

---

## 4. Type

- Display / names / numerals — **League Spartan**, weight 600, tight tracking.
- Everything else — **Poppins**, weights 400–600.

| Use | Spec |
|---|---|
| Greeting | League Spartan 600 · 40px · `line-height:.95` · `letter-spacing:-.03em` |
| Hero metric | League Spartan 600 · 64px · `line-height:.82` · `letter-spacing:-.04em` |
| Card title / person name | League Spartan 600 · 19–21px · `letter-spacing:-.02em` |
| Section label | Poppins 400 · 11.5px · `letter-spacing:.11em` · `text-transform:uppercase` · `#8E8AA0` |
| Body / list item | Poppins 400–500 · 15px |
| Meta / caption | Poppins 400 · 12–13px · `#7C7890` |
| Button | Poppins 500 · 14px |

Section labels replace headings almost everywhere — an uppercase 11.5px `Next` / `Body` / `Go to` above the content, no rule beneath it.

---

## 5. Glass recipe

**Heavy glass** — appointment card, booking card, prep block, message bubbles:
```
background: rgba(255,255,255,.52)          /* .55 for bubbles, .46 for secondary blocks */
border: 1px solid rgba(255,255,255,.8)
backdrop-filter: blur(28px) saturate(190%) /* always pair with -webkit- */
box-shadow: 0 22px 44px -32px rgba(40,30,80,.7), inset 0 1px 0 rgba(255,255,255,.85)
border-radius: 26–28px
padding: 20px
```

**Light glass** — search field, chips, timestamps, service tiles:
```
background: rgba(255,255,255,.46)
border: 1px solid rgba(255,255,255,.75)
backdrop-filter: blur(16–20px) saturate(180%)
border-radius: 20px (tiles) / 999px (fields, chips)
```

**Floating glass** — the AI pill and the composer, the brightest layer:
```
background: rgba(255,255,255,.62)
border: 1px solid rgba(255,255,255,.9)
backdrop-filter: blur(30px) saturate(200%)
box-shadow: 0 22px 42px -24px rgba(40,30,80,.6), inset 0 1px 0 rgba(255,255,255,.9)
```

The `inset 0 1px 0 rgba(255,255,255,…)` top highlight is not optional — it is what makes the panel read as glass rather than as translucent plastic.

---

## 6. Components

**Buttons.** 44px tall, `border-radius:14px`, Poppins 500 14px.
Primary: `background:#1D1A28; color:#fff`. Secondary: `background:rgba(255,255,255,.6); border:1px solid rgba(255,255,255,.9); color:#1D1A28`. Pairs sit in a `display:flex; gap:9px` row, both `flex:1`.

**Status chip.** 12px/600, `padding:5px 11px`, `border-radius:999px`, tinted fill + darker text (e.g. `rgba(227,243,236,.85)` / `#2C7C60`).

**Avatar.** Circle, 38–46px, `linear-gradient(150deg,#C9B8F5,#8F7BD8)`, initials in League Spartan 600, white.

**Metric block (hairline, not a card).** Section label → 64px numeral with a small two-line caption beside it → 3px track with an 11px ink dot marker → a `display:flex; gap:28px` row of label/value pairs → closing hairline.

**Service grid.** 2 × 2, `gap:11px`, light-glass tiles, `padding:17px 16px`, icon 22px + 14px/600 label in a `gap:12px` row.

**Progress block.** 48px SVG ring (`r=20.5`, `stroke-width:4`, `#8F7BD8` on `rgba(29,26,40,.1)`, `stroke-linecap:round`, rotated -90°) with the count centred in League Spartan 600 13px; summary text beside it; hairline; then the open items as `gap:16px` rows with a 20px dashed circle (`1.5px dashed #BFB9D0`) and a right-aligned 12px marker.

**Message bubbles.** Assistant: heavy glass, `border-radius:22px 22px 22px 8px`, preceded by a 26px orb. User: `#1D1A28`, white text, `border-radius:22px 22px 8px 22px`, `align-self:flex-end`, max-width 82%.

**Safety note.** Never a red panel — `rgba(255,255,255,.4)` block with a 4px `#D98C7F` bar and 12.5px `#6F6B80` text.

**Assistant pill (fixed, bottom 32px).** Floating glass, 58px tall, `border-radius:999px`: orb → rotating question line → 38px ink circle with an arrow. Questions cross-fade in a fixed-width `overflow:hidden` box, four lines at 3.5s offsets on a 14s loop; the pill pulses `scale(1.035)` as each new line arrives. Keep "How can I help?" first, then three screen-specific prompts.

```css
@keyframes pillQ {
  0% { opacity:0; transform:translateY(9px); }
  2.5% { opacity:1; transform:translateY(0); }
  22% { opacity:1; transform:translateY(0); }
  25% { opacity:0; transform:translateY(-9px); }
  100% { opacity:0; transform:translateY(-9px); }
}
@keyframes pillPop {
  0%,6%,25%,31%,50%,56%,75%,81%,100% { transform:scale(1); }
  2%,27%,52%,77% { transform:scale(1.035); }
}
@keyframes orbSpin { to { transform:rotate(360deg); } }
```

**Composer (chat screens).** `left:20px; right:20px; bottom:30px`, 60px tall, floating glass: plus icon → placeholder → 42px ink send circle.

---

## 7. Layout & spacing

Scroll area padding `20px 26px 150px` (the 150px clears the fixed pill). Status bar 54px, content starts 20px below it.

Vertical rhythm between sections: **34px** normally, **46px** before a new major idea, **16–18px** between a section label and its content. Inside glass panels: 20px padding, 15–18px between rows.

Order on a screen: greeting → search (optional) → the one primary object on glass → a hairline data section → service grid → a secondary glass block. Fixed pill overlays everything.

---

## 8. Don'ts

- No white cards with grey drop shadows on the flat background — glass or hairline, nothing in between.
- No coloured or dark headers, no full-bleed gradient heroes.
- No emoji, no icon-only rows without labels, no more than four service tints on one screen.
- No second oversized numeral or second saturated element competing with the orb.
- Never raise the ambient orbs above `.16` opacity or reintroduce the mint/blush wash.
- Hit targets never below 44px.
