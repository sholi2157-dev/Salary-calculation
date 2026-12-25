// Liquid glass on the phone's floating navigation (kit from the liquid-glass-iphone skill, used as it is).
// Only on a phone-sized window: the computer's side bar and the zoomed tablet layout keep the solid pill.
// Without this script (old browser, offline before the files are cached) the navigation stays exactly as it was.
import { glassBar } from './glass.js';

const phone = matchMedia('(max-width: 599px), (max-width: 1023px) and (max-height: 499px)');
let bar = null;

function sync() {
  const nav = document.querySelector('.nav');
  if (!nav || !nav.querySelector('.lg-row')) return;
  if (phone.matches && !bar) bar = glassBar(nav);
  else if (!phone.matches && bar) { bar.destroy(); bar = null; nav.removeAttribute('data-glass'); }
}

phone.addEventListener?.('change', sync);
sync();
