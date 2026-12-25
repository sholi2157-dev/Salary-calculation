---
name: liquid-glass-iphone
description: Add Apple-style Liquid Glass to any existing website, with a ready kit whose look and feel were chosen on the owner's real iPhone - a glass bottom bar with a drop that follows the finger, glass floating buttons, and a sheet from the bottom that can be caught and thrown. Use when the owner asks for liquid glass, glass effect, glass bar or "כמו שעשינו באייפון" on any site, in Hebrew too (ליקווד גלאס, זכוכית, אפקט זכוכית, סרגל זכוכית), or when a glass effect does not show in Safari. Websites only, not native iOS apps.
---

# Liquid Glass for a website, already tried on an iPhone

The testing was done once so it doesn't have to be done again. Use the kit as it is, fit it to the site, and don't write a new glass engine or repeat the long phone tests.

## What to know first

- Apple does not let websites use its real glass. This is a recreation. Say so if asked, never call it Apple's own.
- **Over a page that scrolls**, an iPhone shows frosted glass with a lit edge. Chrome also bends the light.
- **Over a fixed picture known in advance**, the light really bends on the iPhone too (`backdrop`).
- Safari does not tell the site that Reduce Transparency is on. Text must be readable on the glass without relying on it.

What was tried, what was measured and what was not: `references/iphone-results.md`. Read it before promising anything.

## Where glass goes

Only on controls that float above the content: the bottom bar, a floating button, a small header pill. Not on cards, lists, forms or long text, and never glass on glass. One or two pieces on a screen are enough. If the site has nothing that floats, say so and suggest the bottom bar.

## How to add it

1. Read the site's own rules (CLAUDE.md, AGENTS.md, DESIGN.md) and find its navigation, colours, dark mode and how it is built. Keep its names, links, order and colours. This adds a material, it is not a redesign.
2. Copy `kit/glass.css`, `kit/glass.js`, `kit/liquid-glass.js` and `kit/spring.js` into the site, and `kit/sheet.js` only if it needs the sheet. Copy, don't link: the site must work without this computer. Keep the licence from `engine/LICENSE` next to `liquid-glass.js`.
3. Mark up:

```html
<nav class="lg-bar" data-glass aria-label="ניווט"><div class="lg-row">
  <a href="/" aria-current="page">ראשי</a><a href="/list">רשימה</a><a href="/me">חשבון</a>
</div></nav>
<div class="my-floating-button" data-glass><button>הוספה</button></div>
```

```js
import { glass, glassBar } from './glass.js';
glassBar(document.querySelector('.lg-bar'));
glass(document.querySelector('.my-floating-button'));
```

4. Colours: change only the `--lg-…` variables in `glass.css`, for light and for dark. A site with its own dark switch sets `data-theme="dark"` or `"light"` on `<html>`, or overrides the variables under its own class. Leave the optics numbers alone.
   - Light: a tint of .5 keeps dark text readable over anything, even black.
   - Dark: .42 is what was chosen on the iPhone and suits a dark page. If bright photos or light cards pass under the bar, use .6. Over pure white even that is not enough for the coloured label, so keep that label white.
   - The site's own accent colour on the chosen label must be checked: a mid blue on glass fell to 2:1 in measurement. Darken it in light mode and lighten it in dark, or leave the label in the text colour and let the drop mark it.
5. Fixed picture behind the glass: pass `{ backdrop: { stage: element, image: 'address', size: 'cover' } }`, where `stage` is the fixed element that shows it, centred. `size: 'stretch'` for a picture stretched to the full stage.
6. The page needs `viewport-fit=cover` in its viewport tag, and enough space at the bottom so that the bar never covers the last row (about 110px plus the safe area).

React, Vue, Svelte: call it after mount, call `destroy()` on unmount, only in the browser. The router only has to keep `aria-current="page"` on the right item and the drop moves by itself. Don't pass movement through state.

Sheet: `bottomSheet(element)` gives `open()` and `close()`. The element is a direct child of `<body>`, with `lg-sheet`, `hidden`, an `aria-label` and a `<div class="lg-grab">`. Long content goes inside `data-scroll`, any button with `data-close` closes it. It is solid on purpose.

A switch, slider, menu or glass over video: `engine/GUIDE.md`. Those were not tried on the iPhone, so say that.

## Check

- `kit/demo.html` through any local server shows how it should look (`?fixed` for a fixed picture, `?dir=ltr`). ES modules don't load from a file opened directly.
- In the site, at 390 wide, light and dark: the bar over the lightest and the darkest content, text contrast at least 4.5:1, every link still works by tap, by slide and by keyboard, nothing hidden behind the bar.
- With JavaScript off the bar must still be there, solid.
- If glass is blank, frozen or shifted: `engine/references/browser-quirks.md`.
- An emulator proves only that nothing is broken. Ask the owner for one look on the phone: over light content, over dark content, and one slide along the bar. Don't ask for more than that.

## How to report

Plain Hebrew, short, for someone who isn't a programmer: where the glass was added, what was checked, and what was not seen on a real iPhone. Don't deploy or publish without their yes.
