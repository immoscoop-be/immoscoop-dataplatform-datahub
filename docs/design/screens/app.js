// Shared prototype behaviour. Prototype only: no data, no routing.
const app = document.querySelector('.app');

// The theme always follows the system, also while the page is open (DEC-UX-172). The switch at the foot of the rail
// turns it for this page only, nothing is remembered; it shows where it goes: the sun by night, the moon by day
const themeBtn = document.getElementById('theme');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const showThemeBtn = () => {
  const dark = document.documentElement.dataset.theme === 'dark', icon = themeBtn?.querySelector('i');
  if (icon) icon.className = 'ph-fill ' + (dark ? 'ph-sun' : 'ph-moon');
  themeBtn?.setAttribute('aria-label', dark ? 'Switch to light' : 'Switch to dark');
  if (themeBtn) themeBtn.dataset.label = dark ? 'Light' : 'Dark';
};
document.documentElement.dataset.theme = systemDark.matches ? 'dark' : 'light';
showThemeBtn();

// The background (DEC-UX-94, DEC-UX-108): a set per theme. The User chooses two on My page, one for day and one for
// night, each from the set of its theme, or Random, the default: one picked at random when Data Hub starts, kept for the
// session, and picked again when the theme switches. ?bg= in the address still sets one, for the prototype
const BACKGROUNDS = { light: ['', 'flow', 'periwinkle', 'sunrise', 'apricot', 'blush', 'sky', 'prism', 'cinnamon', 'evening', 'citrus', 'orchid', 'tide'],
  dark: ['', 'flow', 'borealis', 'ember', 'dusk', 'horizon', 'afterglow', 'lumen', 'cobalt', 'midnight'] };
// The sign-in does not know the User yet: it always picks one of the set at random (DEC-UX-173)
const signingIn = document.body.classList.contains('signin');
// The backgrounds drawn live with WebGL: the flowing gradient, the flowing lights (DEC-UX-109) and the painted shapes
// (DEC-UX-198)
const FLOWS = ['flow', 'borealis', 'ember', 'dusk', 'horizon', 'periwinkle', 'sunrise', 'apricot', 'blush', 'sky', 'prism', 'cinnamon', 'evening',
  'citrus', 'orchid', 'tide', 'afterglow', 'lumen', 'cobalt', 'midnight'];
const setBg = bg => { if (bg) document.documentElement.dataset.bg = bg; else delete document.documentElement.dataset.bg; };
const pickBg = theme => {
  const set = BACKGROUNDS[theme] || BACKGROUNDS.light, bg = set[Math.floor(Math.random() * set.length)];
  try { sessionStorage.setItem('dh-bg', bg); } catch (e) {}
  return bg;
};
const bgChoice = theme => { let c = null; if (!signingIn) try { c = localStorage.getItem('dh-bg-' + theme); } catch (e) {} return c === null ? 'random' : c; };
const saveBgChoice = (theme, c) => { try { localStorage.setItem('dh-bg-' + theme, c); } catch (e) {} };
// The background for a theme: the one chosen for it, otherwise one at random
const bgFor = (theme, keepSession) => {
  const c = bgChoice(theme);
  if (c !== 'random' && BACKGROUNDS[theme].includes(c)) return c;
  let bg = null; if (keepSession) try { bg = sessionStorage.getItem('dh-bg'); } catch (e) {}
  return bg !== null && BACKGROUNDS[theme].includes(bg) ? bg : pickBg(theme);
};
// The flowing gradient starts its canvas when the page loads; chosen later, the page loads again to start it
const showBg = bg => { if (FLOWS.includes(bg) && !document.querySelector('canvas.bg-flow')) location.reload(); else setBg(bg); };
// The tab Background of My page shows the choices of the current theme, with the one chosen for it marked
const syncBgOpts = () => {
  const theme = document.documentElement.dataset.theme || 'light', c = bgChoice(theme);
  document.querySelectorAll('.bg-theme-name').forEach(el => { el.textContent = theme === 'dark' ? 'night' : 'day'; });
  document.querySelectorAll('.bg-theme-other').forEach(el => { el.textContent = theme === 'dark' ? 'day' : 'night'; });
  document.querySelectorAll('.bg-opt').forEach(o => {
    o.hidden = !o.dataset.themes.split(' ').includes(theme);
    const on = o.dataset.bgchoice === c; o.classList.toggle('on', on); o.setAttribute('aria-checked', on);
  });
};
if (!new URLSearchParams(location.search).has('bg')) setBg(bgFor(document.documentElement.dataset.theme || 'light', true));
syncBgOpts();
document.querySelectorAll('.bg-opt').forEach(o => o.addEventListener('click', () => {
  saveBgChoice(document.documentElement.dataset.theme || 'light', o.dataset.bgchoice); syncBgOpts();
  showBg(bgFor(document.documentElement.dataset.theme || 'light', false));
}));

const switchTheme = next => {
  if (document.documentElement.dataset.theme === next) return;
  // Day and night switch at once, with every transition off for that moment (DEC-UX-149).
  document.documentElement.classList.add('theme-switching');
  document.documentElement.dataset.theme = next;
  void document.documentElement.offsetHeight;
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.remove('theme-switching')));
  showThemeBtn();
  const bg = bgFor(next, false); syncBgOpts(); showBg(bg);
};
themeBtn?.addEventListener('click', () => switchTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));
// A change of the system wins over the switch (DEC-UX-172)
systemDark.addEventListener('change', event => switchTheme(event.matches ? 'dark' : 'light'));

// Panel: clicking the active section toggles it, the collapse button closes it, state remembered per viewer
try { if (localStorage.getItem('dh-panel') === 'closed') app.classList.remove('panel-open'); } catch (e) {}
const savePanel = () => { try { localStorage.setItem('dh-panel', app.classList.contains('panel-open') ? 'open' : 'closed'); } catch (e) {} };
document.querySelector('.nav-btn.active')?.addEventListener('click', () => { app.classList.toggle('panel-open'); savePanel(); });
document.getElementById('collapse')?.addEventListener('click', () => { app.classList.remove('panel-open'); savePanel(); });

// Panel of Collections: the arrow folds and unfolds a Collection in place (FR-CO-18); the Collection itself opens its page (FR-CO-25),
// which in these prototypes exists only for Credit leads, so the others just unfold
const fold = (g, open) => { g.classList.toggle('open', open); g.querySelector('.tree-toggle')?.setAttribute('aria-expanded', open); };
document.querySelectorAll('.tree-toggle').forEach(t => t.addEventListener('click', () => { const g = t.closest('.tree-group'); fold(g, !g.classList.contains('open')); }));
document.querySelectorAll('.tree-link[href="#"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); fold(a.closest('.tree-group'), true); }));

// Prototype only: switch the role the screen is seen as
document.querySelectorAll('.role-switch .seg').forEach(b => b.addEventListener('click', () => { document.documentElement.dataset.role = b.dataset.target; }));

// Search filters Collections and their items together (FR-CO-24): a Collection whose name matches stays as it was,
// one with a matching item unfolds and shows only those; emptying the search restores what was unfolded
const unfolded = new Map();
document.getElementById('panel-search')?.addEventListener('input', e => {
  const q = e.target.value.toLowerCase().trim(); let n = 0;
  document.querySelectorAll('.tree-group').forEach(g => {
    if (!unfolded.has(g)) unfolded.set(g, g.classList.contains('open'));
    const own = g.querySelector('.tree-head .item-title').textContent.toLowerCase().includes(q);
    let hits = 0;
    g.querySelectorAll('.tree-res').forEach(r => { const m = own || (r.dataset.search || r.querySelector('.clip').firstChild.textContent).toLowerCase().includes(q); r.hidden = !m; if (m) hits++; });
    g.querySelectorAll('.tree-more').forEach(r => r.hidden = !!q && !own);
    g.hidden = !own && hits === 0; if (!g.hidden) n++;
    // A section label, such as a section of the learning centre, goes when nothing under it is left
    g.querySelectorAll('.tree-sec').forEach(sec => {
      let el = sec.nextElementSibling, any = false;
      while (el && !el.classList.contains('tree-sec')) { if (el.matches('.tree-res') && !el.hidden) any = true; el = el.nextElementSibling; }
      sec.hidden = !any;
    });
    g.classList.toggle('open', q ? (!own || unfolded.get(g)) && hits > 0 : unfolded.get(g));
    if (!q) unfolded.delete(g);
  });
  document.querySelectorAll('.panel .list-item[data-name]').forEach(el => { const m = el.dataset.name.includes(q); el.hidden = !m; if (m) n++; });
  // The Projects of Query (DEC-UX-285): a Project goes with its item; one that matches unfolds while the search lasts
  document.querySelectorAll('.proj-entry').forEach(en => { en.hidden = !!en.querySelector('.proj-item')?.hidden || (!q && en.classList.contains('more') && !en.dataset.shown); if (q && !en.hidden) en.classList.add('open'); });
  document.querySelectorAll('.proj-more').forEach(b => { b.hidden = !!q || !!document.querySelector('.proj-entry.more[data-shown]'); });
  // A heading such as "Shared resources" goes when nothing under it is left
  document.querySelectorAll('.panel-label').forEach(label => {
    let el = label.nextElementSibling, shown = false;
    while (el && !el.classList.contains('panel-label') && el.id !== 'no-results') { if (!el.hidden) shown = true; el = el.nextElementSibling; }
    label.hidden = !shown;
  });
  const empty = document.getElementById('no-results'); if (empty) empty.hidden = n > 0;
});

// The Projects of Query (DEC-UX-285): "Show all 5" shows the others in the panel itself, and an arrow unfolds the
// queries of a Project, on every screen of Query
document.querySelector('.proj-list')?.addEventListener('click', e => {
  const more = e.target.closest('.proj-more');
  if (more) { document.querySelectorAll('.proj-entry.more').forEach(en => { en.hidden = false; en.dataset.shown = '1'; }); more.hidden = true; return; }
  const unfold = e.target.closest('.proj-entry > .q-unfold');
  if (unfold && !document.getElementById('q-scope')) { const en = unfold.closest('.proj-entry'); en.classList.toggle('open'); unfold.setAttribute('aria-expanded', en.classList.contains('open')); }
});

// Segmented controls and tabs: show the matching [data-pane]
document.querySelectorAll('[data-group]').forEach(group => {
  const buttons = group.querySelectorAll('[data-target]');
  buttons.forEach(b => b.addEventListener('click', () => {
    buttons.forEach(x => { x.classList.remove('on'); x.setAttribute('aria-selected', 'false'); });
    b.classList.add('on'); b.setAttribute('aria-selected', 'true');
    // A pane may belong to more than one target: data-pane="fresh changed"
    document.querySelectorAll(`[data-pane-group="${group.dataset.group}"]`).forEach(p => p.hidden = !p.dataset.pane.split(' ').includes(b.dataset.target));
  }));
});

// Every MCP App folds to its head with the button at its top right, and unfolds with it again (DEC-UX-181)
document.querySelectorAll('.mcp-app').forEach(app => {
  const head = app.querySelector('.mcp-app-head');
  if (!head) return;
  const fold = Object.assign(document.createElement('button'), { type: 'button', className: 'icon-btn mcp-fold', innerHTML: '<i class="ph ph-caret-up" aria-hidden="true"></i>' });
  const set = folded => { app.classList.toggle('folded', folded); fold.setAttribute('aria-expanded', String(!folded)); fold.setAttribute('aria-label', folded ? 'Unfold' : 'Fold'); fold.title = folded ? 'Unfold' : 'Fold'; };
  fold.addEventListener('click', () => set(!app.classList.contains('folded')));
  head.append(fold);
  set(new URLSearchParams(location.search).get('fold') === 'on');
});

// Prototype: the width an MCP App is seen at, Claude on a computer or on a phone (DEC-UX-180): ?width=phone
document.querySelectorAll('[data-group="width"] [data-target]').forEach(b => b.addEventListener('click', () => { document.body.dataset.width = b.dataset.target; }));

// Prototype: a button that switches one or more groups, such as "Next" on a step: data-go="state:understood step:congrats"
const go = spec => spec.split(' ').forEach(p => { const [g, t] = p.split(':'); document.querySelector(`[data-group="${g}"] [data-target="${t}"]`)?.click(); });
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', e => {
  e.preventDefault();
  if (b.getAttribute('aria-disabled') !== 'true') go(b.dataset.go);
}));
// A group marked data-scroll brings what it switches back to the top
document.querySelectorAll('[data-group][data-scroll]').forEach(g => g.querySelectorAll('[data-target]').forEach(b => b.addEventListener('click', () => {
  const box = g.closest('.float-win')?.querySelector('.float-body') || g.closest('.main');
  if (box) box.scrollTop = 0;
})));

// Check your understanding on a Learning Card (FR-LR-30): predict, then see the answer and why; another question, or stop.
// Nothing is counted.
document.querySelectorAll('.lc-quiz').forEach(quiz => {
  const qs = [...quiz.querySelectorAll('.lc-q')];
  let at = 0;
  const reset = q => {
    q.classList.remove('answered');
    q.querySelectorAll('.lc-opt').forEach(o => { o.classList.remove('chosen', 'right', 'wrong'); o.querySelector('i').className = 'ph ph-circle'; });
    q.querySelector('.lc-why').hidden = true; q.querySelector('.lc-q-foot').hidden = true;
  };
  qs.forEach(q => {
    q.querySelectorAll('.lc-opt').forEach(o => o.addEventListener('click', () => {
      if (q.classList.contains('answered')) return;
      const ok = o.hasAttribute('data-right'), r = q.querySelector('[data-right]');
      q.classList.add('answered'); o.classList.add('chosen'); r.classList.add('right');
      r.querySelector('i').className = (ok ? 'ph-fill' : 'ph') + ' ph-check-circle';
      if (!ok) { o.classList.add('wrong'); o.querySelector('i').className = 'ph-fill ph-x-circle'; }
      q.querySelector('.lc-why').hidden = false; q.querySelector('.lc-q-foot').hidden = false;
    }));
    q.querySelector('.lc-q-next').addEventListener('click', () => { at = (at + 1) % qs.length; reset(qs[at]); qs.forEach((x, i) => x.hidden = i !== at); });
  });
});

// A marked system text or button and its pop-out (FR-LR-36, DEC-UX-57): it opens only when the pointer rests on it for a
// second, so passing over the page opens nothing; keyboard focus opens it at once. A text bubble under the text, or above
// it near the foot of the window, its arrow on the marker. It stays while the pointer is on it, and closes on leaving,
// Escape or scrolling. A tap on the marker opens it, and keeps a button from doing its own action.
const pops = new Map();
let popOwner = null;
document.querySelectorAll('[data-pop]').forEach(t => {
  const pop = document.getElementById(t.dataset.pop); if (!pop) return;
  let timer;
  const show = () => {
    clearTimeout(timer);
    pops.forEach(other => other !== api && other.hide());
    pop.hidden = false;
    const r = t.getBoundingClientRect(), m = (t.querySelector('.lc-mark') || t).getBoundingClientRect();
    const w = pop.offsetWidth, h = pop.offsetHeight, x = m.left + m.width / 2;
    const below = r.bottom + 12 + h <= innerHeight - 12;
    const left = Math.min(Math.max(12, x - 32), innerWidth - w - 12);
    pop.dataset.side = below ? 'below' : 'above';
    pop.style.setProperty('--arrow-x', Math.min(Math.max(18, x - left), w - 18) + 'px');
    Object.assign(pop.style, { left: left + 'px', top: (below ? r.bottom + 12 : r.top - h - 12) + 'px' });
    t.classList.add('open'); t.setAttribute('aria-expanded', 'true'); popOwner = t;
  };
  const hide = () => { clearTimeout(timer); pop.hidden = true; t.setAttribute('aria-expanded', 'false'); if (!document.getElementById('lc-float')?.hidden && popOwner === t) return; t.classList.remove('open'); };
  const api = { show, hide, pop, t };
  pops.set(t.dataset.pop, api);
  const close = () => { clearTimeout(timer); timer = setTimeout(hide, 300); };
  t.addEventListener('mouseenter', () => { clearTimeout(timer); if (pop.hidden) timer = setTimeout(show, 1000); });
  t.addEventListener('mouseleave', close);
  t.addEventListener('focus', () => { if (t.matches(':focus-visible')) show(); });
  t.addEventListener('blur', e => { if (!pop.contains(e.relatedTarget)) close(); });
  pop.addEventListener('mouseenter', () => clearTimeout(timer)); pop.addEventListener('mouseleave', close);
  pop.addEventListener('focusout', e => { if (!pop.contains(e.relatedTarget) && e.relatedTarget !== t) close(); });
  t.querySelector('.lc-mark')?.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); show(); });
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') pops.forEach(p => p.hide()); });
document.addEventListener('scroll', e => { if (!e.target.closest?.('.lc-pop')) pops.forEach(p => p.hide()); }, true);
// An item of a pop-out opens its card in the floating window over this page; the User stays where they are (FR-LR-36)
document.querySelectorAll('[data-float-open]').forEach(b => b.addEventListener('click', () => {
  const win = document.getElementById('lc-float'); if (!win) return;
  win.querySelector('#float-title').innerHTML = `<span class="lc-num">${b.dataset.num}</span>${b.dataset.title}`;
  win.hidden = false; win.classList.remove('folded');
  pops.forEach(p => p.hide()); popOwner?.classList.add('open');
}));
document.querySelectorAll('[data-float-close]').forEach(b => b.addEventListener('click', () => {
  b.closest('.float-win').hidden = true;
  document.querySelectorAll('.lc-ref.open, [data-pop].open').forEach(t => t.classList.remove('open'));
}));
// Prototype only: open a pop-out from a switch or the address (?pop=pop-grain)
const openPop = id => setTimeout(() => pops.get(id)?.show(), 300);
document.querySelectorAll('[data-pop-open]').forEach(b => b.addEventListener('click', () => openPop(b.dataset.popOpen)));
const firstPop = new URLSearchParams(location.search).get('pop') || document.body.dataset.firstPop;
if (firstPop) document.fonts.ready.then(() => openPop(firstPop));

// The floating window of a Message (DEC-UX-30): folds to its head, and moves when its head is dragged
document.querySelectorAll('.float-win').forEach(w => {
  const btn = w.querySelector('.float-fold');
  btn?.addEventListener('click', () => {
    const folded = w.classList.toggle('folded');
    btn.setAttribute('aria-expanded', !folded); btn.setAttribute('aria-label', folded ? 'Unfold' : 'Fold');
    btn.innerHTML = `<i class="ph ${folded ? 'ph-arrows-out-simple' : 'ph-minus'}"></i>`;
  });
  const head = w.querySelector('.float-head');
  head?.addEventListener('pointerdown', e => {
    if (e.target.closest('button, a')) return;
    const r = w.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    const move = m => Object.assign(w.style, { right: 'auto', bottom: 'auto',
      left: Math.max(0, Math.min(innerWidth - r.width, m.clientX - dx)) + 'px', top: Math.max(0, Math.min(innerHeight - 48, m.clientY - dy)) + 'px' });
    head.addEventListener('pointermove', move);
    head.addEventListener('pointerup', () => head.removeEventListener('pointermove', move), { once: true });
  });
});

// A declaration and its button are one (DEC-UX-63): the button stays off until the box is ticked
document.querySelectorAll('.confirm-bar').forEach(bar => {
  const box = bar.querySelector('input[type="checkbox"]'), btn = bar.querySelector('button');
  const sync = () => { btn.disabled = box.disabled || !box.checked; };
  box.addEventListener('change', sync); sync();
});

// A change since the last Confirmation (DEC-MR-08): "Mark as seen" takes the warning away; the change stays in the History.
// A tap on its marker opens the pop-out instead (the marker stops the click)
document.querySelectorAll('[data-seen]').forEach(b => b.addEventListener('click', () => { b.closest('.alert').hidden = true; }));

// A sheet that belongs to its page: what opened it opens it again; Close, Cancel or a click beside it closes it
document.querySelectorAll('[data-sheet-open]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); document.getElementById(b.dataset.sheetOpen).hidden = false; }));
document.querySelectorAll('[data-sheet-close]').forEach(b => b.addEventListener('click', () => { b.closest('.sheet-wrap').hidden = true; }));

// Intro on a section start screen: dismissed per user per section (in the app: user settings, versioned)
const intro = document.getElementById('intro');
if (intro) {
  const key = 'dh-intro-' + intro.dataset.section + '-v' + intro.dataset.version;
  const show = on => { intro.hidden = !on; document.getElementById('intro-bar').hidden = on; };
  try { show(localStorage.getItem(key) !== 'hidden'); } catch (e) { show(true); }
  document.getElementById('intro-hide').addEventListener('click', () => { show(false); try { localStorage.setItem(key, 'hidden'); } catch (e) {} });
  document.getElementById('intro-show').addEventListener('click', () => { show(true); try { localStorage.removeItem(key); } catch (e) {} });
}

// Maturity icon: <span class="maturity" data-level="2" data-previous="4"></span>
const LEVELS = ['Beta', 'Available', 'Described', 'Confirmed', 'Explored', 'Monitored'];
document.querySelectorAll('.maturity').forEach(m => {
  const l = +m.dataset.level, p = m.dataset.previous ? +m.dataset.previous : -1;
  let s = '<svg width="30" height="16" viewBox="0 0 30 16" aria-hidden="true">';
  for (let i = 0; i < 6; i++) {
    const h = 4 + i * 2.4, x = i * 5, y = 16 - h;
    s += i === p
      ? `<rect x="${x + .5}" y="${y + .5}" width="3" height="${h - 1}" rx="1.2" fill="none" stroke="var(--signal-warn)" stroke-width="1"/>`
      : `<rect x="${x}" y="${y}" width="4" height="${h}" rx="1.4" fill="${i <= l ? 'var(--text-primary)' : 'var(--tint-active)'}"/>`;
  }
  m.innerHTML = s + '</svg>';
  const name = `${l} · ${LEVELS[l]}` + (p >= 0 ? ` (was ${p} · ${LEVELS[p]})` : '');
  m.setAttribute('role', 'img'); m.setAttribute('aria-label', 'Maturity ' + name);
  if (!m.hasAttribute('data-no-tooltip')) m.dataset.name = name;
});

// Prototype only: the address picks what a switch shows, so a link opens a screen as the right role or outcome:
// ?role=owner, ?size=large; ?bg=flow shows a flowing gradient as the background
new URLSearchParams(location.search).forEach((value, key) => {
  if (key === 'role') document.documentElement.dataset.role = value;
  if (key === 'bg') document.documentElement.dataset.bg = value;
  document.querySelector(`[data-group="${key}"] [data-target="${value}"]`)?.click();
});

// ?bg=flow (DEC-UX-80): a flowing gradient in place of the picture, drawn live with WebGL on a canvas fixed behind the app.
// By day sky blue, a warm orange band and cream; by night, in the dark theme, a dark sky with a band of teal, violet and
// magenta and a warm coral glow, along the same rising line. The mouse leans the field and bends the band towards it,
// eased over seconds. One loop of 15 seconds meets its start exactly; 30 frames a
// second at half resolution, paused with the tab; a still frame for reduced motion, drawn again when the theme changes.
// Without WebGL the usual background of the app stays
if (FLOWS.includes(document.documentElement.dataset.bg)) (() => {
  const PERIOD = 15, RESOLUTION = 0.5, FPS = 30;
  const canvas = Object.assign(document.createElement('canvas'), { className: 'bg-flow' });
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false, alpha: false, powerPreference: 'low-power' });
  const fallback = () => { delete document.documentElement.dataset.bg; };
  if (!gl) return fallback();
  const VERTEX = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() { vUv = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;
  const DAY = `
    precision highp float;
    uniform vec4 uA;         // by day: four angles, each turning at a random speed from a random start, so it never repeats
    uniform vec2 uRes;
    uniform vec2 uPointer;   // the eased pointer, 0 to 1 from the bottom left
    uniform float uPull;     // how present the pointer is, 0 to 1
    varying vec2 vUv;
    vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec2 uv = vUv;
      // A soft warp of the whole field, large enough to be seen
      vec2 p = uv;
      p.x += 0.090 * sin(uv.y * 3.1 + uA.x) + 0.036 * sin(uv.y * 5.3 - uA.y);
      p.y += 0.066 * sin(uv.x * 2.7 - uA.z) + 0.030 * cos(uv.x * 6.1 + uA.w);
      // The pointer: the whole field leans a little towards it
      p -= 0.035 * (uPointer - 0.5) * uPull;

      // The centre line of the orange band: low on the left, high on the right, in a soft S
      float c = 0.30 + 0.56 * smoothstep(0.02, 1.05, p.x) + 0.10 * sin(p.x * 3.0 + uA.x) + 0.06 * sin(uA.y);
      // ... and the band bends towards it where it is near
      c += 0.14 * (uPointer.y - c) * exp(-pow((p.x - uPointer.x) / 0.30, 2.0)) * uPull;
      float d = p.y - c;

      // Below: cream, warming to peach towards the band
      vec3 base = mix(rgb(243.0, 226.0, 212.0), rgb(238.0, 196.0, 164.0), smoothstep(0.0, 0.6, p.y + 0.18 * p.x));

      // Above: sky blue, deepest in the top left, paler towards the band
      float tl = clamp((1.0 - p.x) * 0.9 + p.y * 0.7 - 0.45, 0.0, 1.0);
      vec3 sky = mix(rgb(188.0, 204.0, 226.0), rgb(108.0, 165.0, 234.0), tl);
      vec3 col = mix(base, sky, smoothstep(0.0, 0.36, d));

      // The band: softer and lighter on the left, wider and deeper on the right
      float w = 0.085 + 0.085 * p.x + 0.04 * sin(uA.w + 1.3);
      float band = exp(-(d * d) / (w * w));
      vec3 orange = mix(rgb(240.0, 166.0, 112.0), rgb(232.0, 132.0, 60.0), smoothstep(0.15, 0.85, p.x + 0.25 * band));
      col = mix(col, orange, band * (0.72 + 0.24 * p.x));

      // A trace of noise against banding in the smooth steps
      col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }`;
  const NIGHT = `
    precision highp float;
    uniform vec4 uA;         // four angles, each turning at a random speed from a random start, so it never repeats
    uniform vec2 uRes;
    uniform vec2 uPointer;   // the eased pointer, 0 to 1 from the bottom left
    uniform float uPull;     // how present the pointer is, 0 to 1
    varying vec2 vUv;
    vec3 rgb(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    // Light added as on a screen: it brightens, but never past white, and black stays black where nothing glows
    vec3 screen(vec3 base, vec3 light, float amount) { return 1.0 - (1.0 - base) * (1.0 - light * amount); }
    void main() {
      vec2 uv = vUv;
      vec2 p = uv;
      p.x += 0.090 * sin(uv.y * 3.1 + uA.x) + 0.036 * sin(uv.y * 5.3 - uA.y);
      p.y += 0.066 * sin(uv.x * 2.7 - uA.z) + 0.030 * cos(uv.x * 6.1 + uA.w);
      // The pointer: the whole field leans a little towards it
      p -= 0.035 * (uPointer - 0.5) * uPull;

      // The same rising line as by day: the glowing band runs along it
      float c = 0.40 + 0.42 * smoothstep(0.0, 1.05, p.x) + 0.10 * sin(p.x * 3.0 + uA.x) + 0.06 * sin(uA.y);
      // ... and the band bends towards it where it is near
      c += 0.14 * (uPointer.y - c) * exp(-pow((p.x - uPointer.x) / 0.30, 2.0)) * uPull;
      float d = p.y - c;

      // Above: the night sky, black in the top left, a trace of navy towards the band
      vec3 col = mix(rgb(5.0, 5.0, 9.0), rgb(16.0, 22.0, 44.0), smoothstep(0.32, 0.0, d) * (0.4 + 0.6 * p.x));
      // Below: deep purple
      col = mix(col, rgb(52.0, 16.0, 64.0), smoothstep(0.0, -0.35, d));

      // The band, in layers across its width: teal on top, then violet, then magenta; brightest on the right
      float lift = 0.04 * sin(uA.w + 1.3);
      float teal = exp(-pow((d - 0.01 - lift) / (0.10 + 0.05 * p.x), 2.0)) * (0.28 + 0.52 * p.x);
      float violet = exp(-pow((d + 0.15) / 0.13, 2.0)) * (0.55 + 0.35 * (1.0 - abs(p.x - 0.45)));
      float magenta = exp(-pow((d + 0.36) / 0.15, 2.0)) * (0.55 + 0.4 * smoothstep(0.9, 0.3, p.x)) * smoothstep(-0.1, 0.35, p.x);
      col = screen(col, rgb(46.0, 122.0, 178.0), teal);
      col = screen(col, rgb(100.0, 82.0, 168.0), violet * 0.8);
      col = screen(col, rgb(150.0, 34.0, 118.0), magenta * 0.9);

      // A warm coral glow in the bottom left, breathing slowly
      vec2 q = (p - vec2(-0.06, -0.02)) / vec2(0.34 + 0.06 * sin(uA.z), 0.44);
      col = mix(col, rgb(206.0, 124.0, 92.0), exp(-dot(q, q)) * 0.82);

      // A trace of noise against banding in the smooth steps
      col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }`;
  // The flowing lights (DEC-UX-109): soft spots and arcs of colour, each drifting, breathing and turning at a random
  // speed of its own. By night their light adds up on black, as light does, with a soft curve that keeps it from
  // clipping; by day each is painted over a pale ground, as watercolour is
  const LIGHTS = `
    precision highp float;
    uniform vec2 uRes;
    uniform vec3 uBase;
    uniform float uPaint;    // 0: light on black, by night; 1: paint on a pale ground, by day
    uniform vec4 uL[7];      // per light: x and y (0 to 1, from the bottom left), its softness, and the radius of its arc (0: a spot)
    uniform vec4 uC[7];      // per light: its colour, and its strength
    varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      float asp = uRes.x / uRes.y;
      vec2 p = vec2(vUv.x * asp, vUv.y);
      vec3 light = uBase, paint = uBase;
      for (int i = 0; i < 7; i++) {
        float dist = length(p - vec2(uL[i].x * asp, uL[i].y));
        float d = uL[i].w > 0.0 ? dist - uL[i].w : dist;
        float w = exp(-(d * d) / (uL[i].z * uL[i].z)) * uC[i].w;
        light += uC[i].rgb * w;
        paint = mix(paint, uC[i].rgb, clamp(w, 0.0, 1.0));
      }
      vec3 col = mix(1.0 - exp(-light), paint, uPaint);
      col += (hash(gl_FragCoord.xy) - 0.5) / 128.0;
      gl_FragColor = vec4(col, 1.0);
    }`;
  // The scenes, after pictures Max chose on 2026-10-28; per light [x, y, softness, arc, r, g, b, strength]
  const SCENES = {
    // By night: light on black
    borealis: { paint: 0, base: [0.0, 0.0, 0.01], lights: [
      [1.15, 1.05, 0.07, 0.90, 0.04, 0.08, 1.00, 2.6], [0.95, 0.40, 0.32, 0, 1.00, 0.41, 0.86, 2.2], [1.05, 0.30, 0.18, 0, 1.00, 0.88, 1.00, 1.6],
      [0.95, 0.80, 0.22, 0, 1.00, 0.15, 0.21, 2.4], [0.90, 1.05, 0.18, 0, 1.00, 0.17, 0.00, 0.9], [0.62, 0.55, 0.28, 0, 0.50, 0.25, 1.00, 1.0], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    ember: { paint: 0, base: [0.0, 0.0, 0.0], lights: [
      [0.15, 1.02, 0.16, 0, 0.00, 0.82, 1.00, 1.1], [0.42, 1.00, 0.14, 0, 1.00, 0.11, 0.50, 1.4], [0.62, 1.02, 0.17, 0, 1.00, 0.08, 0.03, 1.8],
      [0.20, -0.02, 0.24, 0, 1.00, 0.38, 0.00, 2.4], [0.50, 0.00, 0.20, 0, 1.00, 0.05, 0.18, 1.9], [0.82, 0.05, 0.22, 0, 0.00, 0.44, 1.00, 1.6], [0.70, 0.30, 0.15, 0, 0.20, 0.28, 1.00, 0.25]] },
    dusk: { paint: 0, base: [0.0, 0.0, 0.0], lights: [
      [0.08, 0.38, 0.24, 0, 1.00, 0.65, 0.00, 2.6], [0.28, 0.33, 0.20, 0, 1.00, 0.32, 0.02, 2.2], [0.50, 0.45, 0.18, 0, 1.00, 0.39, 0.56, 1.8],
      [0.66, 0.55, 0.20, 0, 0.93, 0.18, 1.00, 1.4], [0.60, 0.75, 0.20, 0, 0.32, 0.07, 1.00, 1.1], [0.85, 0.32, 0.20, 0, 1.00, 0.06, 0.16, 1.6], [0.00, 0.60, 0.15, 0, 1.00, 0.17, 0.00, 0.6]] },
    horizon: { paint: 0, base: [0.0, 0.13, 0.22], lights: [
      [0.85, 1.00, 0.38, 0, 1.00, 1.00, 1.00, 3.0], [0.30, 1.00, 0.30, 0, 0.21, 0.86, 1.00, 1.4], [0.90, 1.15, 0.10, 0.62, 1.00, 0.50, 0.20, 2.0],
      [0.12, 0.12, 0.32, 0, 1.00, 0.21, 0.02, 2.8], [0.48, 0.05, 0.24, 0, 1.00, 0.50, 0.09, 2.2], [0.95, 0.00, 0.20, 0, 1.00, 0.50, 0.30, 0.5], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    // By day: paint on a pale ground
    periwinkle: { paint: 1, base: [0.69, 0.79, 1.00], lights: [
      [0.38, 0.82, 0.16, 0, 1.00, 1.00, 1.00, 0.95], [0.50, 0.70, 0.12, 0, 0.36, 0.55, 0.98, 0.80], [0.36, 0.40, 0.18, 0, 1.00, 1.00, 1.00, 0.90],
      [0.56, 0.32, 0.20, 0, 0.30, 0.50, 0.97, 0.85], [0.30, 0.68, 0.14, 0, 0.55, 0.70, 0.99, 0.5], [0.70, 0.55, 0.18, 0, 0.82, 0.88, 1.00, 0.5], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    sunrise: { paint: 1, base: [1.00, 0.98, 0.90], lights: [
      [0.00, 0.40, 0.22, 0, 1.00, 0.42, 0.22, 1.0], [0.20, 0.45, 0.24, 0, 1.00, 0.62, 0.20, 0.9], [0.42, 0.52, 0.26, 0, 1.00, 0.82, 0.38, 0.9],
      [0.95, 0.05, 0.28, 0, 0.82, 0.97, 1.00, 0.9], [0.05, 0.15, 0.16, 0, 1.00, 0.70, 0.62, 0.6], [0.75, 0.80, 0.30, 0, 1.00, 0.95, 0.78, 0.6], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    apricot: { paint: 1, base: [1.00, 0.80, 0.45], lights: [
      [0.85, 0.95, 0.30, 0, 1.00, 0.55, 0.15, 0.9], [0.00, 0.55, 0.20, 0, 1.00, 0.55, 0.30, 0.8], [0.55, 0.40, 0.08, 0.30, 1.00, 0.98, 0.78, 0.95],
      [0.60, 0.35, 0.22, 0, 0.98, 0.98, 0.72, 0.8], [0.95, 0.10, 0.24, 0, 1.00, 0.88, 0.25, 0.8], [0.20, 0.90, 0.20, 0, 1.00, 0.85, 0.55, 0.6], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    blush: { paint: 1, base: [1.00, 0.86, 0.86], lights: [
      [0.92, 0.95, 0.12, 0, 1.00, 0.47, 0.36, 0.95], [0.85, 0.35, 0.24, 0, 1.00, 0.40, 0.55, 0.95], [0.50, 0.60, 0.22, 0, 1.00, 0.52, 0.56, 0.75],
      [0.15, 0.25, 0.22, 0, 1.00, 0.70, 0.55, 0.85], [0.05, 0.80, 0.20, 0, 1.00, 0.88, 0.88, 0.7], [0.60, 0.05, 0.20, 0, 1.00, 0.70, 0.78, 0.6], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
    sky: { paint: 1, base: [0.86, 0.93, 0.99], lights: [
      [0.25, 0.80, 0.12, 0.55, 1.00, 1.00, 1.00, 0.9], [0.95, 0.20, 0.20, 0, 0.18, 0.47, 0.93, 0.95], [0.80, 0.35, 0.22, 0, 0.55, 0.75, 0.98, 0.8],
      [0.50, 0.05, 0.20, 0, 0.94, 0.97, 1.00, 0.8], [0.10, 0.40, 0.25, 0, 0.92, 0.96, 1.00, 0.7], [0.70, 0.90, 0.25, 0, 0.75, 0.86, 0.98, 0.6], [0, 0, 0.1, 0, 0, 0, 0, 0]] },
  };
  // The painted shapes (DEC-UX-198, DEC-UX-199): many kinds of shapes and many colours painted over each other, each
  // drifting, turning, swaying or breathing at a speed of its own. Prism, by day, after a picture Max shared on 2026-11-09
  const PRISM = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uT;        // seconds, three times as fast as the clock, from a random start
    uniform vec2 uPointer;   // the eased pointer, 0 to 1 from the bottom left
    uniform float uPull;     // how present the pointer is, 0 to 1
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return 0.55 * noise(p) + 0.30 * noise(p * 2.1 + 3.7) + 0.15 * noise(p * 4.3 + 9.1); }
    vec3 hex(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
    // a soft ellipse: 1 inside, 0 outside, its edge as soft as e
    float ellipse(vec2 p, vec2 c, vec2 r, float a, float e) { float d = length(rot(a) * (p - c) / r); return 1.0 - smoothstep(1.0 - e, 1.0 + e, d); }
    float glow(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }
    void main() {
      float asp = uRes.x / uRes.y, t = uT;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = vec2(uv.x * asp, uv.y);
      // the whole field breathes: a slow warp, so that no edge is ever quite straight
      vec2 w = vec2(fbm(p * 1.3 + vec2(0.0, t * 0.021)), fbm(p * 1.3 + vec2(5.2, -t * 0.017))) - 0.5;
      vec2 q = p + 0.16 * w - 0.04 * vec2(asp, 1.0) * (uPointer - 0.5) * uPull;
      float X = q.x / asp;                                  // 0 to 1 across, whatever the window

      vec3 LILAC = hex(206.,169.,226.), MAUVE = hex(192.,169.,229.), SKY = hex(140.,197.,245.), PINK = hex(242.,176.,214.),
           ROSE = hex(240.,150.,205.), VIOLET = hex(182.,138.,245.), PERI = hex(136.,146.,247.), BUTTER = hex(248.,222.,172.),
           PEACH = hex(247.,198.,168.), CORAL = hex(242.,170.,168.), BLUSH = hex(251.,229.,238.), MINT = hex(176.,226.,222.);

      // 1 · the ground: lilac turning to mauve and sky blue along the top, blush turning to peach along the bottom
      vec3 top = mix(mix(LILAC, MAUVE, smoothstep(0.05, 0.55, X)), SKY, smoothstep(0.55, 1.0, X));
      vec3 low = mix(BLUSH, PEACH, smoothstep(0.2, 1.0, X));
      vec3 col = mix(low, top, smoothstep(0.10, 0.62, q.y));
      // 2 · the eye: a tilted ellipse with a soft halo, violet at its rim, periwinkle deep inside, drifting and turning
      vec2 cc = vec2((0.73 + 0.025 * sin(t * 0.061)) * asp, 0.52 + 0.035 * cos(t * 0.047));
      float ang = -0.45 + 0.10 * sin(t * 0.033);
      vec2 er = vec2(0.32, 0.25) * (1.0 + 0.05 * sin(t * 0.09));
      col = mix(col, mix(MAUVE, SKY, 0.4), ellipse(q, cc, er * 1.35, ang, 0.5) * 0.35);
      float eye = ellipse(q, cc, er, ang, 0.16);
      col = mix(col, mix(VIOLET, PERI, smoothstep(-0.25, 0.25, q.x - cc.x)), eye * 0.95);
      col = mix(col, PERI, ellipse(q, cc + vec2(0.06, -0.01), vec2(0.17, 0.12), ang, 0.7) * 0.9);
      // 3 · a field of pink from the left, laid over the eye: its edge an S that sways, cuts into the eye and sweeps
      //     round under it
      float edge = 0.60 + 0.06 * sin(q.y * 3.1 + 0.8 + t * 0.071) + 0.025 * sin(q.y * 7.3 - t * 0.043) + 0.32 * smoothstep(0.40, 0.05, q.y);
      float field = (1.0 - smoothstep(-0.010, 0.030, X - edge)) * smoothstep(0.98, 0.66, q.y + 0.12 * X);
      col = mix(col, PINK, field);
      // 4 · a ribbon of rose that wraps under the eye, from the pink field to the right edge
      float ry = 0.24 + 0.10 * sin(X * 4.2 + 0.9 + t * 0.052) + 0.05 * sin(X * 9.0 - t * 0.031);
      float ribbon = (1.0 - smoothstep(0.035, 0.075, abs(q.y - ry))) * smoothstep(0.30, 0.55, X);
      col = mix(col, ROSE, ribbon * 0.7 * (1.0 - 0.65 * eye * (1.0 - field)));   // it seems to pass behind the eye
      // 5 · sky blue standing along the right edge, a tall soft ellipse
      col = mix(col, SKY, ellipse(q, vec2(1.04 * asp, 0.78), vec2(0.22, 0.42), 0.15, 0.5) * 0.9);
      // 6 · warm light low down: butter in the middle, peach around it, coral in the corner
      col = mix(col, PEACH, glow(q, vec2((0.62 + 0.04 * sin(t * 0.039)) * asp, -0.04), 0.34) * 0.85);
      col = mix(col, BUTTER, glow(q, vec2((0.58 + 0.05 * sin(t * 0.044)) * asp, -0.10), 0.26) * 0.9);
      col = mix(col, CORAL, glow(q, vec2(0.97 * asp, 0.06 + 0.04 * sin(t * 0.057)), 0.26) * 0.9);
      // 7 · blush, almost white, in the bottom left corner
      col = mix(col, BLUSH, glow(q, vec2(0.10 * asp, -0.06), 0.42) * 0.9);
      // 8 · a thin arc of mint high on the right, and a lilac one crossing the top left: a different shape, a fresh colour
      float arc1 = exp(-pow((length(q - vec2(1.05 * asp, 1.25)) - (0.48 + 0.02 * sin(t * 0.05))) / 0.05, 2.0));
      col = mix(col, MINT, arc1 * 0.55);
      float arc2 = exp(-pow((length(q - vec2(-0.10 * asp, 1.30)) - (0.62 + 0.03 * sin(t * 0.041))) / 0.07, 2.0));
      col = mix(col, MAUVE, arc2 * 0.45);
      col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;
      gl_FragColor = vec4(col, 1.0);
    }`;
  // What every painted scene shares: its uniforms, noise, and the shapes it paints with.
  const HEAD = `
    precision highp float;
    uniform vec2 uRes;
    uniform float uT;        // seconds, three times as fast as the clock, from a random start
    uniform vec2 uPointer;   // the eased pointer, 0 to 1 from the bottom left
    uniform float uPull;     // how present the pointer is, 0 to 1
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    float fbm(vec2 p) { return 0.55 * noise(p) + 0.30 * noise(p * 2.1 + 3.7) + 0.15 * noise(p * 4.3 + 9.1); }
    vec3 hex(float r, float g, float b) { return vec3(r, g, b) / 255.0; }
    mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
    float ellipse(vec2 p, vec2 c, vec2 r, float a, float e) { float d = length(rot(a) * (p - c) / r); return 1.0 - smoothstep(1.0 - e, 1.0 + e, d); }
    float glow(vec2 p, vec2 c, float r) { vec2 d = p - c; return exp(-dot(d, d) / (r * r)); }
  `;

  // Afterglow, by night: black above, a great hill of red and orange rising from the bottom left, its edge a
  // red line; teal peeping in between on the right, pale peach in the bottom right
  const AFTERGLOW = HEAD + `
    void main() {
      float asp = uRes.x / uRes.y, t = uT;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = vec2(uv.x * asp, uv.y);
      vec2 w = vec2(fbm(p * 1.1 + vec2(0.0, t * 0.02)), fbm(p * 1.1 + vec2(5.2, -t * 0.016))) - 0.5;
      vec2 q = p + 0.10 * w - 0.04 * vec2(asp, 1.0) * (uPointer - 0.5) * uPull;
      float X = q.x / asp;
      vec3 BLACK = hex(6.,6.,8.), RED = hex(232.,30.,12.), RIM = hex(255.,46.,18.), ORANGE = hex(250.,104.,22.), AMBER = hex(255.,150.,52.),
           PEACH = hex(236.,184.,166.), TEAL = hex(30.,160.,156.), DEEP = hex(8.,58.,66.);
      // 1 · the night: black, deep teal low on the right
      vec3 col = BLACK;
      col = mix(col, DEEP, glow(q, vec2(1.05 * asp, 0.30), 0.55) * 0.9);
      // 2 · green-teal peeping in between the night and the hill, on the right
      col = mix(col, TEAL, glow(q, vec2((0.93 + 0.03 * sin(t * 0.05)) * asp, 0.36 + 0.04 * sin(t * 0.043)), 0.24) * 0.95);
      // 3 · the hill: a great curve of red and orange rising from the bottom left; its edge is the red line
      vec2 hc = vec2((0.26 + 0.02 * sin(t * 0.037)) * asp, -0.78 + 0.03 * sin(t * 0.051));
      float hr = length((q - hc) / vec2(1.02, 1.30)) ;                  // 1 on the edge
      float hill = 1.0 - smoothstep(0.985, 1.035, hr);
      vec3 inside = mix(RED, ORANGE, smoothstep(0.15, 0.75, X + 0.4 * (0.5 - q.y)));
      inside = mix(inside, AMBER, smoothstep(0.35, 0.85, X) * smoothstep(0.45, 0.0, q.y));
      col = mix(col, inside, hill);
      // the red line: brightest along the edge, glowing a little into the night
      float rim = exp(-pow((hr - 1.0) / 0.018, 2.0));
      col = mix(col, RIM, rim * 0.9);
      col += RED * exp(-pow(max(hr - 1.0, 0.0) / 0.06, 2.0)) * (1.0 - hill) * 0.25;
      // 4 · pale peach in the bottom right, where the hill meets the teal
      col = mix(col, PEACH, glow(q, vec2((0.96 + 0.02 * sin(t * 0.06)) * asp, 0.02), 0.30) * 0.92);
      col += (hash(gl_FragCoord.xy) - 0.5) / 100.0;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Lumen, by night: a very light yellow streak in the middle in orange, waving out to the left in magenta
  // and purple, blue towards the bottom, the dark in the bottom right, dark orange in the top right
  const LUMEN = HEAD + `
    void main() {
      float asp = uRes.x / uRes.y, t = uT;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = vec2(uv.x * asp, uv.y);
      vec2 w = vec2(fbm(p * 1.2 + vec2(0.0, t * 0.02)), fbm(p * 1.2 + vec2(5.2, -t * 0.016))) - 0.5;
      vec2 q = p + 0.14 * w - 0.04 * vec2(asp, 1.0) * (uPointer - 0.5) * uPull;
      float X = q.x / asp;
      vec3 NIGHT = hex(34.,14.,70.), PURPLE = hex(106.,46.,176.), VIOLET = hex(150.,82.,214.), MAGENTA = hex(206.,72.,128.),
           ORANGE = hex(236.,112.,40.), DARKORANGE = hex(196.,74.,26.), YELLOW = hex(252.,214.,122.), PALE = hex(255.,236.,176.),
           BLUE = hex(98.,120.,190.);
      // 1 · the dark: deep purple, darkest in the bottom right
      vec3 col = mix(PURPLE, NIGHT, smoothstep(0.2, 1.0, X * 0.6 + (1.0 - q.y) * 0.5));
      // 2 · dark orange to the top right
      col = mix(col, DARKORANGE, glow(q, vec2((0.86 + 0.03 * sin(t * 0.04)) * asp, 1.08), 0.55) * 0.95);
      // 3 · waving out to the left: magenta into purple, in a band that sways
      float wy = 0.55 + 0.10 * sin(X * 5.0 + t * 0.05) + 0.05 * sin(X * 11.0 - t * 0.037);
      col = mix(col, MAGENTA, exp(-pow((q.y - wy) / 0.20, 2.0)) * smoothstep(0.65, 0.15, X) * 0.75);
      col = mix(col, VIOLET, glow(q, vec2(0.22 * asp, 0.12 + 0.04 * sin(t * 0.045)), 0.30) * 0.7);
      // 4 · blue towards the bottom, under the light
      col = mix(col, BLUE, ellipse(q, vec2((0.66 + 0.03 * sin(t * 0.05)) * asp, 0.22), vec2(0.42, 0.16), -0.55, 0.9) * 0.85);
      // 5 · the light: orange around a very light yellow streak in the middle, tilted, breathing
      vec2 lc = vec2((0.55 + 0.03 * sin(t * 0.041)) * asp, 0.60 + 0.04 * cos(t * 0.035));
      float la = 0.95 + 0.08 * sin(t * 0.03);
      col = mix(col, ORANGE, ellipse(q, lc, vec2(0.62, 0.30), la, 0.9) * 0.9);
      col = mix(col, YELLOW, ellipse(q, lc, vec2(0.40, 0.14) * (1.0 + 0.06 * sin(t * 0.07)), la, 0.9) * 0.95);
      col = mix(col, PALE, ellipse(q, lc + vec2(-0.03, -0.02), vec2(0.22, 0.06), la, 0.9) * 0.8);
      col += (hash(gl_FragCoord.xy) - 0.5) / 70.0;       // the grain of the picture
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Cobalt, by night: the night above, and below it tints of blue, royal, azure, cyan and aqua, mixing into
  // one form; indigo and violet low on the left, magenta in the bottom right
  const COBALT = HEAD + `
    void main() {
      float asp = uRes.x / uRes.y, t = uT;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = vec2(uv.x * asp, uv.y);
      vec2 w = vec2(fbm(p * 1.4 + vec2(0.0, t * 0.022)), fbm(p * 1.4 + vec2(5.2, -t * 0.018))) - 0.5;
      vec2 q = p + 0.18 * w - 0.04 * vec2(asp, 1.0) * (uPointer - 0.5) * uPull;
      float X = q.x / asp;
      vec3 BLACK = hex(4.,4.,10.), NAVY = hex(4.,30.,96.), ROYAL = hex(10.,64.,214.), AZURE = hex(10.,120.,230.), CYAN = hex(30.,214.,248.),
           AQUA = hex(140.,240.,255.), INDIGO = hex(52.,32.,236.), VIOLET = hex(130.,40.,220.), MAGENTA = hex(228.,40.,214.),
           WINE = hex(130.,10.,96.), LILAC = hex(196.,150.,240.);
      // 1 · the night above, and a deep navy rising into it from below, its edge a slow wave
      float rise = 0.52 + 0.06 * sin(X * 3.2 + t * 0.045) + 0.04 * sin(X * 7.0 - t * 0.031) - 0.12 * X;
      vec3 col = mix(BLACK, NAVY, smoothstep(rise + 0.12, rise - 0.10, q.y));
      // 2 · tints of blue that mix into one form: royal, azure, cyan and aqua, each drifting on its own
      col = mix(col, ROYAL, glow(q, vec2((0.40 + 0.04 * sin(t * 0.05)) * asp, 0.36 + 0.03 * sin(t * 0.043)), 0.30) * 0.95);
      col = mix(col, AZURE, glow(q, vec2((0.62 + 0.04 * sin(t * 0.039)) * asp, 0.34 + 0.04 * cos(t * 0.047)), 0.26) * 0.9);
      col = mix(col, CYAN, glow(q, vec2((0.86 + 0.03 * sin(t * 0.052)) * asp, 0.42 + 0.04 * sin(t * 0.036)), 0.24) * 0.95);
      col = mix(col, AQUA, glow(q, vec2((0.93 + 0.03 * sin(t * 0.044)) * asp, 0.30 + 0.03 * cos(t * 0.05)), 0.16) * 0.85);
      // 3 · low down: indigo and violet on the left, lilac turning to magenta on the right, wine at the far left
      col = mix(col, INDIGO, glow(q, vec2((0.06 + 0.03 * sin(t * 0.041)) * asp, 0.12), 0.26) * 0.9);
      col = mix(col, VIOLET, glow(q, vec2((0.40 + 0.04 * sin(t * 0.035)) * asp, -0.02), 0.26) * 0.85);
      col = mix(col, LILAC, glow(q, vec2(0.80 * asp, 0.12 + 0.03 * sin(t * 0.048)), 0.18) * 0.6);
      col = mix(col, MAGENTA, glow(q, vec2((0.98 + 0.02 * sin(t * 0.046)) * asp, -0.04), 0.26) * 0.95);
      col = mix(col, WINE, glow(q, vec2(-0.02 * asp, 0.40 + 0.04 * sin(t * 0.04)), 0.14) * 0.8);
      col += (hash(gl_FragCoord.xy) - 0.5) / 110.0;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Midnight, by night: subtle colours of one family, night blue, indigo, violet, a purple that leans to
  // magenta, periwinkle and royal blue
  const MIDNIGHT = HEAD + `
    void main() {
      float asp = uRes.x / uRes.y, t = uT;
      vec2 uv = gl_FragCoord.xy / uRes;
      vec2 p = vec2(uv.x * asp, uv.y);
      vec2 w = vec2(fbm(p * 1.2 + vec2(0.0, t * 0.02)), fbm(p * 1.2 + vec2(5.2, -t * 0.016))) - 0.5;
      vec2 q = p + 0.16 * w - 0.04 * vec2(asp, 1.0) * (uPointer - 0.5) * uPull;
      float X = q.x / asp;
      // one family: night blue, indigo, violet, a purple that leans to magenta, periwinkle, royal blue
      vec3 NIGHT = hex(10.,10.,22.), INK = hex(18.,18.,72.), INDIGO = hex(36.,22.,140.), VIOLET = hex(92.,40.,186.),
           PLUM = hex(132.,34.,170.), PERI = hex(74.,104.,214.), ROYAL = hex(24.,40.,190.);
      vec3 col = mix(NIGHT, INK, smoothstep(0.0, 0.9, X * 0.7 + (1.0 - q.y) * 0.5));
      col = mix(col, INDIGO, glow(q, vec2((0.62 + 0.04 * sin(t * 0.04)) * asp, 0.62 + 0.04 * cos(t * 0.036)), 0.42) * 0.85);
      col = mix(col, VIOLET, glow(q, vec2((0.78 + 0.03 * sin(t * 0.047)) * asp, 0.50 + 0.04 * sin(t * 0.042)), 0.30) * 0.8);
      col = mix(col, PLUM, glow(q, vec2((0.97 + 0.02 * sin(t * 0.05)) * asp, 0.46 + 0.04 * cos(t * 0.045)), 0.20) * 0.75);
      col = mix(col, PERI, glow(q, vec2((0.42 + 0.04 * sin(t * 0.038)) * asp, 0.24 + 0.03 * sin(t * 0.05)), 0.24) * 0.75);
      col = mix(col, ROYAL, glow(q, vec2((0.50 + 0.03 * sin(t * 0.044)) * asp, -0.08), 0.32) * 0.85);
      col = mix(col, VIOLET, glow(q, vec2(0.02 * asp, 0.30 + 0.03 * sin(t * 0.04)), 0.18) * 0.45);
      col += (hash(gl_FragCoord.xy) - 0.5) / 90.0;
      gl_FragColor = vec4(col, 1.0);
    }`;

  // Two sides (DEC-UX-199): broad, soft sides of colour, often the dark one on top, a light band between them
  // and soft spheres, each drifting and breathing. A scene is only its colours and shapes; this writes its shader.
  const glf = (n) => (Number.isInteger(n) ? n.toFixed(1) : String(n));
  const rgb = (h) => `vec3(${[1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(', ')})`;
  const sides = ({ corners, stops = [], angle = [0, 0, 1], bands = [], spheres = [] }) => {
    const ground = corners
      ? `vec2 e = smoothstep(vec2(0.0), vec2(1.0), q);
    col = mix(mix(${rgb(corners[2])}, ${rgb(corners[3])}, e.x), mix(${rgb(corners[0])}, ${rgb(corners[1])}, e.x), e.y);`
      : `float s = clamp((dot(q - 0.5, vec2(${glf(+Math.cos(angle[0]).toFixed(4))}, ${glf(+Math.sin(angle[0]).toFixed(4))})) + 0.5 - ${glf(angle[1])}) / ${glf(+(angle[2] - angle[1]).toFixed(4))} + 0.03 * sin(t * 0.05 + q.x * 3.0), 0.0, 1.0) * ${glf(stops.length - 1)};
    col = ${rgb(stops[0] ?? '#000000')};` + stops.slice(1).map((c, i) => `
    col = mix(col, ${rgb(c)}, smoothstep(${glf(i)}, ${glf(i + 1)}, s));`).join('');
    const band = bands.map(([a, off, width, sway, c, k], i) => `
    { vec2 d = vec2(${glf(+Math.cos(a).toFixed(4))}, ${glf(+Math.sin(a).toFixed(4))});
      float o = dot(vec2((q.x - 0.5) * asp, q.y - 0.5), vec2(-d.y, d.x)) - (${glf(off)}) - ${glf(sway)} * sin(t * 0.045 + ${glf(2 * i)} + dot(q, d) * 2.5);
      col = mix(col, ${rgb(c)}, exp(-o * o / ${glf(+(width * width).toFixed(4))}) * ${glf(k)}); }`).join('');
    const sphere = spheres.map(([x, y, r, rim, c, k], i) => `
    { vec2 c = vec2(${glf(x)} + 0.03 * sin(t * 0.04 + ${glf(i)}), ${glf(y)} + 0.03 * cos(t * 0.035 + ${glf(+(1.7 * i).toFixed(2))}));
      float r = length(vec2((q.x - c.x) * asp, q.y - c.y)) / (${glf(r)} * (1.0 + 0.05 * sin(t * 0.06 + ${glf(i)})));
      col = mix(col, ${rgb(c)}, mix(exp(-r * r * 1.6), 1.0 - smoothstep(0.82, 1.12, r), ${glf(rim)}) * ${glf(k)}); }`).join('');
    return `${HEAD}void main() {
    float asp = uRes.x / uRes.y, t = uT;
    vec2 uv = gl_FragCoord.xy / uRes;
    vec2 w = vec2(noise(uv * 1.6 + vec2(t * 0.018, 0.0)), noise(uv * 1.6 + vec2(4.1, -t * 0.015))) - 0.5;
    vec2 q = uv + 0.12 * w - 0.03 * (uPointer - 0.5) * uPull;
    vec3 col;
    ${ground}${band}${sphere}
    col += (hash(gl_FragCoord.xy) - 0.5) / 90.0;
    gl_FragColor = vec4(col, 1.0);
  }`;
  };

  // The scenes of two sides, after pictures Max shared on 2026-11-09.
  // Cinnamon, by day: two opposite sides, the dark one on top: terracotta in the top left, dark brown in the
  // top right, cream in the bottom left, tan in the bottom right, a golden glow between them
  const CINNAMON = sides({ corners: ['#C8662E', '#4A160C', '#F3DCB2', '#9E6842'], bands: [[0.75, -0.05, 0.28, 0.05, '#E8AE66', 0.45]],
        spheres: [[0.12, 0.52, 0.42, 0, '#E9A962', 0.55], [0.96, 1.02, 0.40, 0, '#3A1208', 0.7], [0.30, -0.05, 0.40, 0, '#F6E3C0', 0.6]] });
  // Evening, by day: a dusk sky, the dark on top: deep indigo, blue, lilac, blush, sand and orange from top
  // to bottom
  const EVENING = sides({ stops: ['#E48650', '#ECC79C', '#E7D0D8', '#BDB3EA', '#7086C8', '#3A4A84'], angle: [1.75, 0.04, 0.98],
        spheres: [[0.05, 1.05, 0.45, 0, '#2A3466', 0.45], [0.95, 0.85, 0.40, 0, '#3E62A8', 0.4]] });
  // Citrus, by day: blue on the left, a band of cream, gold in the top right and coral red in the bottom right
  const CITRUS = sides({ corners: ['#4C82C4', '#F0B250', '#8FB4DC', '#E2583E'], bands: [[1.25, -0.22, 0.34, 0.06, '#EEE6E2', 0.8]],
        spheres: [[0.92, 0.10, 0.45, 0, '#E5553C', 0.6], [0.78, 0.95, 0.35, 0, '#F2B84C', 0.5]] });
  // Orchid, by day: almost white with blush in the top left, orchid on the right, ice blue in the bottom left
  const ORCHID = sides({ corners: ['#F7EFF8', '#DDB0E4', '#CFE2F2', '#BC80CE'], bands: [[2.2, 0.05, 0.30, 0.05, '#F3E6F4', 0.55]],
        spheres: [[0.95, 0.30, 0.45, 0, '#B97ACB', 0.5], [0.05, 0.05, 0.40, 0, '#C6DCF1', 0.55]] });
  // Tide, by day: deep blue in the top left, a band of cream on the diagonal, an orange sphere in the bottom
  // right
  const TIDE = sides({ corners: ['#2558A8', '#A6C6EA', '#3E74C0', '#F6782C'], bands: [[0.62, 0.02, 0.34, 0.05, '#EDE4DA', 0.72]],
        spheres: [[0.88, 0.12, 0.42, 1, '#F7934E', 0.55], [0.40, 0.88, 0.40, 0, '#CADFF4', 0.55], [0.0, 1.05, 0.30, 0, '#1A4A9A', 0.6]] });
  const PAINTED = { prism: PRISM, cinnamon: CINNAMON, evening: EVENING, citrus: CITRUS, orchid: ORCHID, tide: TIDE, afterglow: AFTERGLOW, lumen: LUMEN, cobalt: COBALT, midnight: MIDNIGHT };
  const shader = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
  const build = fragment => {
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, fragment));
    gl.bindAttribLocation(program, 0, 'aPos');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { console.warn('?bg=flow: WebGL could not build the gradient.', gl.getProgramInfoLog(program)); return null; }
    const u = name => gl.getUniformLocation(program, name);
    return { program, uA: u('uA'), uT: u('uT'), uRes: u('uRes'), uPointer: u('uPointer'), uPull: u('uPull'), uBase: u('uBase'), uPaint: u('uPaint'), uL: u('uL'), uC: u('uC') };
  };
  const day = build(DAY), night = build(NIGHT), lights = build(LIGHTS);
  // A painted scene is built the first time it is shown
  const painted = {}, paint = id => PAINTED[id] && (painted[id] ??= build(PAINTED[id]));
  // Its clock runs three times as fast as the seconds, from a random start, so it starts at a random moment
  const paintStart = Math.random() * 1000;
  if (!day || !night || !lights) return fallback();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const grain = Object.assign(document.createElement('div'), { className: 'bg-grain' });
  canvas.setAttribute('aria-hidden', 'true'); grain.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas, grain);

  // The pointer, when it is a mouse: the field leans towards it and the band bends towards it, eased over seconds, so a
  // passing mouse barely stirs it; it settles back when the mouse leaves the window. Not with reduced motion
  const pointer = { x: 0.5, y: 0.5, pull: 0, tx: 0.5, ty: 0.5, tpull: 0, t: 0 };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    addEventListener('pointermove', e => { if (e.pointerType === 'mouse') Object.assign(pointer, { tx: e.clientX / innerWidth, ty: 1 - e.clientY / innerHeight, tpull: 1 }); });
    document.documentElement.addEventListener('mouseleave', () => { pointer.tpull = 0; });
    addEventListener('blur', () => { pointer.tpull = 0; });
  }
  const ease = t => {
    const dt = Math.min(0.1, Math.max(0, (t - pointer.t) / 1000)); pointer.t = t;
    const k = 1 - Math.exp(-dt / 1.8), kPull = 1 - Math.exp(-dt / 3);
    pointer.x += (pointer.tx - pointer.x) * k; pointer.y += (pointer.ty - pointer.y) * k; pointer.pull += (pointer.tpull - pointer.pull) * kPull;
  };
  let seconds = 0;
  // No loop (DEC-UX-109): each movement turns at a speed of its own, between three quarters and one and a third of its
  // usual one, from a random start; their speeds share no common beat, so the field never repeats, and it differs every
  // time Data Hub starts
  const TURN = Math.PI * 2, rnd = (lo, hi) => lo + Math.random() * (hi - lo);
  const base = [1, 2, 1, 3].map(k => k * TURN / PERIOD);
  const speed = base.map(w => w * rnd(0.75, 1.33)), start = base.map(() => rnd(0, TURN));
  // Each light of a scene drifts on two axes, breathes, and its arc swells, each with a period of 8 to 18 seconds
  const wobble = () => ({ w: Array.from({ length: 4 }, () => TURN / rnd(8, 18)), o: Array.from({ length: 4 }, () => rnd(0, TURN)) });
  const motion = Object.fromEntries(Object.keys(SCENES).map(k => [k, SCENES[k].lights.map(wobble)]));
  const L = new Float32Array(28), C = new Float32Array(28);
  const draw = s => {
    const bg = document.documentElement.dataset.bg, scene = SCENES[bg], art = paint(bg);
    if (art) {
      gl.useProgram(art.program);
      gl.uniform2f(art.uRes, canvas.width, canvas.height);
      gl.uniform1f(art.uT, paintStart + 3 * s);
      gl.uniform2f(art.uPointer, pointer.x, pointer.y);
      gl.uniform1f(art.uPull, pointer.pull);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    if (scene) {
      gl.useProgram(lights.program);
      gl.uniform2f(lights.uRes, canvas.width, canvas.height);
      gl.uniform3f(lights.uBase, ...scene.base);
      gl.uniform1f(lights.uPaint, scene.paint);
      scene.lights.forEach(([x, y, r, arc, cr, cg, cb, k], i) => {
        const m = motion[bg][i], f = j => Math.sin(m.o[j] + m.w[j] * s);
        // The pointer draws every light a little towards it
        const lx = x + 0.10 * f(0) + 0.05 * (pointer.x - x) * pointer.pull, ly = y + 0.08 * f(1) + 0.05 * (pointer.y - y) * pointer.pull;
        L.set([lx, ly, r * (1 + 0.18 * f(2)), arc ? arc * (1 + 0.08 * f(3)) : 0], i * 4); C.set([cr, cg, cb, k], i * 4);
      });
      gl.uniform4fv(lights.uL, L); gl.uniform4fv(lights.uC, C);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return;
    }
    const g = document.documentElement.dataset.theme === 'dark' ? night : day;
    gl.useProgram(g.program);
    gl.uniform2f(g.uRes, canvas.width, canvas.height);
    const a = speed.map((w, i) => (start[i] + w * s) % TURN); gl.uniform4f(g.uA, a[0], a[1], a[2], a[3]);
    gl.uniform2f(g.uPointer, pointer.x, pointer.y);
    gl.uniform1f(g.uPull, pointer.pull);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(innerWidth * dpr * RESOLUTION));
    canvas.height = Math.max(1, Math.round(innerHeight * dpr * RESOLUTION));
    gl.viewport(0, 0, canvas.width, canvas.height);
    draw(seconds);
  };
  addEventListener('resize', resize);
  resize();
  new MutationObserver(() => draw(seconds)).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-bg'] });
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let last = -Infinity;
  const frame = t => {
    if (still.matches) return;
    requestAnimationFrame(frame);
    if (t - last < 1000 / FPS) return;
    ease(t); last = t; seconds = t / 1000; draw(seconds);
  };
  requestAnimationFrame(frame);
  still.addEventListener?.('change', () => { if (!still.matches) requestAnimationFrame(frame); });
  // Prototype only: show the frame at a given second
  window.flowAt = s => { seconds = s; draw(s); };
  window.flowPointer = (x, y, pull = 1) => { Object.assign(pointer, { x, y, pull, tx: x, ty: y, tpull: pull }); draw(seconds); };
})();

// Adding Resources, step 2: a field maps to nothing, to `is` or to a relation type; "No mapping" hides the identity.
// A list on a relation type that holds one is refused on the spot; ?mismatch shows it. The filter shows only the mapped
// fields (DEC-RC-05, DEC-UX-58)
document.querySelectorAll('.rel-row .rel-map').forEach(s => s.addEventListener('change', () => {
  const row = s.closest('.rel-row');
  row.dataset.map = s.value === 'none' ? 'none' : s.value === 'is' ? 'is' : 'rel';
  row.querySelector('.rel-ref').hidden = s.value === 'none';
  const error = row.querySelector('.rel-error');
  if (!error) return;
  const mismatch = row.dataset.array === 'true' && s.selectedOptions[0].dataset.card === 'one';
  error.hidden = !mismatch;
  error.querySelector('code.t').textContent = s.selectedOptions[0].textContent;
  row.toggleAttribute('data-mismatch', mismatch);
  const card = row.querySelector('.rel-card');
  if (card) card.hidden = mismatch;
}));
document.querySelectorAll('[data-rel-filter]').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('[data-rel-filter]').forEach(o => o.classList.toggle('on', o === b));
  document.querySelectorAll('.rel-row').forEach(r => { r.hidden = b.dataset.relFilter === 'set' && r.dataset.map === 'none'; });
}));
if (new URLSearchParams(location.search).has('mismatch')) {
  const demo = document.querySelector('[data-mismatch-demo]');
  if (demo) { demo.value = 'placedIn'; demo.dispatchEvent(new Event('change')); }
}

// Adding a Resource, step 2: the model type chosen goes on as ?type=, and the foot says what it asks for (DEC-UX-262)
// Without a suggestion no card is chosen and "Next" waits; ?suggested shows the Domain Model saying it (FR-AR-20, DEC-RC-25)
document.querySelectorAll('input[name="model-type"]').forEach(i => i.addEventListener('change', () => {
  const foot = document.getElementById('type-foot'), next = document.getElementById('type-next');
  if (foot) foot.innerHTML = `<code>${i.value}</code> · asks for ${i.dataset.asks}`;
  if (next) { next.href = `collection-add-grain.html?type=${i.value}`; next.classList.remove('is-disabled'); next.setAttribute('aria-disabled', 'false'); }
}));
// Opened by "Change model type" on the Overview (FR-RC-28, DEC-UX-263): without the first step, the model type it has now
// marked, what changing drops, and "Next" waiting for another one
(() => {
  const now = new URLSearchParams(location.search).get('change');
  const box = document.getElementById('type-change');
  if (!now || !box) return;
  box.hidden = false;
  document.getElementById('type-now').textContent = now;
  const steps = document.querySelector('.sheet-steps');
  steps.firstElementChild.remove();
  steps.firstElementChild.remove();
  document.getElementById('sheet-title').textContent = 'Change the model type of Credit simulations';
  const current = document.querySelector(`input[name="model-type"][value="${now}"]`);
  if (current) {
    current.checked = true;
    current.closest('.type-pick').querySelector('.type-head').insertAdjacentHTML('beforeend', '<span class="rel-src"><i class="ph ph-check"></i>Now</span>');
  }
  document.getElementById('type-foot').textContent = 'Choose another model type';
  document.querySelectorAll('input[name="model-type"]').forEach(i => i.addEventListener('change', () => {
    const next = document.getElementById('type-next');
    const same = i.value === now;
    next.classList.toggle('is-disabled', same);
    next.setAttribute('aria-disabled', same ? 'true' : 'false');
  }));
})();
if (document.getElementById('type-suggested') && new URLSearchParams(location.search).has('suggested')) {
  document.getElementById('type-suggested').hidden = false;
  document.querySelectorAll('.type-sug').forEach(e => { e.hidden = false; });
  const event = document.querySelector('input[name="model-type"][value="event"]');
  event.checked = true;
  event.dispatchEvent(new Event('change'));
}

// Adding a Resource, step 3: the grain and storage show the model type chosen, and pass it on to step 4 (DEC-UX-262)
(() => {
  const next = document.getElementById('grain-next');
  if (!next) return;
  const type = new URLSearchParams(location.search).get('type') || 'event';
  next.href = `collection-add-relations.html?type=${encodeURIComponent(type)}`;
  const chip = document.getElementById('grain-type');
  if (chip) chip.textContent = type;
  // `other` has no fields of its own: its sentence is "One row per", so here it is required (DEC-RC-21)
  const sentence = document.querySelector('.rel-grain-text');
  if (type === 'other' && sentence) sentence.insertAdjacentHTML('afterend', '<span class="req">Required for <code>other</code></span>');
})();

// Adding a Resource, step 4: the model type chosen (?type=, event by default) asks for fields, chosen in the field table,
// in the column "For the <type>": a field is offered only the roles its type fits, and a role held by one field moves when
// it is chosen on another. The block on top lists what the model type needs, chosen or still missing; "Add Resource" stays
// greyed until every required one is chosen, and the foot says which (FR-CO-44)
(() => {
  const table = document.querySelector('.rel-table.with-role');
  if (!table) return;
  const byId = id => document.getElementById(id);
  const TYPES = {
    event: { def: 'One row per thing that happened, at one moment.', roles: [
      { key: 'when', label: 'When it happened', fits: ['date'], need: 'Required', one: true }] },
    state: { def: 'One row per thing as it is now, or as it was at a moment.', roles: [
      { key: 'about', label: 'What it is about', fits: ['id'], need: 'Required', one: true },
      { key: 'created', label: 'Created at', fits: ['date'], need: 'Required', one: true },
      { key: 'updated', label: 'Updated at', fits: ['date'], need: 'Required', one: true },
      { key: 'asof', label: 'As of when', fits: ['date'], need: 'Optional: for a state that keeps its history', one: true }] },
    fact: { def: 'One row per business occurrence, with measures to add up.', roles: [
      { key: 'when', label: 'When it occurred', fits: ['date'], need: 'Required', one: true },
      { key: 'measure', label: 'Measure', line: 'Measures', fits: ['number'], need: 'At least one' }] },
    dimension: { def: 'One row per thing that describes others.', roles: [
      { key: 'describes', label: 'What it describes', fits: ['id'], need: 'Required', one: true }] },
    aggregate: { def: 'One row per group, with its counts or sums already made.', roles: [
      { key: 'group', label: 'Grouped by', fits: ['id', 'text'], need: 'At least one' },
      { key: 'period', label: 'Period', fits: ['date'], need: 'When grouped by time', one: true },
      { key: 'sum', label: 'Count or sum, adds up', line: 'Counts and sums', fits: ['number'], need: 'Every number field', counts: true },
      { key: 'unique', label: 'Unique count, never added up', fits: ['number'], counts: true, noLine: true }] },
    other: { def: 'None of the five model types. Its sentence is "One row per", in the step before.', roles: [] },
  };
  const SUGGEST = {
    event: { collectorDatetime: ['when', 'From the Domain Model'] },
    state: { homeLoanSimulationId: ['about', 'Suggested from its mapping is'] },
    fact: { collectorDatetime: ['when', 'Suggested from the partition column'], creditAmount: ['measure', 'Suggested: a number'] },
    dimension: {},
    aggregate: { listingId: ['group', 'Suggested from the Grain'], collectorDatetime: ['period', 'Suggested from the partition column'],
      creditAmount: ['sum', 'Suggested: a number'] },
    other: {},
  };
  const asked = new URLSearchParams(location.search).get('type');
  const type = asked in TYPES ? asked : 'event';
  const roles = TYPES[type].roles, article = /^[aeiou]/.test(type) ? 'an' : 'a';
  byId('type-chip').textContent = type;
  byId('type-def').textContent = TYPES[type].def;
  byId('role-head').textContent = `For the ${type}`;
  table.classList.toggle('no-role', !roles.length);
  const rows = [...table.querySelectorAll('.rel-row')];
  const fieldOf = r => r.querySelector('.rel-field code').textContent;
  const roleOf = r => r.querySelector('.rel-role');
  const source = {};
  rows.forEach(r => {
    const fits = roles.filter(o => o.fits.includes(r.dataset.ftype)), sel = roleOf(r);
    sel.innerHTML = '<option value="">—</option>' + fits.map(o => `<option value="${o.key}">${o.label}</option>`).join('');
    sel.disabled = !fits.length;
    const s = SUGGEST[type][fieldOf(r)];
    if (s && fits.some(o => o.key === s[0])) { sel.value = s[0]; source[s[0]] = s[1]; }
  });
  const list = byId('need-list'), add = byId('add-resource'), why = byId('add-why'), ready = why.innerHTML;
  const render = () => {
    rows.forEach(r => roleOf(r).classList.toggle('set', !!roleOf(r).value));
    const chosen = key => rows.filter(r => roleOf(r).value === key).map(fieldOf);
    let missing = null;
    list.innerHTML = roles.filter(o => !o.noLine).map(o => {
      const fields = o.counts ? roles.filter(c => c.counts).flatMap(c => chosen(c.key)) : chosen(o.key);
      const unmarked = o.counts ? rows.filter(r => r.dataset.ftype === 'number' && !roleOf(r).value).map(fieldOf) : [];
      const required = o.need === 'Required' || o.need === 'At least one' || o.need === 'Every number field';
      const state = fields.length && !unmarked.length ? 'ok' : required ? 'missing' : 'optional';
      const label = o.line || o.label;
      if (state === 'missing' && !missing) missing = label.toLowerCase();
      const icon = { ok: 'ph-check-circle', missing: 'ph-warning-circle', optional: 'ph-circle-dashed' }[state];
      const what = unmarked.length
        ? `<span class="meta">Not marked yet: ${unmarked.map(f => `<code>${f}</code>`).join(', ')}, in the column “For the ${type}” below</span>`
        : fields.length
        ? fields.map(f => `<span class="code-chip">${f}</span>`).join('') + (source[o.key] ? `<span class="rel-src">${source[o.key]}</span>` : '')
        : `<span class="meta">Not chosen: pick it in the column “For the ${type}” below</span>`;
      return `<div class="need-line ${state}"><i class="ph ${icon}" aria-hidden="true"></i><b>${label}</b>${what}<span class="req">${o.need}</span></div>`;
    }).join('');
    // `other` has no fields of its own: it shows the sentence of "One row per" from the step before (DEC-RC-21)
    if (type === 'other') list.innerHTML = '<div class="need-line ok"><i class="ph ph-check-circle" aria-hidden="true"></i><b>One row per</b><span class="code-chip">generated simulation</span><span class="rel-src">From the step before</span><span class="req">Required</span></div>';
    add.classList.toggle('is-disabled', !!missing);
    add.setAttribute('aria-disabled', missing ? 'true' : 'false');
    why.innerHTML = missing ? `Choose ${missing} first: ${article} <code>${type}</code> needs it` : ready;
  };
  rows.forEach(r => roleOf(r).addEventListener('change', e => {
    const o = roles.find(x => x.key === e.target.value);
    if (o?.one) rows.forEach(x => { if (roleOf(x) !== e.target && roleOf(x).value === o.key) roleOf(x).value = ''; });
    if (o) source[o.key] = 'Chosen here';
    render();
  }));
  render();
})();

// The editor of Query folds every CTE to its first line, as a code editor does: the arrow in the gutter folds or unfolds
// one, "⋯ n lines" unfolds it, and Fold all in the quick window folds them together (DEC-UX-248); the line numbers keep their count
const sqlEditor = document.querySelector('.sql-editor');
if (sqlEditor) {
  const starts = () => [...sqlEditor.querySelectorAll('[data-fold-start]')];
  const fold = (start, folded) => {
    const name = start.dataset.foldStart;
    start.classList.toggle('folded', folded);
    const arrow = start.querySelector('.ln-fold');
    arrow.setAttribute('aria-expanded', !folded); arrow.setAttribute('aria-label', (folded ? 'Unfold ' : 'Fold ') + name);
    start.querySelectorAll('.fold-ph, .fold-close').forEach(el => { el.hidden = !folded; });
    sqlEditor.querySelectorAll(`[data-fold-in="${name}"]`).forEach(line => { line.hidden = folded; });
  };
  sqlEditor.addEventListener('click', e => {
    const start = e.target.closest('.ln-fold, .fold-ph')?.closest('[data-fold-start]');
    if (start) fold(start, !start.classList.contains('folded'));
  });
  window.foldAllCtes = () => { const folded = starts().some(s => !s.classList.contains('folded')); starts().forEach(s => fold(s, folded)); };
  // The suggestions: a click in the SQL opens them where the cursor is, as typing would; a click beside them or Escape closes them
  const suggest = sqlEditor.querySelector('.suggest');
  document.addEventListener('click', e => { if (suggest) suggest.hidden = !sqlEditor.contains(e.target) || !!e.target.closest('button, .sql-param.undefined'); });
  document.addEventListener('keydown', e => { if (suggest && e.key === 'Escape') suggest.hidden = true; });
}

// What keeps a query from running (Proposal): an @name in the SQL that is not a Parameter, or a table that is not one of
// the Resources of the query. Both stand out in the SQL, a folded CTE shows it on its "⋯ n lines", and the bar at the
// foot says so in place of the Pre-flight, with Run off. A table outside the Resources also shows next to them, with
// "Add it to this query" (DEC-UX-287)
let removedRes = null;
// A Resource that requires a partition filter blocks a query without one, and offers to add it (?pf=nofilter)
let noFilter = new URLSearchParams(location.search).get('pf') === 'nofilter';
const syncRun = () => {
  const btn = document.getElementById('run-btn'), editor = document.querySelector('.sql-editor');
  if (!btn || !editor) return;
  const live = sel => [...editor.querySelectorAll(sel)].filter(el => !el.closest('.ln.off'));
  const scope = new Set([...document.querySelectorAll('#scope-chips [data-res]:not([hidden])')].map(c => c.dataset.res));
  // A table Data Hub knows that is no Resource is no error for a power user (DEC-UX-220)
  // nor, since DEC-SR-50, any other table BigQuery has in the project of Data Hub (data-known="bq"); one it does not have stays an error
  live('.sql-key[data-table]').forEach(t => { const out = !scope.has(t.dataset.table) && !t.dataset.known && !t.dataset.missing; t.classList.toggle('outside', out || !!t.dataset.missing); t.title = t.dataset.missing ? 'Not a table in BigQuery' : out ? 'Not a resource of this query' : t.dataset.known === 'bq' ? 'Select it for its info: what BigQuery knows of it' : t.dataset.known ? 'Select it for its info: what dbt and BigQuery know of it' : 'Select it for its info: its Summary'; });
  const missing = [...new Set(live('.sql-key[data-missing]').map(t => t.dataset.table))];
  const known = [...new Set(live('.sql-key[data-known]').map(t => t.dataset.table + '|' + t.dataset.known))].map(k => k.split('|'));
  const tables = [...new Set(live('.sql-key.outside:not([data-missing])').map(t => t.dataset.table))];
  const params = [...new Set(live('.sql-param.undefined').map(t => t.dataset.param))];
  editor.querySelectorAll('[data-fold-start]').forEach(st => st.classList.toggle('has-error',
    [...editor.querySelectorAll(`[data-fold-in="${st.dataset.foldStart}"]:not(.off)`)].some(l => l.querySelector('.sql-key.outside, .sql-param.undefined'))));
  const out = document.getElementById('scope-outside');
  if (out) out.innerHTML = tables.map(t => `<span class="scope-chip outside"><i class="ph-fill ph-warning"></i><span class="mono">${t}</span> is not a resource of this query`
    + (t === removedRes ? '' : `<button class="text-link" type="button" data-add-res="${t}">Add it to this query</button>`) + '</span>').join('')
    + known.map(([t, layer]) => layer === 'bq'
      // A table only BigQuery knows (DEC-UX-368): the same quiet dashed chip, a database for the cube of a dbt model
      ? `<span class="scope-chip known" data-known="bq" title="Not in dbt · a table BigQuery has that no dbt project Data Hub follows knows, or not yet; no Resource, so no Owner, Level or Publication. Select its name in the SQL, then Info, for what BigQuery knows of it"><i class="ph ph-database kind-icon" role="img" aria-label="Table in BigQuery"></i><span class="mono">${t}</span></span>`
      : `<span class="scope-chip known" title="${layer} · a table Data Hub knows from a dbt project it follows; no Resource, so no Owner, Level or Publication. Select its name in the SQL, then Info, for what dbt and BigQuery know of it"><i class="ph ph-cube kind-icon" role="img" aria-label="Model"></i><span class="mono">${t}</span></span>`).join('');
  const knownLine = document.getElementById('q-known');
  if (knownLine) { knownLine.hidden = !known.length; knownLine.querySelector('.mono').textContent = known.map(([t]) => t).join(', '); }
  // ...and it cannot become a Lens: "Make it a lens" is greyed (DEC-LE-22)
  document.querySelectorAll('a.btn-primary[href="lens-new.html"]').forEach(a => { a.classList.toggle('is-off', known.length > 0); a.setAttribute('aria-disabled', String(known.length > 0)); });
  const notes = [];
  if (tables.length) notes.push(`${tables.map(t => `<span class="mono">${t}</span>`).join(', ')} ${tables.length > 1 ? 'are' : 'is'} not a resource of this query.`);
  if (missing.length) notes.push(`${missing.map(t => `<span class="mono">immoscoop-dataplatform-398214.dbt_prod_intermediate.${t}</span>`).join(', ')} is not a table in BigQuery: it does not exist, or it is in another project than that of Data Hub.`);
  if (params.length) notes.push(`${params.map(n => `<span class="mono">@${n}</span>`).join(', ')} ${params.length > 1 ? 'are' : 'is'} in the query, but not a parameter.`);
  if (noFilter) notes.push('Weekly lead volume requires a filter on its partition column, <span class="mono">week_start</span>.');
  btn.disabled = notes.length > 0;
  // One line: the Pre-flight or what stops the query, cross-fading (DEC-UX-154).
  document.getElementById('run-pf').classList.toggle('shown', !notes.length);
  document.getElementById('run-note').classList.toggle('shown', notes.length > 0);
  document.getElementById('run-note-text').innerHTML = notes.join(' ');
  document.querySelector('[data-define-first]').hidden = !params.length;
  document.querySelector('[data-add-filter]').hidden = !noFilter;
};

// Above 1 GB Run sends the query to the Data Team (?pf=request, DEC-UX-116): a pop-out over the bar says why, with an
// optional word for them, and Send. Once sent, the bar says since when it waits, and the query in the panel says so too
if (new URLSearchParams(location.search).get('pf') === 'request' && document.getElementById('run-btn')) {
  const btn = document.getElementById('run-btn'), pop = document.getElementById('request-pop'), anchor = btn.closest('.run-anchor');
  // Here @leadChannel is a Parameter already, so nothing else keeps the query from running
  const data = document.getElementById('param-data');
  data.textContent = JSON.stringify([...JSON.parse(data.textContent), { name: 'leadChannel', kind: 'choice', value: 'Form', list: ['Form', 'Phone', 'Email', 'Chat'] }]);
  document.querySelector('#run-pf .gauge-fill').style.width = '100%';
  document.querySelector('#run-pf > .meta:last-child').innerHTML = 'All 312 partitions of Weekly lead volume, through <span class="mono">week_start</span>';
  btn.innerHTML = '<i class="ph ph-paper-plane-tilt" style="font-size:14px"></i>Send to the Data Team<span class="run-gb">4.8 GB</span>';
  btn.addEventListener('click', () => { pop.hidden = !pop.hidden; anchor.classList.toggle('requesting', !pop.hidden); });
  document.getElementById('request-send').addEventListener('click', () => {
    pop.hidden = true; anchor.hidden = true; document.getElementById('run-wait').hidden = false;
    document.querySelector('.q-item.current')?.insertAdjacentHTML('beforeend', '<span class="pill" style="color:var(--signal-urgent)">To the Data Team</span>');
  });
}

// Run never waits for the Pre-flight (?pf=unchecked, DEC-UX-280): while the Pre-flight of what was just typed has not
// come back, the bar says "not checked yet" and Run stays on as "Run". A click checks the query first and then does what
// the Pre-flight says: here it reads 840 MB, so the button turns red to "Approve and run" with the focus, and a second
// click runs it. Up to 100 MB the first click runs it and shows the result
if (new URLSearchParams(location.search).get('pf') === 'unchecked' && document.getElementById('run-btn')) {
  const btn = document.getElementById('run-btn'), pf = document.getElementById('run-pf');
  const gauge = pf.querySelector('.run-gauge'), line = pf.querySelector('.meta:last-child');
  const was = { btn: btn.innerHTML, line: line.innerHTML };
  // Here @leadChannel is a Parameter already, so nothing else keeps the query from running
  const data = document.getElementById('param-data');
  data.textContent = JSON.stringify([...JSON.parse(data.textContent), { name: 'leadChannel', kind: 'choice', value: 'Form', list: ['Form', 'Phone', 'Email', 'Chat'] }]);
  gauge.hidden = true;
  line.textContent = 'not checked yet';
  btn.classList.remove('high');
  btn.innerHTML = '<i class="ph-fill ph-play" style="font-size:14px"></i>Run';
  btn.addEventListener('click', (event) => {
    if (btn.dataset.checked) return;
    event.stopImmediatePropagation();
    btn.dataset.checked = 'yes';
    btn.disabled = true;
    line.textContent = 'checking…';
    setTimeout(() => {
      gauge.hidden = false;
      line.innerHTML = was.line;
      btn.classList.add('high');
      btn.innerHTML = was.btn;
      btn.disabled = false;
      btn.focus();
    }, 600);
  }, true);
}

// The Parameters of a query (Proposal). Each has a name, a kind from the standard list and a value: a value such as
// 2026-10-25, or an SQL function such as DATE_TRUNC(CURRENT_DATE(), YEAR), worked out at every run. Under the query
// they fold open and shut; they are made and changed in a floating window that moves by its head. A Parameter that is
// not in the SQL is grey: it is not sent. An @name in the SQL that is not a Parameter stands out, in the SQL and under
// it, and keeps the query from running, as BigQuery would refuse it; a click on it defines it
// The box of the SQL folds open and shut, as the Parameters do (DEC-UX-76)
const sqlBox = document.getElementById('sql-box');
if (sqlBox) {
  const foldSql = open => { sqlBox.classList.toggle('open', open); sqlBox.querySelector('.pbox-toggle').setAttribute('aria-expanded', open); };
  sqlBox.querySelector('.sql-head').addEventListener('click', e => { if (!e.target.closest('button') || e.target.closest('.pbox-toggle')) foldSql(!sqlBox.classList.contains('open')); });
}
const pbox = document.getElementById('param-box');
if (pbox) {
  const KINDS = {
    date: ['Date', 'ph-calendar-blank', 'DATE'], period: ['Period', 'ph-calendar-dots', '2 × DATE'], number: ['Whole number', 'ph-hash', 'INT64'],
    decimal: ['Decimal number', 'ph-percent', 'NUMERIC'], text: ['Text', 'ph-text-aa', 'STRING'], choice: ['Choice', 'ph-list-bullets', 'STRING'],
    several: ['Several choices', 'ph-list-checks', 'ARRAY<STRING>'], yesno: ['Yes or no', 'ph-toggle-left', 'BOOL'],
  };
  const HINTS = {
    date: 'A date, such as 2026-01-01, or an SQL function, such as DATE_TRUNC(CURRENT_DATE(), YEAR).',
    number: 'A number, such as 10, or an SQL function.', decimal: 'A number, such as 350000.50, or an SQL function.',
    text: 'A text, such as 8000, or an SQL function.',
  };
  // What a function gives today; in the app BigQuery works it out, which reads nothing
  const GIVES = new Map([...document.querySelectorAll('#pm-date-fns option')].map(o => [o.value.replace(/\s+/g, '').toUpperCase(), o.dataset.gives]));
  const params = JSON.parse(document.getElementById('param-data').textContent);
  const $ = id => document.getElementById(id);
  const pm = $('pm'), nameIn = $('pm-name'), kindsBox = $('pm-kinds');
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const day = iso => new Date(iso + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const fnIcon = '<i class="ph ph-function" aria-label="Function"></i>';
  const isFn = v => String(v).includes('(');
  const names = p => p.kind === 'period' ? [p.name + '_from', p.name + '_to'] : [p.name];
  const shown = p => p.kind === 'several' ? p.value.join(', ') || 'none' : p.kind === 'period' ? `${p.value} → ${p.to}` : String(p.value);
  // A date value in words: a function gives a date today, a date is itself
  const dateOf = v => { const g = GIVES.get(v.replace(/\s+/g, '').toUpperCase()) || (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null); return g ? day(g) : null; };
  const gives = p => {
    if (p.kind === 'date' && isFn(p.value)) return fnIcon + (dateOf(p.value) ? dateOf(p.value) + ' today' : 'worked out at every run');
    if (p.kind === 'period' && (isFn(p.value) || isFn(p.to))) return fnIcon + `${dateOf(p.value) || '…'} to ${dateOf(p.to) || '…'} today`;
    return '';
  };
  // Where an @name is in the SQL: the line it is first on
  const inSql = () => {
    const at = new Map();
    document.querySelectorAll('.sql-editor .sql-param[data-param]').forEach(s => { if (!at.has(s.dataset.param)) at.set(s.dataset.param, +s.closest('.ln').querySelector('.ln-no').textContent); });
    return at;
  };
  const lineOf = (p, at) => names(p).map(n => at.get(n)).find(Boolean);
  const missing = at => { const known = new Set(params.flatMap(names)); return [...at.keys()].filter(n => !known.has(n)); };

  const render = () => {
    const at = inSql(), undef = missing(at);
    document.querySelectorAll('.sql-editor .sql-param[data-param]').forEach(s => {
      const u = undef.includes(s.dataset.param);
      s.classList.toggle('undefined', u); s.title = u ? 'Not among the parameters: click to define it' : '';
    });
    $('pbox-summary').innerHTML = params.map(p => {
      const line = lineOf(p, at), g = gives(p);
      return `<button class="pchip${line ? '' : ' unused'}" data-edit="${p.name}" title="${line ? 'In the query on line ' + line : 'Not in the query'}"><span class="mono">@${p.name}</span><span>${g ? g.replace(' today', '') : esc(shown(p))}</span></button>`;
    }).join('') + undef.map(n => `<button class="pchip undefined" data-define="${n}" title="In the query, not a parameter: click to define it"><i class="ph-fill ph-warning"></i><span class="mono">@${n}</span><span>not defined</span></button>`).join('');
    $('ptiles').innerHTML = params.map(p => {
      const line = lineOf(p, at), [kind, icon] = KINDS[p.kind], g = gives(p);
      return `<button class="ptile${line ? '' : ' unused'}" data-edit="${p.name}"><span class="ptile-head"><span class="mono">@${p.name}</span><span class="kind-chip"><i class="ph ${icon}"></i>${kind}</span></span>`
        + `<span class="ptile-value" title="${esc(shown(p))}">${esc(shown(p))}</span>${g ? `<span class="ptile-gives">${g}</span>` : ''}`
        + `<span class="ptile-state">${line ? 'In the query on line ' + line : 'Not in the query: it is not sent'}</span></button>`;
    }).join('') + undef.map(n => `<button class="ptile undefined" data-define="${n}"><span class="ptile-head"><i class="ph-fill ph-warning"></i><span class="mono">@${n}</span></span>`
      + `<span class="ptile-state">In the query on line ${at.get(n)}, but not a parameter. Define it</span></button>`).join('');
    syncRun();
  };

  // The box folds open and shut by its head; its chips and tiles open the window
  const fold = open => { pbox.classList.toggle('open', open); pbox.querySelector('.pbox-toggle').setAttribute('aria-expanded', open); };
  pbox.querySelector('.pbox-head').addEventListener('click', e => { if (!e.target.closest('button') || e.target.closest('.pbox-toggle')) fold(!pbox.classList.contains('open')); });

  // The window holds one Parameter: the one chosen, or a new one
  let current = null;
  kindsBox.innerHTML = Object.entries(KINDS).map(([k, [n, icon, type]]) => `<button class="kind-opt" type="button" role="radio" aria-checked="false" data-kind="${k}" title="${type}"><i class="ph ${icon}"></i>${n}</button>`).join('');
  // The list of a Choice is typed, one value a line; a list from a column comes later (DEC-UX-117)
  const values = () => $('pm-typed').value.split('\n').map(v => v.trim()).filter(Boolean);
  const fillList = (value, kind) => {
    const vals = values();
    $('pm-pick').innerHTML = vals.map(v => `<option${v === value ? ' selected' : ''}>${esc(v)}</option>`).join('');
    $('pm-chips').innerHTML = vals.map(v => `<button class="use-chip${kind === 'several' && value.includes(v) ? ' on' : ''}" type="button">${esc(v)}</button>`).join('');
  };
  const showKind = kind => {
    kindsBox.querySelectorAll('.kind-opt').forEach(b => { const on = b.dataset.kind === kind; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    const rows = { scalar: ['date', 'number', 'decimal', 'text'], period: ['period'], list: ['choice', 'several'], choice: ['choice'], several: ['several'], yesno: ['yesno'] };
    pm.querySelectorAll('.pe-row[data-row]').forEach(r => { r.hidden = !rows[r.dataset.row].includes(kind); });
    if (kind === 'date') $('pm-value').setAttribute('list', 'pm-date-fns'); else $('pm-value').removeAttribute('list');
    $('pm-value').placeholder = { date: 'DATE_TRUNC(CURRENT_DATE(), YEAR)', number: '10', decimal: '350000.50', text: '8000' }[kind] || '';
    gave();
  };
  const kindNow = () => kindsBox.querySelector('.kind-opt.on').dataset.kind;
  const gave = () => {
    const k = kindNow(), v = $('pm-value').value.trim();
    $('pm-gives').innerHTML = (k === 'date' && v && isFn(v) ? fnIcon + (dateOf(v) ? dateOf(v) + ' today, worked out at every run. ' : 'Worked out at every run. ') : '') + (HINTS[k] || '');
    const f = $('pm-from').value.trim(), t = $('pm-to').value.trim();
    $('pm-pgives').innerHTML = (isFn(f) || isFn(t) ? fnIcon + `${dateOf(f) || '…'} to ${dateOf(t) || '…'} today. ` : '') + `Each a date or an SQL function. In the SQL: <span class="mono">@${esc(nameIn.value || 'name')}_from</span> and <span class="mono">@${esc(nameIn.value || 'name')}_to</span>.`;
  };
  // What the window says about the Parameter; a refusal of Save goes again once its name or value changes
  let said = ['', false];
  const state = (text, warn) => { $('pm-state').textContent = text; $('pm-state').classList.toggle('warn', !!warn); };
  const say = (text, warn) => { said = [text, warn]; state(text, warn); };
  const open = (name, defines) => {
    const p = params.find(x => x.name === name);
    current = p ? p.name : null;
    const at = inSql();
    // A new Parameter defined from the SQL starts as a choice when it is compared with a column
    const q = p || (defines === 'leadChannel' ? { name: defines, kind: 'choice', value: 'Form', list: ['Form', 'Phone', 'Email', 'Chat'] } : { name: defines || '', kind: 'date', value: '' });
    $('pm-title').textContent = p ? '@' + p.name : defines ? 'Define @' + defines : 'New parameter';
    $('pm-save').textContent = p ? 'Save' : 'Add';
    $('pm-remove').hidden = !p; $('pm-saved').hidden = true;
    nameIn.value = q.name;
    $('pm-value').value = ['date', 'number', 'decimal', 'text'].includes(q.kind) ? q.value : '';
    $('pm-from').value = q.kind === 'period' ? q.value : ''; $('pm-to').value = q.kind === 'period' ? q.to : '';
    $('pm-bool').value = q.kind === 'yesno' ? q.value : 'No';
    $('pm-typed').value = (q.list || ['Website', 'App']).join('\n');
    fillList(q.value, q.kind);
    showKind(q.kind);
    const line = p ? lineOf(p, at) : at.get(defines);
    if (defines) say(`In the query on line ${line}, but not a parameter yet.` + (defines === 'leadChannel' ? ' Suggested as a choice: in the SQL it is compared with lead_channel.' : ''), true);
    else if (p) say(line ? `In the query on line ${line}.` : 'Not in the query: it is not sent with it.');
    else say('');
    pm.hidden = false;
    if (pm.classList.contains('folded')) pm.querySelector('.float-fold').click();
    nameIn.focus({ preventScroll: true });
  };
  kindsBox.addEventListener('click', e => { const b = e.target.closest('.kind-opt'); if (b) { showKind(b.dataset.kind); fillList($('pm-pick').value, b.dataset.kind); } });
  ['pm-value', 'pm-from', 'pm-to'].forEach(id => $(id).addEventListener('input', () => { gave(); state(...said); }));
  // A name is an SQL name: letters, digits and underscores
  nameIn.addEventListener('input', () => { nameIn.value = nameIn.value.replace(/[^A-Za-z0-9_]/g, ''); gave(); state(...said); });
  $('pm-typed').addEventListener('input', () => fillList($('pm-pick').value, kindNow()));
  $('pm-chips').addEventListener('click', e => e.target.closest('.use-chip')?.classList.toggle('on'));
  $('pm-save').addEventListener('click', () => {
    const name = nameIn.value, kind = kindNow();
    if (!name) return state('Give it a name.', true);
    if (params.some(x => x.name === name && x.name !== current)) return state(`@${name} is already a parameter.`, true);
    const p = { name, kind };
    if (kind === 'period') Object.assign(p, { value: $('pm-from').value.trim(), to: $('pm-to').value.trim() });
    else if (kind === 'choice') p.value = $('pm-pick').value;
    else if (kind === 'several') p.value = [...$('pm-chips').querySelectorAll('.use-chip.on')].map(c => c.textContent);
    else if (kind === 'yesno') p.value = $('pm-bool').value;
    else p.value = $('pm-value').value.trim();
    if (p.value === '' || (kind === 'period' && !p.to)) return state('Give it a value.', true);
    if (kind === 'choice' || kind === 'several') p.list = values();
    const i = params.findIndex(x => x.name === current);
    if (i >= 0) params[i] = p; else params.push(p);
    // Kept: the window closes (DEC-UX-219)
    render(); pm.hidden = true;
  });
  $('pm-remove').addEventListener('click', () => { const i = params.findIndex(x => x.name === current); if (i >= 0) params.splice(i, 1); render(); pm.hidden = true; });
  $('param-add').addEventListener('click', () => open(null));
  // Everything that names a Parameter opens it; an @name that is not one opens it to be defined
  document.addEventListener('click', e => {
    const edit = e.target.closest('[data-edit]'), define = e.target.closest('[data-define], .sql-param.undefined');
    if (edit) open(edit.dataset.edit);
    else if (define) open(null, define.dataset.define || define.dataset.param);
    else if (e.target.closest('[data-define-first]')) open(null, missing(inSql())[0]);
    else if (e.target.closest('[data-add-filter]')) { noFilter = false; syncRun(); }
  });
  // Info on a selected Parameter opens it, as a click on its tile does; on an @name that is not one, the window that
  // defines it (DEC-UX-372). A double-click only selects it, as in any editor
  document.addEventListener('proto:info-param', e => {
    const at = e.detail;
    if (at.classList.contains('undefined')) open(null, at.dataset.param); else open(at.dataset.param);
  });
  document.querySelector('[data-group="dbl"] [data-target="param"]')?.addEventListener('click', () => open('dateFrom'));
  render();
}

// The SQL coloured by kind of word, as BigQuery colours it (DEC-UX-223): keywords, functions and types, text in quotes and
// numbers; names keep the colour of the text. The fields of the Resources of the query get a dotted line, as every word a
// double-click explains (DEC-UX-222)
const SQL_KEYWORDS = new Set(('with as select from where and or not in is null between join left right inner outer full cross on using group by order having '
  + 'qualify limit case when then else end distinct interval day week month year true false union all over partition rows exists like desc asc cast struct array unnest '
  + 'date_sub date_add date_trunc date_diff current_date current_timestamp count sum avg min max coalesce ifnull if div timestamp format_date extract row_number '
  + 'safe_divide round lower upper concat string int64 float64 numeric bool').split(' '));
const SQL_FIELDS = new Set(['lead_source', 'week_start', 'lead_count', 'lead_channel', 'source_name', 'lead_id']);
function colourSql(root) {
  const SKIP = '.sql-comment, .sql-key, .sql-param, .sql-ref, .sql-kw, .sql-str, .sql-num, .sql-field, .text-cursor, .suggest';
  root.querySelectorAll('.ln-code').forEach(code => {
    const walker = document.createTreeWalker(code, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (!walker.currentNode.parentElement.closest(SKIP)) nodes.push(walker.currentNode);
    nodes.forEach(node => {
      const text = node.textContent, re = /('[^']*')|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*\b)/g, frag = document.createDocumentFragment();
      let m, last = 0, changed = false;
      while ((m = re.exec(text))) {
        const cls = m[1] ? 'sql-str' : m[2] ? 'sql-num' : SQL_KEYWORDS.has(m[3].toLowerCase()) ? 'sql-kw' : SQL_FIELDS.has(m[3]) ? 'sql-field' : null;
        if (!cls) continue;
        const span = document.createElement('span');
        span.className = cls; span.textContent = m[0];
        if (cls === 'sql-field') { span.dataset.field = m[3]; span.title = 'Select it for its info: its type and descriptions'; }
        frag.append(text.slice(last, m.index), span); last = m.index + m[0].length; changed = true;
      }
      if (changed) { frag.append(text.slice(last)); node.replaceWith(frag); }
    });
  });
  root.querySelectorAll('.sql-param[data-param]:not(.undefined)').forEach(at => { at.title = 'Select it for its info: its kind and value'; });
}
if (document.querySelector('.sql-editor')) colourSql(document.querySelector('.sql-editor'));

// A double-click on the name of a Resource in the SQL opens its Summary in a floating window over the query, with "Open
// the Resource"; on a field, its type and descriptions in a pop-out at the word, once for each Resource of the query that
// holds it (DEC-UX-221, DEC-UX-115). Any other word is only selected, as in any editor
{
  const box = document.querySelector('.sql-editor'), rs = document.getElementById('rs'), pop = document.getElementById('fd-pop'), kt = document.getElementById('kt');
  if (box && rs && pop) {
    const RESOURCES = { weekly_lead_volume: ['Weekly lead volume', 'Credit leads'], lead_sources: ['Lead sources', 'Credit leads'] };
    const OWNER = 'Where the lead came in: the website, the app, a partner or a mailing.';
    const FIELDS = {
      lead_source: [['Weekly lead volume', 'STRING', 'Cluster 1', OWNER, 'Source system code of the lead.'], ['Lead sources', 'STRING', null, null, 'Source system code; one row per code.']],
      week_start: [['Weekly lead volume', 'DATE', 'Partition', 'The Monday of the week the lead came in.', 'Start of the ISO week (Monday).']],
      lead_count: [['Weekly lead volume', 'INT64', null, null, 'Number of credit leads sent to KBC in the week, for the source.']],
      lead_channel: [['Weekly lead volume', 'STRING', 'Cluster 2', null, 'Channel through which the lead was submitted.']],
      source_name: [['Lead sources', 'STRING', null, 'The name of the source as colleagues know it.', 'Display name of the lead source.']],
      // A field of a table outside Data Hub: no Owner, so only what dbt says of it (OP-UX-89, Proposal)
      lead_id: [['stg_oltp__leads', 'STRING', null, null, 'Id of the lead in the OLTP database.', true]],
    };
    const esc = t => t.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
    const shut = () => { pop.hidden = true; };
    const showResource = table => {
      const [name, collection] = RESOURCES[table];
      document.getElementById('rs-title').textContent = name;
      document.getElementById('rs-meta').textContent = `Resource of this query · ${collection}`;
      shut(); kt.hidden = true; rs.hidden = false;
      if (rs.classList.contains('folded')) rs.querySelector('.float-fold').click();
    };
    // A table outside Data Hub, for a power user (OP-UX-89, Proposal): its description from dbt, what BigQuery says of
    // it now, and its columns, partition and cluster columns first and marked, each with its type and description
    const OUTSIDE = {
      known: { name: 'stg_oltp__leads', meta: 'Not a Resource · staging · dbt-prod', full: 'immoscoop-dataplatform-398214.dbt_prod_staging.stg_oltp__leads',
        desc: 'One row per lead as the OLTP database keeps it: renamed, typed and without test leads.',
        facts: [['Kind', 'Table · incremental in dbt'], ['Partitioned by', '<span class="mono">created_date</span>, per day · BigQuery asks a filter on it'], ['Clustered by', '<span class="mono">lead_source</span>'],
          ['Size', '3.1 GB · 4.8 million rows · 1,412 partitions'], ['Last changed', 'Today at 06:14']],
        cols: [['created_date', 'DATE', 'Partition', 'Day the lead was created, Belgian time.'], ['lead_source', 'STRING', 'Cluster 1', 'Source system code of the lead.'],
          ['lead_id', 'STRING', null, 'Id of the lead in the OLTP database.'], ['lead_type', 'STRING', null, 'Kind of lead: credit, valuation or visit.'],
          ['email_address_id', 'STRING', null, 'Hashed id of the e-mail address; null when none was given.'], ['listing_id', 'STRING', null, 'Id of the listing the lead is about; null for a credit lead.'],
          ['partner_id', 'STRING', null, 'Partner that sent the lead.', 'bq'], ['consent_marketing', 'BOOL', null, 'Whether the person agreed to marketing e-mails.'],
          ['utm', 'STRUCT', null, 'The UTM parameters of the visit the lead came from.'], ['utm.source', 'STRING', null, ''], ['utm.medium', 'STRING', null, ''], ['utm.campaign', 'STRING', null, ''],
          ['created_at', 'TIMESTAMP', null, 'When the lead was created, in UTC.'], ['loaded_at', 'TIMESTAMP', null, '']] },
      view: { name: 'intm_leads__latest_status', meta: 'Not a Resource · intermediate · dbt-prod', full: 'immoscoop-dataplatform-398214.dbt_prod_intermediate.intm_leads__latest_status',
        desc: 'Each lead with its latest status, from the changes of its status.',
        facts: [['Kind', 'View · a view in dbt: it stores nothing, a query on it reads the tables beneath it, as the Pre-flight measures'], ['Partitioned by', 'A view has no partitions of its own'], ['Last changed', 'Its definition, on 12 Nov 2026']],
        cols: [['lead_id', 'STRING', null, 'Id of the lead.'], ['status', 'STRING', null, 'The latest status of the lead.'], ['status_changed_at', 'TIMESTAMP', null, 'When it got that status.'], ['days_open', 'INT64', null, '']] },
      // A table only BigQuery knows (DEC-SR-50, DEC-UX-368): built, for instance, by a job other than the Source
      // Job; no layer, project or description from dbt, so its columns carry what BigQuery says of them
      bq: { name: 'intm_leads__touches', meta: 'Not a Resource · not in dbt', full: 'immoscoop-dataplatform-398214.dbt_prod_intermediate.intm_leads__touches',
        lead: 'A table BigQuery has that no dbt project Data Hub follows knows, or not yet: a job other than the one Data Hub follows may have built it. It is no Resource: no Owner, Level or Publication.',
        desc: null, note: 'Types and descriptions from BigQuery: dbt does not know this table, or not yet.',
        facts: [['Kind', 'Table'], ['Dataset', '<span class="mono">dbt_prod_intermediate</span>'], ['Partitioned by', '<span class="mono">touch_date</span>, per day'], ['Clustered by', '<span class="mono">lead_id</span>'],
          ['Size', '412 MB · 2.3 million rows · 38 partitions'], ['Last changed', 'Today at 13:04']],
        cols: [['touch_date', 'DATE', 'Partition', ''], ['lead_id', 'STRING', 'Cluster 1', 'Id of the lead.'], ['touch_id', 'STRING', null, ''], ['channel', 'STRING', null, 'Channel of the touch: web, app, mail or partner.'],
          ['touched_at', 'TIMESTAMP', null, ''], ['loaded_datetime', 'TIMESTAMP', null, '']] },
    };
    let outside = OUTSIDE.known;
    const ktCols = () => {
      const q = document.getElementById('kt-q').value.trim().toLowerCase();
      const shown = outside.cols.filter(([c, , , d]) => !q || `${c} ${d}`.toLowerCase().includes(q));
      document.getElementById('kt-count').textContent = outside.cols.filter(([c]) => !c.includes('.')).length;
      document.getElementById('kt-cols').innerHTML = shown.map(([c, type, role, d, from]) => `<div class="ft-col${c.includes('.') ? ' nested' : ''}"><span><span class="mono">${c}</span>${role ? `<span class="pill pill-strong">${role}</span>` : ''}</span>`
        + `<span class="meta">${type}</span><span class="${d ? 'muted' : 'muted kt-none'}">${d ? esc(d) : 'No description'}${from === 'bq' ? ' <span class="kt-from">BigQuery</span>' : ''}</span></div>`).join('')
        || '<p class="meta" style="margin:4px 0">No column has these words.</p>';
    };
    document.getElementById('kt-q')?.addEventListener('input', ktCols);
    document.getElementById('kt-copy')?.addEventListener('click', e => { const b = e.currentTarget; b.lastChild.textContent = 'Copied'; setTimeout(() => { b.lastChild.textContent = 'Copy the full name'; }, 1500); });
    const showKnown = which => {
      outside = OUTSIDE[which];
      document.getElementById('kt-title').textContent = outside.name;
      document.getElementById('kt-icon').className = `ph ${which === 'bq' ? 'ph-database' : 'ph-cube'}`;
      document.getElementById('kt-meta').textContent = outside.meta;
      document.getElementById('kt-desc').textContent = outside.desc ?? '';
      document.getElementById('kt-desc-p').hidden = !outside.desc;
      document.getElementById('kt-lead').textContent = outside.lead ?? 'A table Data Hub knows from a dbt project it follows. It is no Resource: no Owner, Level or Publication.';
      document.getElementById('kt-note').textContent = outside.note ?? 'Types from BigQuery; descriptions from dbt, or from BigQuery where dbt has none.';
      document.getElementById('kt-facts').innerHTML = outside.facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('') + `<dt>Full name</dt><dd><span class="mono">${outside.full}</span></dd>`;
      document.getElementById('kt-q').value = '';
      ktCols();
      shut(); rs.hidden = true; kt.hidden = false;
      if (kt.classList.contains('folded')) kt.querySelector('.float-fold').click();
    };
    const showField = (word, rect) => {
      pop.innerHTML = FIELDS[word].map(([resource, type, role, owner, dbt, outside]) => `<div class="fd-block"><div class="si-head"><span class="mono">${word}</span><span class="muted">${type} · ${outside ? `<span class="mono">${resource}</span>` : resource}</span>`
        + (role ? `<span class="pill pill-strong">${role}</span>` : '') + '</div>'
        + (outside ? '' : owner ? `<p><span class="origin">From the Owner</span>${esc(owner)}</p>` : '<p class="muted">No Business Description yet.</p>')
        + `<p class="si-dbt"><span class="origin">From dbt</span>${esc(dbt)}</p></div>`).join('');
      pop.hidden = false;
      const width = pop.offsetWidth, left = Math.min(Math.max(12, rect.left + rect.width / 2 - 28), innerWidth - width - 12);
      const below = rect.bottom + 10 + pop.offsetHeight < innerHeight;
      pop.dataset.side = below ? 'below' : 'above';
      pop.style.left = left + 'px';
      pop.style.top = (below ? rect.bottom + 10 : rect.top - 10 - pop.offsetHeight) + 'px';
      pop.style.setProperty('--arrow-x', Math.max(14, rect.left + rect.width / 2 - left) + 'px');
    };
    // A double-click only selects, as in any editor (DEC-UX-372, in place of the double-click of DEC-UX-221). When the selection is one
    // word Data Hub explains, a small button "Info" comes at the end of its line, or at the right edge of the SQL when the
    // line runs further; only a click on it opens what the word names. It goes with the selection, typing and Escape
    const info = Object.assign(document.createElement('button'), { type: 'button', className: 'sel-info', hidden: true });
    document.body.append(info);
    let picked = null;
    const targetOf = () => {
      const sel = getSelection();
      if (!sel.rangeCount || sel.isCollapsed) return null;
      const range = sel.getRangeAt(0), word = sel.toString().trim();
      if (!word || /\s/.test(word)) return null;
      let node = range.commonAncestorContainer;
      if (node.nodeType === 3) node = node.parentElement;
      if (!box.contains(node) || node.closest('.ln.off')) return null;
      const rect = () => range.getBoundingClientRect();
      const key = node.closest('.sql-key[data-table]');
      if (key) {
        if (key.dataset.known) { const which = key.dataset.known === 'bq' ? 'bq' : 'known'; return { at: key, name: key.dataset.table, what: 'what is known of this table', open: () => showKnown(which) }; }
        if (RESOURCES[key.dataset.table] && !key.classList.contains('outside')) return { at: key, name: key.dataset.table, what: 'its Summary', open: () => showResource(key.dataset.table) };
        return null;
      }
      const param = node.closest('.sql-param[data-param]');
      if (param) return { at: param, name: '@' + param.dataset.param, what: param.classList.contains('undefined') ? 'define it' : 'its kind and value', open: () => document.dispatchEvent(new CustomEvent('proto:info-param', { detail: param })) };
      const field = node.closest('.sql-field');
      const name = field?.dataset.field ?? word;
      if (FIELDS[name]) return { at: field ?? node, name, what: 'its type and descriptions', open: () => showField(name, rect()) };
      return null;
    };
    const place = () => {
      picked = targetOf();
      if (!picked) { info.hidden = true; info.classList.remove('on'); return; }
      const line = picked.at.closest('.ln'), code = line.querySelector('.ln-code');
      const r = document.createRange(); r.selectNodeContents(code);
      const end = [...r.getClientRects()].reduce((max, c) => Math.max(max, c.right), 0);
      info.innerHTML = `<i class="ph ph-info" aria-hidden="true"></i>Info`;
      info.title = `Info on ${picked.name}: ${picked.what}`;
      info.setAttribute('aria-label', info.title);
      info.hidden = false;
      const edge = box.getBoundingClientRect().right - 6, lineRect = line.getBoundingClientRect();
      info.style.left = Math.min(end + 14, edge - info.offsetWidth) + 'px';
      info.style.top = (lineRect.top + Math.min(lineRect.height, 21) / 2 - info.offsetHeight / 2) + 'px';
    };
    box.addEventListener('dblclick', () => setTimeout(place));
    box.addEventListener('mouseup', () => setTimeout(place));
    box.addEventListener('keyup', e => { if (e.shiftKey) place(); });
    document.addEventListener('selectionchange', () => { if (!info.hidden && !targetOf()) { info.hidden = true; info.classList.remove('on'); } });
    // The button keeps the selection: its mousedown does not move it
    info.addEventListener('mousedown', e => e.preventDefault());
    info.addEventListener('click', () => { if (!picked) return; info.classList.add('on'); picked.open(); });
    document.addEventListener('keydown', e => { if (!info.hidden && (e.key === 'Escape' || e.key.length === 1) && !e.metaKey && !e.ctrlKey) { info.hidden = true; info.classList.remove('on'); } });
    box.closest('.main, main')?.addEventListener('scroll', () => { info.hidden = true; }, true);
    const pick = el => {
      const range = document.createRange(); range.selectNodeContents(el);
      const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
      place();
    };
    // A click on a Resource on top of the frame opens what a double-click on its name opens; a table outside Data Hub
    // its window (DEC-UX-259). The × on it takes it out of this query (DEC-UX-287)
    document.getElementById('scope-chips')?.addEventListener('click', e => {
      if (e.target.closest('.scope-x')) return;
      const chip = e.target.closest('.scope-chip');
      if (!chip) return;
      if (chip.classList.contains('known')) showKnown(chip.dataset.known === 'bq' ? 'bq' : 'known');
      else if (RESOURCES[chip.dataset.res]) showResource(chip.dataset.res);
    });
    // The pop-out goes with a click elsewhere, Escape or typing; the window stays until it is closed
    document.addEventListener('mousedown', e => { if (!pop.contains(e.target)) shut(); });
    document.addEventListener('keydown', e => { if (!pop.hidden && (e.key === 'Escape' || e.key.length === 1)) shut(); });
    box.closest('.main, main')?.addEventListener('scroll', shut, true);
    // The switch "Info", for the prototype: a field selected with its button, then what each kind opens
    const dbl = target => document.querySelector(`[data-group="dbl"] [data-target="${target}"]`);
    const clear = () => { shut(); rs.hidden = true; kt.hidden = true; document.getElementById('pm').hidden = true; getSelection().removeAllRanges(); info.hidden = true; info.classList.remove('on'); };
    const firstField = name => [...box.querySelectorAll(`.ln:not([hidden]):not(.off) .sql-field[data-field="${name}"]`)][0];
    // Selected, and Info clicked: what the word names opens, its button pressed
    const choose = el => { if (!el) return; setTimeout(() => { pick(el); info.click(); }); };
    dbl('none')?.addEventListener('click', clear);
    dbl('selected')?.addEventListener('click', () => { clear(); const word = firstField('lead_source'); if (word) setTimeout(() => pick(word)); });
    dbl('resource')?.addEventListener('click', () => { clear(); choose(box.querySelector('.ln:not([hidden]) .sql-key[data-table="weekly_lead_volume"]')); });
    dbl('field')?.addEventListener('click', () => { clear(); choose(firstField('lead_source')); });
    dbl('param')?.addEventListener('click', () => { clear(); choose(box.querySelector('.ln:not([hidden]):not(.off) .sql-param[data-param="dateFrom"]')); });
    // A table outside Data Hub is in the SQL of a power user's query: the switch SQL shows it first
    const knownSql = () => document.querySelector('[data-group="sqlstate"] [data-target="known"]')?.click();
    dbl('known')?.addEventListener('click', () => { document.getElementById('pm').hidden = true; knownSql(); showKnown('known'); });
    dbl('view')?.addEventListener('click', () => { document.getElementById('pm').hidden = true; knownSql(); showKnown('view'); });
    dbl('bq')?.addEventListener('click', () => { document.getElementById('pm').hidden = true; document.querySelector('[data-group="sqlstate"] [data-target="bq"]')?.click(); showKnown('bq'); });
    dbl('knownfield')?.addEventListener('click', () => { clear(); knownSql(); choose(box.querySelector('.ln[data-variant="known"] .sql-field[data-field="lead_id"]')); });
    // ?dbl= in the address was clicked before these listeners were there
    const asked = new URLSearchParams(location.search).get('dbl');
    if (asked && asked !== 'none') dbl(asked)?.click();
  }
}

// Find and replace in the SQL (DEC-UX-376, DEC-UX-378): the switch "Find" shows the bar shut, open, and with Replace;
// every lead_source in the SQL is a match, the first the current one
{
  const bar = document.getElementById('sql-find');
  if (bar) {
    const fold = bar.querySelector('.sf-fold'), replace = bar.querySelector('.sf-replace');
    const showReplace = on => { replace.hidden = !on; fold.setAttribute('aria-expanded', String(on)); fold.setAttribute('aria-label', on ? 'Hide Replace' : 'Show Replace'); };
    fold.addEventListener('click', () => showReplace(replace.hidden));
    const mark = on => {
      const hits = [...document.querySelectorAll('.sql-editor .ln:not([hidden]):not(.off) .sql-field[data-field="lead_source"]')];
      hits.forEach((hit, i) => { hit.classList.toggle('find-hit', on); hit.classList.toggle('on', on && i === 0); });
    };
    const set = state => { bar.hidden = state === 'off'; showReplace(state === 'replace'); mark(state !== 'off'); if (state !== 'off') bar.querySelector('input').focus(); };
    document.querySelectorAll('[data-group="sqlfind"] [data-target]').forEach(b => b.addEventListener('click', () => set(b.dataset.target)));
    bar.querySelector('[data-find-close]').addEventListener('click', () => document.querySelector('[data-group="sqlfind"] [data-target="off"]')?.click());
    const asked = new URLSearchParams(location.search).get('sqlfind');
    if (asked) setTimeout(() => document.querySelector(`[data-group="sqlfind"] [data-target="${asked}"]`)?.click(), 300);
  }
}

// What the result shows when the last Run did not run (DEC-UX-373): why, in place of the result of before. The
// result of the last run is a click away: Show it previews run 14 from History, Close goes back to why
{
  const card = document.querySelector('.result-card[data-rstate]');
  if (card) {
    const hist = document.getElementById('hist-tab');
    // The SQL with the error of the switch on line 9, and the bar saying what stops it (DEC-UX-154); any other state puts
    // back the SQL the switch "SQL" chose
    const sqlBack = () => document.querySelector('[data-group="sqlstate"] .seg.on')?.click();
    const withError = () => {
      document.querySelectorAll('.ln[data-variant]').forEach(l => l.classList.toggle('off', l.dataset.variant !== 'error'));
      document.getElementById('run-pf')?.classList.remove('shown');
      document.getElementById('run-note')?.classList.add('shown');
      const note = document.getElementById('run-note-text');
      if (note) note.innerHTML = 'Line 9: <span class="mono">lead_sourc</span> is not a column of these Resources. Did you mean <span class="mono">lead_source</span>?';
      document.querySelectorAll('[data-define-first], [data-add-filter]').forEach(x => { x.hidden = true; });
      const run = document.getElementById('run-btn');
      if (run) { run.disabled = true; run.classList.remove('high'); run.dataset.was ??= run.innerHTML; run.innerHTML = '<i class="ph-fill ph-play" style="font-size:14px"></i>Run'; }
    };
    const errorBack = () => { const run = document.getElementById('run-btn'); if (run?.dataset.was) { run.innerHTML = run.dataset.was; delete run.dataset.was; run.classList.add('high'); } sqlBack(); };
    document.querySelectorAll('[data-group="rstate"] [data-target]').forEach(b => b.addEventListener('click', () => {
      // The Parameters render after this: the bar is set again once they did
      if (b.dataset.target === 'error') { withError(); setTimeout(withError, 300); } else if (card.dataset.rstate === 'error') errorBack();
      card.dataset.rstate = b.dataset.target;
      card.classList.remove('previewing');
      document.querySelector('[data-group="hprev"] [data-target="off"]')?.click();
      document.querySelector('[data-group="rtab"] [data-target="result"]')?.click();
      if (hist) hist.textContent = b.dataset.target === 'failed' ? 'History · 15 runs' : 'History · 14 runs';
    }));
    document.querySelectorAll('[data-show-last]').forEach(b => b.addEventListener('click', () => {
      card.classList.add('previewing');
      document.querySelector('[data-group="hprev"] [data-target="p14"]')?.click();
    }));
    document.querySelectorAll('[data-close-last]').forEach(b => b.addEventListener('click', () => card.classList.remove('previewing')));
    // Go to line 9: the line with the error, in view, its word selected
    document.querySelectorAll('[data-goto-line]').forEach(b => b.addEventListener('click', () => {
      const line = [...document.querySelectorAll('.sql-editor .ln:not([hidden]):not(.off)')].find(l => l.querySelector('.ln-no')?.textContent === b.dataset.gotoLine);
      line?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      line?.classList.add('flash');
      setTimeout(() => line?.classList.remove('flash'), 1600);
    }));
    const asked = new URLSearchParams(location.search).get('rstate');
    if (asked) document.querySelector(`[data-group="rstate"] [data-target="${asked}"]`)?.click();
  }
}

// The result of a query, as a grid like that of BigQuery (Proposal): the row number, then a column per field with its
// type. The edge of a column head makes it narrower or wider; a double click fits it to its values. 100 rows a page,
// read from the same run (FR-SR-51); the menu of a column sorts this page only. A click selects a cell, and Ctrl+C
// copies it. The same grid shows the result of a Lens (DEC-UX-83): a page gives its rows in #result-data
const grid = document.getElementById('result-grid');
if (grid) {
  const given = document.getElementById('result-data');
  // Prototype only: without #result-data, the 210 rows of the last run of the query, made up the same way every time
  const random = (seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; })(27);
  const SOURCES = [['website', 'Website', 430], ['app', 'App', 104], ['partner', 'Partner network', 38], ['mailing', 'Mailing', 24], ['imported_2019', null, 3]];
  const data = given ? JSON.parse(given.textContent) : null;
  const COLS = data ? data.cols : [{ name: 'week_start', type: 'DATE' }, { name: 'lead_source', type: 'STRING' }, { name: 'source_name', type: 'STRING' }, { name: 'leads', type: 'INT64' }, { name: 'share_of_week', type: 'FLOAT64' }];
  const rows = data ? data.rows : [];
  if (!data) for (let w = 0; w < 42; w++) {
    const week = new Date(Date.UTC(2026, 9, 19 - 7 * w)).toISOString().slice(0, 10);
    const counts = SOURCES.map(([code, name, base]) => [week, code, name, Math.round(base * (0.8 + 0.4 * random()))]);
    const total = counts.reduce((n, r) => n + r[3], 0);
    counts.sort((a, b) => b[3] - a[3]).forEach(r => rows.push([...r, Math.round(1000 * r[3] / total) / 10]));
  }
  const PAGE = 100, pages = Math.ceil(rows.length / PAGE);
  const table = grid.querySelector('table'), colgroup = table.querySelector('colgroup'), thead = table.querySelector('thead'), tbody = table.querySelector('tbody');
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const isNum = c => ['INT64', 'FLOAT64', 'NUMERIC'].includes(c.type);
  // As BigQuery shows them: a FLOAT64 keeps its decimal, so 71 reads 71.0
  const text = (v, c) => v === null ? 'null' : c.type === 'FLOAT64' && Number.isInteger(v) ? v.toFixed(1) : String(v);
  let page = 0, sort = null, widths = COLS.map(c => isNum(c) ? 110 : 150);
  const ROW_W = 56;

  colgroup.innerHTML = `<col style="width:${ROW_W}px">` + COLS.map(() => '<col>').join('');
  const cols = [...colgroup.children].slice(1);
  const applyWidths = () => {
    cols.forEach((c, i) => { c.style.width = widths[i] + 'px'; });
    table.style.width = ROW_W + widths.reduce((a, b) => a + b, 0) + 'px';
  };
  thead.innerHTML = `<tr><th class="rn" scope="col">Row</th>${COLS.map((c, i) => `<th scope="col" data-col="${i}"><span class="rh"><span class="rh-text"><span class="rh-name"><span${c.description ? ` class="rh-described" title="${esc(c.description)}"` : ''}>${c.name}</span><i class="ph rh-sorted" hidden></i></span><span class="rh-type">${c.type}</span></span>`
    + `<button class="icon-btn rh-menu" aria-label="Menu of ${c.name}" aria-haspopup="menu"><i class="ph ph-caret-down"></i></button></span><span class="rh-resize" title="Drag to resize, double-click to fit"></span></th>`).join('')}</tr>`;

  const draw = () => {
    const slice = rows.slice(page * PAGE, page * PAGE + PAGE);
    if (sort) slice.sort((a, b) => {
      const x = a[sort.col], y = b[sort.col];
      const d = x === null ? 1 : y === null ? -1 : x < y ? -1 : x > y ? 1 : 0;
      return sort.dir === 'asc' ? d : -d;
    });
    tbody.innerHTML = slice.map((r, i) => `<tr><td class="rn">${page * PAGE + i + 1}</td>${r.map((v, j) =>
      `<td class="${isNum(COLS[j]) ? 'num' : ''}" title="${esc(text(v, COLS[j]))}">${v === null ? '<span class="null">null</span>' : esc(text(v, COLS[j]))}</td>`).join('')}</tr>`).join('');
    thead.querySelectorAll('.rh-sorted').forEach((icon, j) => {
      icon.hidden = !sort || sort.col !== j;
      icon.className = 'ph rh-sorted ' + (sort?.dir === 'desc' ? 'ph-arrow-down' : 'ph-arrow-up');
    });
    document.getElementById('rg-range').textContent = `${page * PAGE + 1} – ${Math.min(rows.length, (page + 1) * PAGE)} of ${rows.length}`;
    document.getElementById('rg-total').textContent = `${rows.length} rows`;
    const at = { first: page === 0, prev: page === 0, next: page === pages - 1, last: page === pages - 1 };
    document.querySelectorAll('[data-page]').forEach(b => { b.disabled = at[b.dataset.page]; });
  };
  // A column fits the longest of its head and its values on this page
  const measure = document.createElement('canvas').getContext('2d');
  const fit = i => {
    const font = el => { const f = getComputedStyle(el); return `${f.fontWeight} ${f.fontSize} ${f.fontFamily}`; };
    measure.font = font(thead.querySelector('.rh-name'));
    let w = measure.measureText(COLS[i].name).width;
    measure.font = font(thead.querySelector('.rh-type'));
    w = Math.max(w, measure.measureText(COLS[i].type).width) + 52;
    measure.font = font(tbody.querySelector('td:not(.rn)') || grid);
    tbody.querySelectorAll(`tr td:nth-child(${i + 2})`).forEach(td => { w = Math.max(w, measure.measureText(td.textContent).width + 24); });
    widths[i] = Math.min(Math.ceil(w), 420); applyWidths();
  };
  document.querySelectorAll('[data-page]').forEach(b => b.addEventListener('click', () => {
    page = { first: 0, prev: page - 1, next: page + 1, last: pages - 1 }[b.dataset.page];
    sort = null; draw(); grid.scrollTop = 0;
  }));

  // Narrower or wider by the edge of a head: dragged, or double-clicked to fit
  thead.addEventListener('pointerdown', e => {
    const handle = e.target.closest('.rh-resize'); if (!handle) return;
    e.preventDefault();
    const i = +handle.closest('th').dataset.col, x0 = e.clientX, w0 = widths[i];
    handle.setPointerCapture(e.pointerId); handle.classList.add('on');
    const move = m => { widths[i] = Math.max(60, Math.round(w0 + m.clientX - x0)); applyWidths(); };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', () => { handle.removeEventListener('pointermove', move); handle.classList.remove('on'); }, { once: true });
  });
  thead.addEventListener('dblclick', e => { const handle = e.target.closest('.rh-resize'); if (handle) fit(+handle.closest('th').dataset.col); });

  // The menu of a column
  const menu = document.getElementById('rg-menu');
  let menuCol = null;
  thead.addEventListener('click', e => {
    const b = e.target.closest('.rh-menu'); if (!b) return;
    menuCol = +b.closest('th').dataset.col;
    const r = b.getBoundingClientRect();
    menu.hidden = false;
    Object.assign(menu.style, { top: r.bottom + 6 + 'px', left: Math.min(r.right - menu.offsetWidth, innerWidth - menu.offsetWidth - 12) + 'px' });
    e.stopPropagation();
  });
  menu.addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act; if (!act) return;
    if (act === 'asc' || act === 'desc') { sort = { col: menuCol, dir: act }; draw(); }
    if (act === 'fit') fit(menuCol);
    if (act === 'copy') navigator.clipboard?.writeText(COLS[menuCol].name).catch(() => {});
    menu.hidden = true;
  });
  document.addEventListener('click', e => { if (!menu.contains(e.target)) menu.hidden = true; });
  grid.addEventListener('scroll', () => { menu.hidden = true; });

  // A cell is selected with a click, and copied with Ctrl+C or Cmd+C
  let selected = null;
  tbody.addEventListener('click', e => {
    const td = e.target.closest('td'); if (!td || td.classList.contains('rn')) return;
    selected?.classList.remove('sel'); selected = td; td.classList.add('sel'); grid.focus({ preventScroll: true });
  });
  grid.addEventListener('keydown', e => {
    if (e.key === 'Escape') { selected?.classList.remove('sel'); selected = null; menu.hidden = true; }
    if (selected && (e.ctrlKey || e.metaKey) && e.key === 'c') { e.preventDefault(); navigator.clipboard?.writeText(selected.title).catch(() => {}); }
  });

  applyWidths(); draw();
  document.fonts.ready.then(() => COLS.forEach((c, i) => fit(i)));
}

// A query is bounded by its Resources (DEC-UX-73): it reads only those, on top of its frame. Adding or taking out one
// changes this query, in a sheet (DEC-UX-287): it reads the new set from its next run, and its history keeps what each
// run read. "Start a new query" in the same sheet still makes a new one, which takes the SQL and its Parameters along
// and remembers where it came from, the old query staying as it was. "Lenses on these resources" shows the lenses that already use them, as for a new query. The
// panel lists one item per query, with its last runs; the history holds every run, each a variation
const scopeBox = document.getElementById('q-scope');
if (scopeBox) {
  const $ = id => document.getElementById(id);
  const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const NAMES = { weekly_lead_volume: 'Weekly lead volume', lead_sources: 'Lead sources', listings: 'Listings', partner_contracts: 'Partner contracts', saved_searches: 'Saved searches' };
  const scopeNow = () => [...document.querySelectorAll('#scope-chips [data-res]:not([hidden])')].map(c => c.dataset.res);
  // Prototype only: the lenses on a set of Resources
  const LENSES = set => ({
    'lead_sources,weekly_lead_volume': { pane: 'start', exact: 2, more: 1, names: ['Leads per source, week by week', 'Partner share per month'] },
    'lead_sources,listings,weekly_lead_volume': { pane: 'listings', exact: 0, more: 1, names: ['Leads per listing and source'] },
    'weekly_lead_volume': { pane: 'wlv', exact: 4, more: 6, names: ['Weekly lead volume, last 12 weeks', 'Leads per channel', 'and 2 more'] },
  })[set.slice().sort().join(',')] || { pane: 'other', exact: 0, more: 0, names: [] };
  const lensButton = () => {
    const set = scopeNow(), l = LENSES(set);
    // Only how many, its full name on a hover (DEC-UX-260)
    const n = l.exact + l.more;
    $('lenses-n').textContent = `${n} ${n === 1 ? 'Lens' : 'Lenses'}`;
    $('lenses-btn').title = `${set.length === 1 ? 'Lenses on this Resource' : 'Lenses on these Resources'}: see which Lenses already use them`;
    document.querySelectorAll('[data-lens-set]').forEach(pane => { pane.hidden = pane.dataset.lensSet !== l.pane; });
  };

  // Prototype: the SQL as written, or with a table outside the Resources of the query
  // ...or, for a power user, with a table Data Hub knows that is no Resource (DEC-UX-220)
  document.querySelectorAll('[data-group="sqlstate"] [data-target]').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.ln[data-variant]').forEach(l => l.classList.toggle('off', l.dataset.variant !== b.dataset.target));
    syncRun();
  }));
  // ?sqlstate= and ?dbl= in the address chose a state before this listener was there: apply the one chosen
  const chosenSql = document.querySelector('[data-group="sqlstate"] .seg.on');
  if (chosenSql && chosenSql.dataset.target !== 'ok') chosenSql.click();

  // One more Resource or one less: in this query, or in a new one (DEC-UX-287)
  const sheet = $('newq-sheet');
  let mode = 'add', removing = null;
  const picks = () => [...sheet.querySelectorAll('input[name="newq-pick"]:checked')].map(i => i.value);
  const newSet = () => {
    const cur = scopeNow();
    if (mode === 'remove') return cur.filter(r => r !== removing);
    if (mode === 'same') return cur;
    // One or more at once, a query reading up to ten (DEC-UX-225)
    return [...new Set([...cur, ...picks()])].slice(0, 10);
  };
  // What a Resource or a table outside Data Hub comes in as: a CTE at the start of the SQL, named after its table,
  // selecting its fields, filtering on its recent partitions (DEC-UX-225)
  const SOURCES = {
    listings: { name: 'listings', full: 'immoscoop-dataplatform-398214.dbt_prod_listings.listings', fields: ['listing_id', 'listed_date', 'postal_code', 'price'], partition: 'listed_date' },
    partner_contracts: { name: 'partner_contracts', full: 'immoscoop-dataplatform-398214.dbt_prod_stacks.partner_contracts', fields: ['partner_id', 'lead_source', 'contract_start'], partition: null },
    saved_searches: { name: 'saved_searches', full: 'immoscoop-dataplatform-398214.dbt_prod_search.saved_searches', fields: ['search_id', 'saved_date', 'user_id'], partition: 'saved_date' },
  };
  const cteText = t => `${t.name} as (\n  select ${t.fields.join(',\n         ')}\n  from \`${t.full}\`${t.partition ? `\n  where ${t.partition} >= date_sub(current_date(), interval 28 day)` : ''}\n)`;
  const addCtes = list => {
    const editor = document.querySelector('.sql-editor');
    const lines = [...editor.querySelectorAll('.ln')].filter(l => !l.classList.contains('off') && !l.hidden);
    const first = lines.find(l => /^\s*with\s/i.test(l.querySelector('.ln-code').textContent));
    if (!first || !list.length) return;
    const taken = new Set([...editor.querySelectorAll('.ln-code')].map(c => (/^\s*(?:with\s+)?(\w+)\s+as\s*\(/i.exec(c.textContent) || [])[1]).filter(Boolean));
    const html = [];
    list.forEach((t, i) => {
      let name = t.name, n = 2;
      while (taken.has(name)) name = `${t.name}_${n++}`;
      taken.add(name);
      const key = `<span class="sql-key" data-table="${t.key || t.name}"${t.layer ? ` data-known="${t.layer}"` : ''}>\`${t.full}\`</span>`;
      html.push(`${i === 0 ? 'with ' : ''}${name} as (`, `  select ${t.fields[0]}${t.fields.length > 1 ? ',' : ''}`,
        ...t.fields.slice(1).map((f, j) => `         ${f}${j < t.fields.length - 2 ? ',' : ''}`),
        `  from ${key}`, ...(t.partition ? [`  where ${t.partition} >= date_sub(current_date(), interval 28 day)`] : []), '),', '');
    });
    const start = +first.querySelector('.ln-no').textContent;
    const made = html.map((code, i) => { const l = document.createElement('div'); l.className = 'ln just-added'; l.innerHTML = `<span class="ln-no">${start + i}</span><span class="ln-fold"></span><span class="ln-code">${code}</span>`; return l; });
    // The CTEs already there follow them: "with" moves up to the first one that comes
    const text = [...first.querySelector('.ln-code').childNodes].find(c => c.nodeType === 3 && /\bwith\s/i.test(c.textContent));
    if (text) text.textContent = text.textContent.replace(/\bwith\s+/i, '');
    else first.querySelector('.ln-code .sql-kw')?.remove();
    let after = false;
    editor.querySelectorAll('.ln').forEach(l => { if (l === first) after = true; if (after) { const no = l.querySelector('.ln-no'); if (no && no.textContent) no.textContent = +no.textContent + made.length; } });
    made.forEach(l => first.before(l));
    made.forEach(l => colourSql(l));
    setTimeout(() => made.forEach(l => l.classList.remove('just-added')), 1600);
    syncRun();
  };
  // Its name is suggested from its Resources and the date, as for every new query (DEC-UX-21, DEC-UX-23)
  const nameFor = set => { const n = set.map((r, i) => i ? NAMES[r].toLowerCase() : NAMES[r]); return (n.length > 1 ? n.slice(0, -1).join(', ') + ' and ' + n.at(-1) : n[0]) + ', 27 Oct'; };
  const update = () => {
    const set = newSet(), cur = scopeNow(), n = set.length, these = n === 1 ? 'this resource' : `these ${n} resources`;
    const title = $('q-title').textContent;
    // Two buttons, side by side (DEC-UX-289): Just add, or New query; "New query from this one" has the second only
    $('newq-here').hidden = mode === 'same';
    $('newq-new').className = mode === 'same' ? 'btn-primary' : 'btn-quiet outline';
    $('newq-here-icon').className = mode === 'remove' ? 'ph ph-minus' : 'ph ph-plus';
    $('newq-icon').className = mode === 'remove' ? 'ph ph-minus-circle' : mode === 'same' ? 'ph ph-git-branch' : 'ph ph-plus-circle';
    $('newq-kicker').textContent = title;
    $('newq-why').innerHTML = mode === 'same' ? `A new query with the same Resources, its SQL and Parameters along. ${title} stays as it is.`
      : mode === 'remove' ? `<b>Just take it out</b> changes ${title}: its next run no longer reads it. <b>New query</b> starts another without it, and ${title} stays as it is.`
      : `<b>Just add</b> changes ${title}: its next run reads them, and its history keeps what each run read. <b>New query</b> starts another with them, its SQL and Parameters along, and ${title} stays as it is.`;
    $('newq-set').innerHTML = [...new Set([...cur, ...set])].map(r => `<span class="use-chip on${set.includes(r) ? '' : ' removed'}"><i class="ph ph-table kind-icon" role="img" aria-label="Resource"></i>${cur.includes(r) ? '' : '+ '}${NAMES[r]}</span>`).join('');
    const added = set.filter(r => !cur.includes(r));
    if (mode === 'add') {
      $('newq-ctes').textContent = added.map(r => cteText(SOURCES[r])).join(',\n\n') || 'Tick a Resource to add.';
      $('newq-title').textContent = added.length > 1 ? `Add ${added.length} Resources` : 'Add a Resource';
      $('newq-here-text').textContent = 'Just add';
      $('newq-new-text').textContent = 'New query';
      $('newq-here').disabled = $('newq-new').disabled = !added.length;
      sheet.querySelectorAll('.pick').forEach(p => p.classList.toggle('on', p.querySelector('input').checked));
    }
    const l = LENSES(set), list = l.names.length ? `<ul>${l.names.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
    $('newq-lenses').innerHTML = '<i class="ph ph-aperture"></i><div>' + (l.exact
      ? `<b>${l.exact} lens${l.exact > 1 ? 'es' : ''}</b> use${l.exact > 1 ? '' : 's'} exactly ${these}${l.more ? `, ${l.more} use ${n === 1 ? 'it' : 'them'} and more` : ''}.`
      : l.more ? `No lens uses exactly ${these} yet; <b>${l.more}</b> use${l.more > 1 ? '' : 's'} them and more.` : `No lens uses ${these} yet.`)
      + (mode === 'remove' ? ' A different list from that of Leads per source name.' : '') + list + '</div>';
    if (mode === 'remove') sheet.querySelector('[data-newq="remove"]').hidden = !document.querySelector(`.sql-editor .sql-key[data-table="${removing}"]`);
    if (mode === 'remove') { $('newq-here-text').textContent = 'Just take it out'; $('newq-new-text').textContent = 'New query'; }
    if (mode === 'same') $('newq-new-text').textContent = 'Start the new query';
  };
  const openNew = (m, res) => {
    mode = m; removing = m === 'remove' ? res : null;
    // "New query from this one", in the quick window (DEC-UX-237): the same Resources, the SQL and Parameters along;
    // adding or taking out offers both: Just add, or New query (DEC-UX-287, DEC-UX-289)
    $('newq-title').textContent = m === 'add' ? 'Add Resources' : m === 'same' ? 'With the same resources' : `Take out ${NAMES[res]}`;
    $('newq-here').disabled = $('newq-new').disabled = false;
    sheet.querySelector('[data-newq="add"]').hidden = m !== 'add';
    sheet.querySelector('[data-newq="remove"]').hidden = m !== 'remove';
    if (m === 'add') sheet.querySelectorAll('input[name="newq-pick"]').forEach(i => { i.checked = res ? i.value === res : i.value === 'listings'; });
    if (m === 'remove') $('newq-removed-table').textContent = res;
    update(); sheet.hidden = false;
  };
  sheet.querySelectorAll('input[name="newq-pick"]').forEach(i => i.addEventListener('change', update));
  window.quickNewSame = () => openNew('same');
  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add-res]'), remove = e.target.closest('[data-remove-res]');
    if (add) openNew('add', add.dataset.addRes || null);
    if (remove) openNew('remove', remove.dataset.removeRes);
    if (e.target.closest('#lenses-btn')) lensButton();
  });
  const finish = where => {
    const set = newSet(), name = nameFor(set), from = $('q-title').textContent, added = set.filter(r => !scopeNow().includes(r));
    // In this query: its Resources change, each one added comes as a CTE at the start of its SQL, and its name, its
    // question, its result and its history stay (DEC-UX-287)
    if (where === 'here') {
      document.querySelectorAll('#scope-chips [data-res]').forEach(c => { c.hidden = !set.includes(c.dataset.res); });
      removedRes = null;
      sheet.hidden = true;
      if (mode === 'add') addCtes(added.map(r => ({ ...SOURCES[r], key: r })));
      lensButton(); syncRun();
      return;
    }
    // The panel: the new query on top, open; the old one stays, folded
    const old = document.querySelector('.q-item.current');
    old.classList.remove('current'); old.removeAttribute('aria-current'); old.closest('.q-entry').classList.remove('open');
    const entry = document.createElement('div');
    entry.className = 'q-entry new-q';
    entry.innerHTML = `<a class="list-item card q-item current" aria-current="page" href="query.html" data-name="${esc(name.toLowerCase())}"><i class="ph ph-table kind-icon" role="img" aria-label="On resources"></i>`
      + `<span><span class="item-title">${esc(name)}</span><span class="meta">from ${esc(from)} · not run yet</span></span></a>`;
    document.querySelector('[data-pane="yours"] .panel-label')?.after(entry);
    // The page: its name and its question, its Resources; no result and no history yet. Where it came from is in its
    // History, not under its question (DEC-UX-250)
    $('q-title').textContent = name; $('q-title').title = name;
    document.querySelectorAll('#scope-chips [data-res]').forEach(c => { c.hidden = !set.includes(c.dataset.res); });
    removedRes = mode === 'remove' ? removing : null;
    const card = document.querySelector('.result-card');
    card.classList.add('not-run');
    document.querySelector('[data-group="rtab"] [data-target="result"]').textContent = 'Result';
    $('hist-tab').textContent = 'History · no runs';
    $('not-run').hidden = !document.querySelector('[data-group="rtab"] [data-target="result"]').classList.contains('on');
    $('no-history').hidden = false;
    sheet.hidden = true;
    // Each Resource added comes as a CTE at the start of its SQL (DEC-UX-225)
    if (mode === 'add') addCtes(added.map(r => ({ ...SOURCES[r], key: r })));
    lensButton(); syncRun();
  };
  // Two buttons side by side (DEC-UX-289): Just add changes this query, New query starts another
  $('newq-here').addEventListener('click', () => finish('here'));
  $('newq-new').addEventListener('click', () => finish('new'));

  // Find a table, for a power user (DEC-UX-224): the tables Data Hub knows from the dbt projects it follows, ticked one
  // or more at once and added as CTEs at the start of the SQL of this query; a Resource is added to it (DEC-UX-287)
  const find = $('find-sheet');
  if (find) {
    const TABLES = [
      { name: 'stg_oltp__leads', layer: 'staging', project: 'dbt-prod', dataset: 'dbt_prod_staging', partition: 'created_date', desc: 'One row per lead as the OLTP database keeps it: renamed, typed and without test leads.',
        cols: [['lead_id', 'STRING', null, 'Id of the lead in the OLTP database.'], ['created_date', 'DATE', 'Partition', 'Day the lead was created, Belgian time.'], ['lead_source', 'STRING', 'Cluster 1', 'Source system code of the lead.'], ['email_address_id', 'STRING', null, 'Hashed id of the e-mail address; null when none was given.']] },
      { name: 'stg_oltp__lead_status_changes', layer: 'staging', project: 'dbt-prod', dataset: 'dbt_prod_staging', partition: 'changed_date', desc: 'One row per change of the status of a lead, with when it changed.',
        cols: [['lead_id', 'STRING', null, 'Id of the lead.'], ['changed_date', 'DATE', 'Partition', 'Day of the change.'], ['status', 'STRING', null, 'The status after the change.']] },
      { name: 'src_oltp__leads', layer: 'source', project: 'dbt-prod', dataset: 'raw_oltp', partition: null, desc: 'The leads table of the OLTP database, as it is loaded each night, unchanged.',
        cols: [['id', 'INT64', null, 'Primary key.'], ['created_at', 'TIMESTAMP', null, 'When the row was created.'], ['payload', 'JSON', null, 'The lead as the website sent it.']] },
      { name: 'intm_creditlead__attributed', layer: 'intermediate', project: 'Colleciónes', dataset: 'colleciones_dbt', partition: 'collector_date', desc: 'Each credit lead event with the session, source and campaign it is attributed to.',
        cols: [['event_id', 'STRING', null, 'Id of the event.'], ['collector_date', 'DATE', 'Partition', 'Day the collector received the event.'], ['email_address_id', 'STRING', null, 'Hashed id of the e-mail address.']] },
      { name: 'partner_contracts', layer: 'mart', project: 'dbt-prod', dataset: 'dbt_prod_stacks', partition: null, desc: 'One row per contract with a lead partner.', resource: { collection: 'Partners', level: '4 · Explored' },
        cols: [['partner_id', 'STRING', null, 'Id of the partner.'], ['lead_source', 'STRING', null, 'The lead source of the partner.'], ['contract_start', 'DATE', null, 'First day of the contract.']] },
    ];
    const LAYER = { source: 'source', staging: 'staging', intermediate: 'intermediate', mart: 'mart' };
    const picked = new Set(), unfolded = new Set();
    let layer = '';
    const fullOf = t => `${t.project === 'Colleciónes' ? 'immoscoop-dataplatform-398214' : 'immoscoop-dataplatform-398214'}.${t.dataset}.${t.name}`;
    const asSource = t => ({ name: t.name, full: fullOf(t), fields: t.cols.map(c => c[0]), partition: t.partition, layer: t.layer });
    const render = () => {
      const q = $('ft-q').value.trim().toLowerCase(), project = $('ft-project').value;
      const shown = TABLES.filter(t => (!layer || t.layer === layer) && (!project || t.project === project) && (!q || `${t.name} ${t.desc}`.toLowerCase().includes(q)));
      $('ft-list').innerHTML = shown.map(t => `<div class="ft-row${picked.has(t.name) ? ' on' : ''}${unfolded.has(t.name) ? ' unfolded' : ''}" data-ft="${t.name}">`
        + (t.resource ? '<i class="ph ph-table" style="margin-top:3px;color:var(--text-secondary)" aria-label="Resource"></i>' : `<input type="checkbox" aria-label="Add ${t.name}"${picked.has(t.name) ? ' checked' : ''}>`)
        + `<button type="button" class="ft-open" aria-expanded="${unfolded.has(t.name)}"><i class="ph ph-caret-right"></i><span class="ft-name">${t.name}</span><span class="pill">${LAYER[t.layer]}</span><span class="ft-where">${t.project} · ${t.dataset}</span></button>`
        + `<p class="ft-desc">${esc(t.desc)}</p>`
        + (t.resource ? `<div class="ft-res"><span class="pill pill-strong">Resource</span>${t.resource.collection} · Level ${t.resource.level}<button class="text-link" type="button" data-add-res="${t.name}">Add it to this query</button></div>` : '')
        + (unfolded.has(t.name) ? `<div class="ft-cols">${t.cols.map(([c, type, role, d]) => `<div class="ft-col"><span><span class="mono">${c}</span>${role ? `<span class="pill pill-strong">${role}</span>` : ''}</span><span class="meta">${type}</span><span class="muted">${esc(d)}</span></div>`).join('')}</div>` : '')
        + '</div>').join('') || '<p class="meta" style="padding:10px">No table Data Hub knows by these words.</p>';
      const list = TABLES.filter(t => picked.has(t.name));
      $('ft-ctes-box').hidden = !list.length;
      $('ft-ctes').textContent = list.map(t => cteText(asSource(t))).join(',\n\n');
      $('ft-add').disabled = !list.length;
      $('ft-add').querySelector('span').textContent = list.length > 1 ? `Add ${list.length} tables` : list.length ? 'Add 1 table' : 'Add tables';
    };
    $('ft-q').addEventListener('input', render);
    $('ft-project').addEventListener('change', render);
    $('ft-layers').addEventListener('click', e => {
      const b = e.target.closest('[data-layer]'); if (!b) return;
      layer = b.dataset.layer;
      $('ft-layers').querySelectorAll('.seg').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', String(x === b)); });
      render();
    });
    $('ft-list').addEventListener('click', e => {
      const row = e.target.closest('[data-ft]'); if (!row) return;
      if (e.target.closest('[data-add-res]')) { find.hidden = true; return; }
      if (e.target.matches('input[type="checkbox"]')) { if (e.target.checked) picked.add(row.dataset.ft); else picked.delete(row.dataset.ft); render(); return; }
      if (e.target.closest('.ft-open')) { if (unfolded.has(row.dataset.ft)) unfolded.delete(row.dataset.ft); else unfolded.add(row.dataset.ft); render(); }
    });
    $('ft-add').addEventListener('click', () => {
      addCtes(TABLES.filter(t => picked.has(t.name)).map(asSource));
      picked.clear(); find.hidden = true; render();
    });
    const openFind = () => { render(); find.hidden = false; $('ft-q').focus(); };
    document.addEventListener('click', e => { if (e.target.closest('[data-find-table]')) openFind(); });
    if (new URLSearchParams(location.search).get('find') === 'open') {
      document.documentElement.dataset.role = 'datateam';
      document.querySelector('.role-switch [data-target="datateam"]')?.click();
      picked.add('stg_oltp__leads'); unfolded.add('stg_oltp__leads'); openFind();
    }
  }

  // The panel: a query unfolds to its last runs; a run opens in its history
  document.querySelector('.panel').addEventListener('click', e => {
    const unfold = e.target.closest('.q-unfold');
    if (unfold) { const entry = unfold.closest('.q-entry, .proj-entry'); entry.classList.toggle('open'); unfold.setAttribute('aria-expanded', entry.classList.contains('open')); return; }
    const run = e.target.closest('.q-run'); if (!run) return;
    document.querySelector('[data-group="rtab"] [data-target="history"]').click();
    const row = document.querySelector(`.hist-run[data-run="${run.dataset.run}"]`);
    if (row) {
      row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 1200);
      row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else document.querySelector('.result-card').scrollIntoView({ block: 'start', behavior: 'smooth' });
  });

  lensButton(); syncRun();
}

// The Lineage (DEC-UX-95): one smooth curve per edge, from the right side of a model to the left side of the next, with an
// arrowhead, drawn on a layer over the lineage from where the cards are. Data flows left to right: an upstream model to
// what it feeds, this Resource to each model built on it, a clicked model to the column it adds
const drawLineage = () => document.querySelectorAll('.lin').forEach(lin => {
  if (lin.hidden) return;
  let svg = lin.querySelector(':scope > svg.lin-edges');
  if (!svg) {
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.classList.add('lin-edges'); svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = '<g></g>';
    lin.prepend(svg);
  }
  const box = lin.getBoundingClientRect(), g = svg.querySelector('g');
  const at = (el, side) => { const r = el.getBoundingClientRect(); return [(side === 'right' ? r.right : r.left) - box.left, r.top + r.height / 2 - box.top]; };
  // A card scrolled out of its side draws no line
  const shown = el => { const w = el.closest('.lin-wing'); if (!w) return true; const r = el.getBoundingClientRect(), v = w.getBoundingClientRect(); return r.right > v.left + 4 && r.left < v.right - 4; };
  const curve = (from, to, on) => {
    if (!shown(from) || !shown(to)) return '';
    const [x1, y1] = at(from, 'right'), [x2, y2] = at(to, 'left'), dx = Math.max(18, (x2 - x1) / 2);
    return `<path class="edge${on ? ' on' : ''}" d="M${x1},${y1} C${x1 + dx},${y1} ${x2 - dx},${y2} ${x2},${y2}"/>`;
  };
  const center = lin.querySelector('.lin-center .lin-node');
  const fans = side => [...lin.querySelectorAll(`.lin-wing.${side} .lin-fan`)];
  let paths = '';
  // Right: this Resource feeds the first column; a clicked model feeds the column it added
  let from = center;
  fans('right').forEach(fan => { const nodes = [...fan.children]; nodes.forEach(n => { paths += curve(from, n, n.classList.contains('sel')); }); from = fan.querySelector('.sel'); if (!from) return; });
  // Left, from the outside in: each column feeds the model clicked in the next, the last one this Resource
  const left = fans('left');
  left.forEach((fan, i) => { const to = i === left.length - 1 ? center : left[i + 1].querySelector('.sel'); if (!to) return;
    [...fan.children].forEach(n => { paths += curve(n, to, n.classList.contains('sel')); }); });
  g.innerHTML = paths;
});
if (document.querySelector('.lin')) {
  const redraw = () => requestAnimationFrame(drawLineage);
  // The left side shows the columns nearest the middle; columns further out scroll away to the left
  const toMiddle = () => document.querySelectorAll('.lin:not([hidden]) .lin-wing.left').forEach(w => { w.scrollLeft = w.scrollWidth; });
  const refresh = () => requestAnimationFrame(() => { toMiddle(); drawLineage(); });
  refresh(); addEventListener('resize', refresh); addEventListener('load', refresh);
  document.addEventListener('click', refresh);
  document.querySelectorAll('.lin-wing').forEach(w => w.addEventListener('scroll', redraw));
}

// The filter of a panel folds open its small form; folded, the line under the search says what differs.
// ?filter=open shows it open (DEC-UX-150).
document.querySelectorAll('.q-filter-toggle').forEach((toggle) => {
  const form = document.getElementById(toggle.getAttribute('aria-controls'));
  const line = form?.nextElementSibling?.classList.contains('q-filter-on') ? form.nextElementSibling : null;
  const fold = (open) => {
    form.hidden = !open;
    if (line) line.hidden = open;
    toggle.setAttribute('aria-expanded', String(open));
  };
  if (new URLSearchParams(location.search).get('filter') === 'open') fold(true);
  toggle.addEventListener('click', () => fold(form.hidden));
});

// Monitoring (a proposal): a Finding is marked useful or noise, one of the two (FR-CM-17); a second click takes it back
document.querySelectorAll('.finding-acts, .fb-pair').forEach(pair => {
  const marks = pair.querySelectorAll('.fb');
  marks.forEach(b => b.addEventListener('click', () => {
    const on = !b.classList.contains('on');
    marks.forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', 'false'); });
    if (on) { b.classList.add('on'); b.setAttribute('aria-pressed', 'true'); }
  }));
});
// Building a Monitor: a template of a Metric or a window is ticked on or off (FR-CM-05)
document.querySelectorAll('.metric-table .agg').forEach(a => { a.setAttribute('role', 'button'); a.tabIndex = 0; a.addEventListener('click', () => a.classList.toggle('on')); });

// The environment (DEC-UX-203): ?env=uat dresses any prototype as uat, with the ribbon and the name at the start of the
// title of the tab; environment.html shows it with prod beside it. Prod wears nothing.
(() => {
  const env = new URLSearchParams(location.search).get('env');
  if (!env || env === 'prod' || document.querySelector('.env-ribbon')) return;
  const ribbon = document.createElement('div');
  ribbon.className = 'env-ribbon';
  ribbon.setAttribute('role', 'note');
  ribbon.setAttribute('aria-label', `This is Data Hub ${env}, to test in: not prod`);
  ribbon.innerHTML = `<span>${env.replace(/[^a-z0-9-]/gi, '')}</span>`;
  document.body.prepend(ribbon);
  document.title = `${env} · ${document.title}`;
})();

// Making a Lens, its fields (DEC-UX-227): a field no Resource names takes the description of a field of its Resources,
// searched by name and words, or one its author writes; Change does the same for any field
{
  const list = document.getElementById('lf-list');
  if (list) {
    const FIELDS = [
      ['Weekly lead volume', 'week_start', 'DATE', 'The Monday of the week the lead came in.'],
      ['Weekly lead volume', 'lead_source', 'STRING', 'Where the lead came in: the website, the app, a partner or a mailing.'],
      ['Weekly lead volume', 'lead_channel', 'STRING', 'Channel through which the lead was submitted.'],
      ['Weekly lead volume', 'lead_count', 'INT64', 'Number of credit leads sent to KBC in the week, for the source.'],
      ['Lead sources', 'lead_source', 'STRING', 'Source system code; one row per code.'],
      ['Lead sources', 'source_name', 'STRING', 'The name of the source as colleagues know it.'],
    ];
    const esc = v => String(v).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    let row = null;
    const pick = document.getElementById('lf-pick'), q = document.getElementById('lf-q'), options = document.getElementById('lf-options');
    const draw = () => {
      const words = q.value.trim().toLowerCase();
      const found = FIELDS.filter(f => !words || `${f[1]} ${f[3]}`.toLowerCase().includes(words));
      options.innerHTML = [...new Set(found.map(f => f[0]))].map(r => `<div class="lf-group">${r}</div>`
        + found.filter(f => f[0] === r).map(f => `<button type="button" class="lf-option" data-r="${esc(f[0])}" data-f="${f[1]}"><span class="mono">${f[1]}</span><span class="meta">${f[2]}</span><span class="lf-text">${esc(f[3])}</span></button>`).join('')).join('')
        || '<p class="meta" style="padding:6px 8px">No field of its Resources by these words.</p>';
    };
    const open = target => { row = target; target.querySelector('.lf-desc').append(pick); pick.hidden = false; draw(); q.focus(); };
    list.addEventListener('click', e => {
      const at = e.target.closest('.lf-row'); if (!at) return;
      if (e.target.closest('[data-lf-pick]')) { open(at); return; }
      if (e.target.closest('[data-lf-write]')) {
        at.classList.remove('lf-missing');
        at.querySelector('.lf-desc').innerHTML = `<span class="lf-from"><i class="ph ph-pencil-simple"></i>Written by you</span><textarea rows="2" aria-label="Description"></textarea>`;
        at.querySelector('textarea').focus(); return;
      }
      const option = e.target.closest('.lf-option');
      if (option && row) {
        const f = FIELDS.find(x => x[0] === option.dataset.r && x[1] === option.dataset.f);
        document.body.append(pick); pick.hidden = true;
        row.classList.remove('lf-missing');
        row.querySelector('.lf-desc').innerHTML = `<span class="lf-from"><i class="ph ph-arrow-bend-down-right"></i>Taken from ${esc(f[0])} · <span class="mono">${f[1]}</span></span><p>${esc(f[3])}</p>`;
        if (!row.querySelector('.lf-change')) row.insertAdjacentHTML('beforeend', '<button class="text-link lf-change" type="button" data-lf-pick>Change</button>');
        row = null;
      }
    });
    q.addEventListener('input', draw);
    if (new URLSearchParams(location.search).get('lf') === 'pick') { document.querySelector('[data-group="step"] [data-target="4"]')?.click(); open(document.getElementById('lf-leads')); }
  }
}

// Making a Lens as a flow (DEC-UX-229): Back and Next open the step before or after, as a click on it on the right does
document.addEventListener('click', e => {
  const go = e.target.closest('[data-step-go]');
  if (go) { document.querySelector(`[data-group="step"] [data-target="${go.dataset.stepGo}"]`)?.click(); document.querySelector('.nq-left')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
});

// The quick window (DEC-UX-237): Cmd+Shift+P or Cmd+K (Ctrl on Windows), anywhere in Data Hub, also while typing in the SQL
// editor. Empty, it lists the commands of the screen it opened on (a page declares them in window.QUICK), the queries
// of the active Project with their keys (DEC-UX-317), and Go to: every section. Typed, it searches those and everything the User may see,
// Resources, Collections, Lenses, their queries and Learning Cards, grouped by kind, each with its kind on the right.
// Up and Down move, Enter does what the row says, Escape, the shortcut again or a click beside it closes it.
// Empty, it lists first what the User did from it in this session, most recent first, five at most (DEC-UX-242). The
// first nine rows that can be done carry ⌘1 to ⌘9: that key highlights the row, and Enter then does it; while the window
// is open, ⌘1 to ⌘9 no longer open a query of the row, whose key shows in its name line.
// What the User may never do is not listed; what they cannot do right now is greyed, with why (DEC-UX-207).
// Prototype: ?quick=open opens it, ?quick=open&q=lead with a search typed.
// A link with ?quick-search=lead on any screen opens it searching, and the address loses it (DEC-UX-379).
(() => {
  const role = () => document.documentElement.dataset.role || 'colleague';
  // The queries of the active Project, in its row (DEC-UX-317)
  const FLAGGED = [
    { title: 'Leads per source name', meta: '⌘1', href: 'query.html' },
    { title: 'Partner share per week', meta: '⌘2', href: 'query.html' },
    { title: 'Listings per postal code, last 28 days', meta: '⌘3', href: 'query.html' },
    { title: 'Saved searches by price band', meta: '⌘4', href: 'query.html' },
  ];
  const GO = [
    { icon: 'ph-fill ph-stack', title: 'Collections', href: 'collections-start.html', words: 'home start' },
    { icon: 'ph-fill ph-terminal-window', title: 'Query', href: 'query-new.html', words: 'sql' },
    { icon: 'ph-fill ph-chart-bar', title: 'Charts', href: 'charts.html', words: 'semgraph gallery' },
    { icon: 'ph-fill ph-chat-circle-text', title: 'Messages', href: 'messages.html', meta: '3 unread', words: 'message centre inbox' },
    { icon: 'ph-fill ph-graduation-cap', title: 'Learning Centre', href: 'learning-start.html', words: 'cards learn' },
    { icon: 'ph ph-user-circle', title: 'My page', href: 'my-page.html', words: 'profile background language slack' },
    { icon: 'ph ph-users-three', title: 'Groups', href: 'groups.html', words: 'team owner unit' },
    { icon: 'ph-fill ph-toolbox', title: 'Admin · Webhooks', href: 'admin-webhooks.html', for: 'datateam', words: 'dbt' },
    { icon: 'ph-fill ph-toolbox', title: 'Admin · Users', href: 'admin-users.html', for: 'datateam' },
    { icon: 'ph-fill ph-toolbox', title: 'Admin · Permission groups', href: 'admin-permission-groups.html', for: 'datateam' },
  ];
  const COMMANDS = [
    { icon: 'ph-fill ph-plus-circle', title: 'New query', meta: 'choose its Resources, the Lenses on them first', href: 'query-new.html', words: 'start sql' },
    // A blank query, without Resources, only for a power user, who may write SQL on tables outside Data Hub (DEC-UX-293)
    { icon: 'ph ph-file-plus', title: 'New blank query', meta: 'no Resources yet: SQL on any table Data Hub knows', href: 'query.html?empty=1&blank=1', for: 'datateam', words: 'empty blank sql outside power start' },
    // An empty query in a Project, one row for each, the Project worked in first (DEC-UX-293, DEC-UX-290)
    ...['Credit leads Q4', 'Partner review', 'Listings audit'].map(name => ({ icon: 'ph ph-folders', title: `New query in ${name}`, meta: 'an empty query at the end of its row; you work in it', href: 'query.html?empty=1', words: 'project new empty blank start' })),
    { icon: 'ph ph-moon', title: 'Switch light or dark', run: () => document.getElementById('theme')?.click(), words: 'theme day night' },
    // The panel, on every screen that has one, and on Query reading the queries again (DEC-UX-254)
    { icon: 'ph ph-sidebar-simple', title: 'Hide the panel', run: () => document.querySelector('.panel')?.toggleAttribute('hidden'), words: 'toggle side menu sidebar collapse expand panel' },
    ...(location.pathname.includes('query') ? [{ icon: 'ph ph-arrows-clockwise', title: 'Refresh the queries', meta: 'reads them again, such as those Claude made', run: () => {}, words: 'reload update refresh claude' }] : []),
    // On the screens of Query, a new Project, as the + over the Projects in the panel does (DEC-UX-288)
    ...(location.pathname.includes('query') && !location.pathname.includes('query.html') ? [{ icon: 'ph ph-folder-simple-plus', title: 'New project', meta: 'a set of queries to work on, alone or together', run: () => window.openRowPop?.('newproj'), words: 'project create make folder' }] : []),
  ];
  const ITEMS = [
    { group: 'Resources', icon: 'ph ph-table', title: 'Weekly lead volume', meta: 'Credit leads · 4 · Explored', href: 'resource-overview.html' },
    { group: 'Resources', icon: 'ph ph-table', title: 'Lead sources', meta: 'Credit leads · 2 · Described', href: 'resource-overview.html' },
    { group: 'Resources', icon: 'ph ph-table', title: 'Listings', meta: 'Listings and sales · 3 · Confirmed', href: 'resource-overview.html' },
    { group: 'Resources', icon: 'ph ph-table', title: 'Leads per day', meta: 'Credit leads · 1 · Available', href: 'resource-overview.html' },
    { group: 'Resources', icon: 'ph ph-table', title: 'Partner contracts', meta: 'Partners · 4 · Explored', href: 'resource-overview.html' },
    { group: 'Collections', icon: 'ph ph-coins', title: 'Credit leads', meta: '12 Resources · 4 Lenses', href: 'collection-overview.html' },
    { group: 'Collections', icon: 'ph ph-house-line', title: 'Listings and sales', meta: '9 Resources', href: 'collection-overview.html' },
    { group: 'Lenses', icon: 'ph ph-aperture', title: 'Leads per source name', meta: 'Credit leads', href: 'lens.html' },
    { group: 'Lenses', icon: 'ph ph-aperture', title: 'Lead quality by partner', meta: 'Credit leads', href: 'lens.html' },
    // The Projects the User is in (DEC-UX-285, DEC-UX-288)
    { group: 'Projects', icon: 'ph-fill ph-folders', title: 'Credit leads Q4', meta: '14 queries · with 3 colleagues', href: 'query-project.html', words: 'project' },
    { group: 'Projects', icon: 'ph-fill ph-folders', title: 'Partner review', meta: '4 queries · only you', href: 'query-project.html', words: 'project' },
    { group: 'Projects', icon: 'ph-fill ph-folders', title: 'Listings audit', meta: '6 queries · with 4 colleagues', href: 'query-project.html', words: 'project' },
    { group: 'Your queries', icon: 'ph ph-table', title: 'Lead volume per province', meta: 'Mon 26 Oct', href: 'query.html' },
    { group: 'Your queries', icon: 'ph ph-table', title: 'Leads that came back within a week', meta: 'yesterday', href: 'query.html' },
    { group: 'Learning Cards', icon: 'ph ph-graduation-cap', title: 'What one row stands for', meta: '2.1.3 · Grain', href: 'learning-card.html' },
    { group: 'Learning Cards', icon: 'ph ph-graduation-cap', title: 'When a figure is final', meta: 'K5.4', href: 'learning-card.html' },
  ];
  const KIND = { Resources: 'Resource', Collections: 'Collection', Lenses: 'Lens', Projects: 'Project', 'Your queries': 'Query', 'Learning Cards': 'Learning Card' };
  const ORDER = ['Commands', 'This project', 'Projects', 'Resources', 'Collections', 'Lenses', 'Your queries', 'Learning Cards', 'Go to'];
  const back = document.createElement('div');
  back.className = 'quick-backdrop'; back.hidden = true;
  const win = document.createElement('section');
  win.className = 'quick'; win.hidden = true;
  win.setAttribute('role', 'dialog'); win.setAttribute('aria-modal', 'true'); win.setAttribute('aria-label', 'Quick window');
  win.innerHTML = `<div class="quick-head"><i class="ph ph-magnifying-glass" aria-hidden="true"></i>
    <input id="quick-q" placeholder="Search commands, Resources, Lenses, queries…" role="combobox" aria-expanded="true" aria-controls="quick-list" autocomplete="off" spellcheck="false" data-1p-ignore data-lpignore="true" data-bwignore data-form-type="other">
    <span class="quick-where" id="quick-where" hidden></span></div>
    <div class="quick-list" id="quick-list" role="listbox" aria-label="Commands and places"></div>
    <div class="quick-foot"><svg class="logo" width="24" height="16" viewBox="0 0 30 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="var(--text-primary)" stroke-width="2"/><circle cx="20" cy="10" r="8" fill="none" stroke="var(--text-primary)" stroke-width="2"/></svg>
    <span class="meta">↑↓ to move</span><span class="quick-act" id="quick-act">Open</span><span class="kbd">↵</span><span class="sep"></span><span>Close</span><span class="kbd">esc</span></div>`;
  document.body.append(back, win);
  const input = win.querySelector('#quick-q'), list = win.querySelector('#quick-list');
  let rows = [], on = 0;
  // What the User did from the window in this session, most recent first (DEC-UX-242)
  const recent = [];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const bold = (text, q) => { const i = q ? text.toLowerCase().indexOf(q) : -1; return i < 0 ? esc(text) : esc(text.slice(0, i)) + '<b>' + esc(text.slice(i, i + q.length)) + '</b>' + esc(text.slice(i + q.length)); };
  const score = (row, q) => { const t = row.title.toLowerCase(), w = `${t} ${(row.words || '').toLowerCase()} ${(row.meta || '').toLowerCase()}`; return t.startsWith(q) ? 3 : new RegExp(`\\b${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(w) ? 2 : w.includes(q) ? 1 : 0; };
  const visible = r => !r.for || r.for.split(' ').includes(role());
  function draw() {
    const q = input.value.trim().toLowerCase(), ctx = window.QUICK || {};
    const here = (ctx.commands || []).filter(visible).map(r => ({ ...r, group: ctx.group || 'This screen', kind: 'Command' }));
    const all = [
      ...here,
      ...COMMANDS.map(r => ({ ...r, group: 'Commands', kind: 'Command' })),
      // On a query of the active Project, the next and the previous one, round the row (DEC-UX-241)
      ...(document.querySelector('.q-flag.current') ? [
        { icon: 'ph ph-arrow-right', title: 'Next query in the row', meta: 'Partner share per week · ⌘2', href: 'query.html', group: 'This project', kind: 'Command', words: 'next tab switch project row' },
        { icon: 'ph ph-arrow-left', title: 'Previous query in the row', meta: 'Saved searches by price band · ⌘4', href: 'query.html', group: 'This project', kind: 'Command', words: 'previous tab switch back project row' },
      ] : []),
      ...(document.querySelector('.q-flags:not([hidden]) .q-proj') ? FLAGGED.map(r => ({ ...r, icon: 'ph ph-table', group: 'This project', kind: 'Query' })) : []),
      ...ITEMS.map(r => ({ ...r, kind: KIND[r.group] })),
      ...GO.filter(visible).map(r => ({ ...r, group: 'Go to', kind: 'Section' })),
    ];
    let shown;
    if (!q) {
      const usual = [...here, ...all.filter(r => r.group === 'This project'), ...all.filter(r => r.group === 'Go to')];
      const used = recent.map(title => usual.find(r => r.title === title)).filter(Boolean).slice(0, 5);
      shown = [...used.map(r => ({ ...r, group: 'Recently used' })), ...usual.filter(r => !used.includes(r))];
    }
    else {
      const groups = [ctx.group || 'This screen', ...ORDER];
      shown = groups.flatMap(g => all.filter(r => r.group === g).map(r => ({ r, s: score(r, q) })).filter(x => x.s).sort((a, b) => b.s - a.s).slice(0, g === (ctx.group || 'This screen') ? 9 : 4).map(x => x.r));
    }
    // A greyed row is never the one Enter does; with nothing to do, the foot says nothing about Enter
    rows = shown; on = shown.findIndex(r => !r.disabled);
    // ⌘1 to ⌘9 on the first nine rows that can be done
    let picks = 0;
    const pickOf = shown.map(r => (!r.disabled && picks < 9 ? ++picks : null));
    let last = null, html = '';
    shown.forEach((r, i) => {
      if (r.group !== last) { html += `<div class="quick-group" role="presentation">${esc(r.group)}</div>`; last = r.group; }
      html += `<div class="quick-row${i === on ? ' on' : ''}" role="option" id="quick-${i}" data-i="${i}" aria-selected="${i === on}"${r.disabled ? ' aria-disabled="true"' : ''}>`
        + `<i class="${r.icon || 'ph ph-arrow-right'}" aria-hidden="true"></i><span class="quick-title">${bold(r.title, q)}</span>`
        + `<span class="quick-meta">${r.meta ? esc(r.meta) : ''}</span>${r.keys ? `<span class="kbd">${esc(r.keys)}</span>` : ''}<span class="quick-kind">${esc(r.kind)}</span>${pickOf[i] ? `<span class="quick-pick">⌘${pickOf[i]}</span>` : ''}</div>`
        + (r.disabled && r.why ? `<div class="quick-why">${esc(r.why)}</div>` : '');
    });
    list.innerHTML = html || `<div class="quick-none">Nothing found for “${esc(input.value.trim())}”. Data Hub only finds what you may see.</div>`;
    act();
  }
  function act() {
    list.querySelectorAll('.quick-row').forEach(el => { const i = +el.dataset.i; el.classList.toggle('on', i === on); el.setAttribute('aria-selected', String(i === on)); });
    const r = rows[on], label = win.querySelector('#quick-act');
    label.textContent = !r ? '' : r.action || (r.kind === 'Command' ? 'Do it' : r.kind === 'Section' ? 'Go there' : 'Open');
    label.hidden = label.nextElementSibling.hidden = !r;
    input.setAttribute('aria-activedescendant', r ? `quick-${on}` : '');
    list.querySelector(`#quick-${on}`)?.scrollIntoView({ block: 'nearest' });
  }
  function doRow(r) {
    if (!r || r.disabled) return;
    const at = recent.indexOf(r.title);
    if (at >= 0) recent.splice(at, 1);
    recent.unshift(r.title);
    close();
    if (r.href) location.href = r.href;
    else if (r.click) document.querySelector(r.click)?.click();
    else if (r.run) r.run();
  }
  function open() {
    const ctx = window.QUICK || {};
    const where = win.querySelector('#quick-where');
    where.hidden = !ctx.where; where.textContent = ctx.where || '';
    back.hidden = win.hidden = false; input.value = ''; draw(); input.focus();
  }
  function close() { back.hidden = win.hidden = true; }
  window.quickOpen = open;
  document.addEventListener('keydown', e => {
    // Cmd+Shift+P, or Cmd+K, which Firefox leaves to the page (OP-UX-87)
    if ((e.metaKey || e.ctrlKey) && ((e.shiftKey && e.key.toLowerCase() === 'p') || (!e.shiftKey && e.key.toLowerCase() === 'k'))) { e.preventDefault(); e.stopPropagation(); win.hidden ? open() : close(); return; }
    if (win.hidden) return;
    // ⌘1 to ⌘9 highlight that row; Enter does it (DEC-UX-242)
    const pick = /^Digit([1-9])$/.exec(e.code);
    if ((e.metaKey || e.ctrlKey) && !e.shiftKey && pick) {
      e.preventDefault(); e.stopPropagation();
      const at = list.querySelectorAll('.quick-pick')[+pick[1] - 1]?.closest('.quick-row');
      if (at) { on = +at.dataset.i; act(); }
      return;
    }
    const move = d => { if (on < 0) return; let i = on; do { i = (i + d + rows.length) % rows.length; } while (rows[i].disabled && i !== on); on = i; act(); };
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); doRow(rows[on]); }
  }, true);
  input.addEventListener('input', draw);
  list.addEventListener('mousemove', e => { const el = e.target.closest('.quick-row'); if (el && !rows[+el.dataset.i].disabled && +el.dataset.i !== on) { on = +el.dataset.i; act(); } });
  list.addEventListener('click', e => { const el = e.target.closest('.quick-row'); if (el) doRow(rows[+el.dataset.i]); });
  back.addEventListener('click', close);
  document.addEventListener('click', e => { if (e.target.closest('[data-quick-open]')) open(); });
  const params = new URLSearchParams(location.search);
  if (params.get('quick') === 'open') { open(); if (params.get('q')) { input.value = params.get('q'); draw(); } }
  if (params.has('quick-search')) {
    open(); input.value = (params.get('quick-search') || '').slice(0, 200); draw(); input.setSelectionRange(input.value.length, input.value.length);
    params.delete('quick-search');
    history.replaceState(null, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
  }
})();

// A period of the history of Query folds open and shut with a click on its name (DEC-UX-139).
document.querySelectorAll('.q-period').forEach(b => b.addEventListener('click', () => {
  const group = b.closest('.q-group'), on = !group.classList.contains('open');
  group.classList.toggle('open', on); b.setAttribute('aria-expanded', String(on));
}));
