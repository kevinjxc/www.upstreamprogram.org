const isSafari = "GestureEvent" in window; // Safari on Mac, iPhone and iPad
const isMacSafari = isSafari && !(window.CSS && CSS.supports("-webkit-touch-callout", "none"));
if (isMacSafari) { // keeps its top bar the page's colour (see .bar-fill in style.css)
  document.documentElement.classList.add("is-mac-safari");
  const add = (cls, parent) => {
    const el = document.createElement("div");
    el.className = cls;
    el.setAttribute("aria-hidden", "true");
    parent.prepend(el);
  };
  const bar = document.querySelector(".site-header");
  if (bar) { add("bar-fill", bar); }
  // A refresh part-way down: Safari can draw one frame before the navbar turns solid, so start it solid (until html.settled)
  const key = "scrolled:" + location.pathname, nav = performance.getEntriesByType("navigation")[0];
  try {
    if (nav && nav.type !== "navigate" && sessionStorage.getItem(key)) document.documentElement.classList.add("starts-scrolled");
    window.addEventListener("pagehide", () => window.scrollY > 8 ? sessionStorage.setItem(key, "1") : sessionStorage.removeItem(key));
  } catch (e) { /* storage blocked: nothing to remember */ }
}

// Keep the browser's own tint (iOS top strip / address bar colour) in step with light/dark.
function paintBrowserChrome() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const color = dark ? "#14161B" : "#F2F2F2";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = color;
  document.head.appendChild(meta);
}
paintBrowserChrome();

// Colour of the stretched area when the page is pulled past an end: page colour in the top half, footer colour in the bottom half.
// (Safari fills that area with one solid colour from html/body, so the variable is switched as you scroll.)
(function () {
  const root = document.documentElement;
  if (isMacSafari) {
    // Safari on Mac also colours its top bar from html/body, so there they always keep the page colour. The footer colour past the end comes
    // from a block behind the page instead (.past-end in style.css); it only comes into view when the page is pulled past its end.
    if (!document.querySelector(".site-footer")) return;
    const block = document.createElement("div");
    block.className = "past-end";
    block.setAttribute("aria-hidden", "true");
    document.body.appendChild(block);
    return;
  }
  let last = "";
  // While the page is pinched, the area around it keeps the page colour the whole time. Zooming changes the scroll numbers, so they would flip the colour
  // halfway. It starts when a second finger lands and ends once the zoom is back to normal and the bounce is over.
  let fingers = false, gesture = false, heldUntil = 0, release;
  const pinched = () => fingers || gesture || performance.now() < heldUntil || Math.abs((window.visualViewport ? window.visualViewport.scale : 1) - 1) > .01;
  const hold = () => { heldUntil = performance.now() + 700; clearTimeout(release); release = setTimeout(setEdge, 720); setEdge(); };
  const setEdge = () => {
    const max = Math.max(1, root.scrollHeight - window.innerHeight);
    const footer = !root.classList.contains("gate-open"); // the password page has none, so it stays the page colour all the way
    const v = footer && !pinched() && (window.scrollY / max) > 0.5 ? "var(--tint)" : "var(--bg)";
    if (v !== last) { root.style.setProperty("--edge", v); last = v; }
  };
  let ticking = false;
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; setEdge(); }); } };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  window.addEventListener("load", setEdge);
  window.addEventListener("pageshow", setEdge);
  const on = (type, fn) => window.addEventListener(type, fn, { passive: true });
  on("touchstart", (e) => { if (e.touches.length > 1) { fingers = true; hold(); } else gesture = false; });
  ["touchend", "touchcancel"].forEach((t) => on(t, (e) => { if (fingers && e.touches.length < 2) { fingers = false; hold(); } }));
  on("gesturestart", () => { gesture = true; hold(); });
  on("gestureend", () => { gesture = false; hold(); });
  if (window.visualViewport) window.visualViewport.addEventListener("resize", () => { if (pinched()) hold(); else setEdge(); });
  setEdge();
})();

document.documentElement.classList.add("js");

// Smooth scrolling and the navbar's fade start only after the browser has put a refreshed page back where it was (see html.settled in style.css)
window.addEventListener("load", () => setTimeout(() => document.documentElement.classList.add("settled"), 150));

// Mobile menu
const hamburger = document.querySelector(".hamburger");
const menu = document.querySelector(".menu");

if (hamburger && menu) {
  const setOpen = (open) => {
    hamburger.classList.toggle("active", open);
    menu.classList.toggle("active", open);
    hamburger.setAttribute("aria-expanded", String(open));
  };
  hamburger.addEventListener("click", () => setOpen(!menu.classList.contains("active")));
  menu.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => setOpen(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") setOpen(false); });
}

// Header shadow on scroll
const header = document.querySelector(".site-header");
if (header) {
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
  onScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
}

// Footer year
document.querySelectorAll(".current-year").forEach((el) => {
  el.textContent = new Date().getFullYear();
});


// Photos: fetch every photo right after the page itself has loaded, so they are already there by the time you scroll or click through the stack
window.addEventListener("load", () => {
  document.querySelectorAll("main img").forEach((img) => {
    if (img.complete) return;
    const pre = new Image();
    pre.decoding = "async";
    pre.src = img.currentSrc || img.src;
  });
});

// Home photo stack: <div class="deck"> with <img data-pos="0..."> children. Each click deals the top photo to the back.
document.querySelectorAll(".deck").forEach((deck) => {
  const cards = Array.from(deck.querySelectorAll("img"));
  if (cards.length < 2) return;
  let top = 0;
  const place = () => cards.forEach((c, k) => {
    const pos = (k - top + cards.length) % cards.length;
    c.dataset.pos = pos;
    if (pos) c.setAttribute("aria-hidden", "true"); else c.removeAttribute("aria-hidden");
  });
  cards.forEach((c) => c.addEventListener("animationend", () => c.classList.remove("deal")));
  const next = document.createElement("button");
  next.type = "button";
  next.className = "deck-next";
  next.setAttribute("aria-label", "Show Next Photo");
  next.addEventListener("click", () => {
    const out = cards[top];
    out.style.setProperty("--dir", top % 2 ? -1 : 1); // right, then left
    out.classList.remove("deal");
    void out.offsetWidth; // restarts the animation on quick clicks
    out.classList.add("deal");
    top = (top + 1) % cards.length;
    place();
  });
  deck.appendChild(next);
  place();
});

// Scroll reveal
const revealEls = document.querySelectorAll(".reveal");
if ("IntersectionObserver" in window) {
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.01, rootMargin: "0px 0px 60px 0px" });
  revealEls.forEach((el) => io.observe(el));
} else {
  revealEls.forEach((el) => el.classList.add("in"));
}

// frosted navbar only once the page has scrolled (see .site-header::before)
(function () {
  const header = document.querySelector(".site-header");
  if (!header) return;
  const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
  update();
  window.addEventListener("scroll", update, { passive: true });
})();

// Safari paints its own strip above the navbar and re-reads the navbar's colour only when a pinned element is added or removed.
// So while the colours fade, swap one tiny invisible pinned element for another on every frame: the strip then follows the fade.
let followRun = 0;
function followFade(ms) {
  if (!isSafari) return;
  const page = document.querySelector("main") || document.body;
  const run = ++followRun, end = performance.now() + ms;
  let dot;
  const step = (now) => {
    if (dot) dot.remove();
    if (run !== followRun) return;
    if (now > end) { paintBrowserChrome(); return; }
    const meta = document.querySelector('meta[name="theme-color"]'); // older Safari tints its bar from this
    if (meta) meta.content = getComputedStyle(page).backgroundColor;
    dot = document.createElement("div");
    dot.setAttribute("aria-hidden", "true");
    dot.style.cssText = "position:fixed;left:0;top:50%;width:1px;height:1px;pointer-events:none";
    document.body.appendChild(dot);
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Marks text that has its parent's colour in both modes (see .shares-colour in style.css). Both modes are read without anything being drawn in between.
function markSharedColours(toDark) {
  const root = document.documentElement, all = [document.body, ...document.body.querySelectorAll("*")];
  const read = () => all.map((el) => getComputedStyle(el).color);
  const set = (dark) => { if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme"); };
  root.classList.add("theme-measure");
  const from = read();
  set(toDark);
  const to = read();
  set(!toDark);
  const place = new Map(all.map((el, i) => [el, i]));
  all.forEach((el, i) => {
    const p = place.get(el.parentElement);
    el.classList.toggle("shares-colour", p !== undefined && from[i] === from[p] && to[i] === to[p]);
  });
  void root.offsetWidth;
  root.classList.remove("theme-measure");
}

// dark mode toggle (the saved choice is applied early by a tiny inline script in each page's <head>)
(() => {
  const btn = document.querySelector(".theme-toggle");
  if (!btn) return;
  const root = document.documentElement;
  let fadeTimer;
  const sync = () => {
    const dark = root.getAttribute("data-theme") === "dark";
    document.querySelectorAll(".theme-toggle").forEach((b) => { // the password page has its own copy
      b.setAttribute("aria-pressed", dark);
      b.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
    });
  };
  btn.addEventListener("click", () => {
    const dark = root.getAttribute("data-theme") !== "dark";
    try { localStorage.setItem("theme", dark ? "dark" : "light"); } catch (e) {}
    const swap = () => {
      if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
      sync();
      paintBrowserChrome();
    };
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // A view transition is a picture of the page that stops at Safari's bars, so on phones and in Safari the live page's colours fade instead.
    const live = isSafari || window.matchMedia("(max-width: 860px)").matches;
    if (!calm && !live && document.startViewTransition) {
      // whole-page crossfade from the old look to the new one (gradients and images included)
      root.classList.add("theme-vt");
      const vt = document.startViewTransition(swap);
      vt.finished.finally(() => root.classList.remove("theme-vt"));
    } else if (!calm) {
      // phones and older browsers: fade the colours in place
      markSharedColours(dark);
      root.classList.add("theme-switching");
      void root.offsetWidth; // start from the old colours
      swap();
      followFade(700);
      clearTimeout(fadeTimer);
      fadeTimer = setTimeout(() => root.classList.remove("theme-switching"), 600);
    } else {
      swap();
      followFade(200);
    }
  });
  sync();
})();

// 2027 refresh: the glow on cards follows the mouse
document.addEventListener("pointermove", (e) => {
  if (e.pointerType && e.pointerType !== "mouse") return;
  const card = e.target.closest && e.target.closest(".perk-card, .contact-card, .cur-card, .stat");
  if (!card) return;
  const r = card.getBoundingClientRect();
  card.style.setProperty("--mx", (e.clientX - r.left) + "px");
  card.style.setProperty("--my", (e.clientY - r.top) + "px");
}, { passive: true });


// keep the chosen theme when a page comes back from the back/forward cache (swiping back) or another tab changes it
(() => {
  const apply = () => {
    let dark = false;
    try { dark = localStorage.getItem("theme") === "dark"; } catch (e) {}
    const root = document.documentElement;
    if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
    paintBrowserChrome();
    document.querySelectorAll(".theme-toggle").forEach((b) => {
      b.setAttribute("aria-pressed", dark);
      b.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
    });
  };
  window.addEventListener("pageshow", (e) => { if (e.persisted) { apply(); followFade(200); } });
  window.addEventListener("storage", (e) => { if (e.key === "theme") { apply(); followFade(200); } });
})();

// STREAM letters: tell each card where it sits inside the row so one gradient can span all six
(() => {
  const wrap = document.querySelector(".letters");
  if (!wrap) return;
  const letters = [...wrap.querySelectorAll(".letter")];
  const layout = () => {
    letters.forEach((l) => {
      l.style.setProperty("--cw", wrap.offsetWidth + "px");
      l.style.setProperty("--ch", wrap.offsetHeight + "px");
      l.style.setProperty("--lx", l.offsetLeft + "px");
      l.style.setProperty("--ly", l.offsetTop + "px");
    });
  };
  layout();
  window.addEventListener("resize", layout);
  window.addEventListener("load", layout);
  if (window.ResizeObserver) new ResizeObserver(layout).observe(wrap);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
})();

// Home stats: numbers count up once, when they scroll into view
(() => {
  const nums = [...document.querySelectorAll(".stat .num")];
  if (!nums.length || !("IntersectionObserver" in window)) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const parse = (t) => {
    const m = t.match(/^(\D*)([\d,]*\.?\d+)(.*)$/);
    if (!m) return null;
    const raw = m[2];
    return { pre: m[1], end: parseFloat(raw.replace(/,/g, "")), dec: (raw.split(".")[1] || "").length, comma: raw.includes(","), post: m[3] };
  };
  const fmt = (p, v) => {
    let s = v.toFixed(p.dec);
    if (p.comma) { const [i, d] = s.split("."); s = Number(i).toLocaleString("en-US") + (d ? "." + d : ""); }
    return p.pre + s + p.post;
  };
  const run = (el, p) => {
    const dur = 1500, t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = fmt(p, p.end * e);
      if (k < 1) requestAnimationFrame(tick); else el.textContent = p.final;
    };
    requestAnimationFrame(tick);
  };
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const p = e.target._p;
      if (p) run(e.target, p);
    });
  }, { threshold: 0.4 });
  nums.forEach((el) => {
    const p = parse(el.textContent.trim());
    if (!p) return;
    p.final = el.textContent;
    el._p = p;
    el.textContent = fmt(p, 0);
    io.observe(el);
  });
})();

// light/dark wave graphics: load both versions up front so the switch can fade between them without a blink
window.addEventListener("load", () => {
  const keep = (window.__waves = []);
  for (const sheet of document.styleSheets) {
    let rules; try { rules = sheet.cssRules; } catch (e) { continue; }
    for (const r of rules) for (const m of (r.cssText || "").matchAll(/url\("(data:image\/svg\+xml[^"]+)"\)/g)) {
      const img = new Image(); img.src = m[1]; keep.push(img);
    }
  }
});

// Shrinking or widening the window reflows the page; keep whatever is being read in the same spot instead of letting it slide away
(() => {
  const LINE = 110; // just below the navbar
  let width = window.innerWidth, spot = null, settle = 0, resizing = false;
  const remember = () => {
    spot = null;
    if (window.scrollY < 80) return; // at the top, stay at the top
    // a heading in the upper part of the window is what people have their eyes on; otherwise use the text or photo just below the navbar
    for (const h of document.querySelectorAll("main :is(h1, h2, h3)")) {
      const r = h.getBoundingClientRect();
      if (r.height && r.top >= 60 && r.top < window.innerHeight * 0.55) { spot = { el: h, part: 0, y: r.top }; return; }
    }
    for (const el of document.querySelectorAll("main :is(h1, h2, h3, p, li, img, label, .btn), footer :is(h2, h3, p, li)")) {
      const r = el.getBoundingClientRect();
      if (!r.height || r.bottom <= LINE) continue;
      // already partly past the line: hold the same point inside it; otherwise hold its top edge
      spot = r.top < LINE ? { el, part: (LINE - r.top) / r.height, y: LINE } : { el, part: 0, y: r.top };
      return;
    }
  };
  const hold = () => {
    if (!spot || !spot.el.isConnected) return;
    const r = spot.el.getBoundingClientRect();
    const off = r.top + r.height * spot.part - spot.y;
    if (r.height && Math.abs(off) > 1) window.scrollBy({ top: off, behavior: "instant" });
  };
  window.addEventListener("scroll", () => {
    if (resizing) return;
    clearTimeout(settle);
    settle = setTimeout(() => { remember(); settle = setTimeout(remember, 1100); }, 120); // again once sections have finished sliding in
  }, { passive: true });
  window.addEventListener("resize", () => {
    if (window.innerWidth === width) return; // phones: the address bar sliding away only changes the height
    width = window.innerWidth;
    resizing = true;
    document.documentElement.style.overflowAnchor = "none"; // Chrome's own version of this would move it twice
    hold();
    requestAnimationFrame(hold);
    clearTimeout(settle);
    settle = setTimeout(() => {
      hold();
      resizing = false;
      document.documentElement.style.overflowAnchor = "";
      if (!spot) remember();
    }, 400);
  });
  // the reader scrolls again before the window has settled: follow them, not the old spot
  for (const type of ["wheel", "touchmove", "keydown"]) window.addEventListener(type, () => { if (resizing) { spot = null; } }, { passive: true });
})();
