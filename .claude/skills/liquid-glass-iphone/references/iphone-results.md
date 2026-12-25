# What was tried on a real iPhone

The owner's iPhone 18 Pro, iOS 27.3, Hebrew, 23.12.2026, in Safari and partly from the Home Screen. Answers are the owner's own. "Measured" is what the test page recorded. Android was not tried.

The pieces were tried on a test page. The kit repackages the same code and numbers for any site, and that repackaged version was only run in desktop Chrome. Look at it once on the phone. The label colours were also changed after the iPhone test, for contrast.

| What | Result on the iPhone | What to do |
|---|---|---|
| Glass bar over a scrolling page | Works, preferred over blur and solid | It is frosted blur with a lit edge there, not bending. Say so |
| Glass bar over a fixed picture | Works, preferred | Light really bends, because the bar holds its own copy of the picture (`backdrop`) |
| Drop under the chosen button | Works after it was made to follow the finger. Before that it felt like something was missing | Keep the slide. Measured: 8 slides, none lost |
| Sheet that follows the finger, own spring | Works, preferred over the browser's scroll snapping | `sheet.js` |
| Sheet dragged by its top bar | At first it often did not answer | The touch area starts 26px above the sheet. After that 7 of 7 |
| Sheet with the keyboard open | Works, returns exactly to its place | Measured keyboard: 370px in Safari, 396px from the Home Screen. Never assume a height |
| Reduce Transparency | Safari does not report it to the page (measured) | The CSS rule stays for other browsers, but text must be readable on the glass always |
| Reduce Motion, larger text, Increase Contrast | Not tried | Check them |
| Safe areas | Safari upright: 0. On its side: 62 left and right, 20 below. Home Screen upright: 62 above, 34 below (measured) | `viewport-fit=cover` and `env(safe-area-inset-*)`, already in the CSS |
| Screen change with View Transitions | Slide preferred. After a back swipe Safari has already moved the screen | On `popstate`, if `event.hasUAVisualTransition` is true, don't animate again |

Not tried on the iPhone: the ready components in `engine/assets/components.js` (switch, slider, menu, dock), glass over video, light mode of the bar (the phone was in dark; its tint was raised from .3 to .5 afterwards, because dark text measured 2.2:1 over black), and glass on a large card.
