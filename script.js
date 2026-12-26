const isSafari = "GestureEvent" in window; // Safari on Mac, iPhone and iPad
const isMacSafari = isSafari && !(window.CSS && CSS.supports("-webkit-touch-callout", "none"));
if (isMacSafari) { // solid navbar and top bar there (see .bar-fill and .bar-strip in style.css)
  document.documentElement.classList.add("is-mac-safari");
  const add = (cls, parent) => {
    const el = document.createElement("div");
    el.className = cls;
    el.setAttribute("aria-hidden", "true");
    parent.prepend(el);
  };
  const bar = document.querySelector(".site-header");
  if (bar) { add("bar-fill", bar); add("bar-strip", document.body); }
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
  const setEdge = () => {
    const max = Math.max(1, root.scrollHeight - window.innerHeight);
    const footer = !root.classList.contains("gate-open"); // the password page has none, so it stays the page colour all the way
    const v = footer && (window.scrollY / max) > 0.5 ? "var(--tint)" : "var(--bg)";
    if (v !== last) { root.style.setProperty("--edge", v); last = v; }
  };
  let ticking = false;
  const queue = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; setEdge(); }); } };
  window.addEventListener("scroll", queue, { passive: true });
  window.addEventListener("resize", queue);
  window.addEventListener("load", setEdge);
  window.addEventListener("pageshow", setEdge);
  setEdge();
})();

document.documentElement.classList.add("js");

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


// Photos: fetch every slideshow/feature photo right after the page itself has loaded, so they are already there by the time you scroll or a slide changes
window.addEventListener("load", () => {
  document.querySelectorAll("main img").forEach((img) => {
    if (img.complete) return;
    const pre = new Image();
    pre.decoding = "async";
    pre.src = img.currentSrc || img.src;
  });
});

// Slideshows: <div class="frame slideshow"> with <img> children
document.querySelectorAll(".slideshow").forEach((show, n) => {
  const slides = Array.from(show.querySelectorAll("img"));
  if (slides.length < 2) return;

  const dots = document.createElement("div");
  dots.className = "dots";
  const buttons = slides.map((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.setAttribute("aria-label", `Show image ${i + 1}`);
    b.addEventListener("click", () => { go(i); restart(); });
    dots.appendChild(b);
    return b;
  });
  show.appendChild(dots);
  dots.style.setProperty("--dur", (5000 + n * 150) + "ms");

  [["prev", "Previous image", "M26 10H2M10 2L2 10l8 8", -1], ["next", "Next image", "M2 10h24M18 2l8 8-8 8", 1]].forEach(([cls, label, path, step]) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = `slide-nav ${cls}`;
    b.setAttribute("aria-label", label);
    b.innerHTML = `<svg viewBox="0 0 28 20" aria-hidden="true"><path d="${path}"/></svg>`;
    b.addEventListener("click", () => { go(current + step); restart(); });
    show.appendChild(b);
  });

  let current = 0;
  let timer;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function go(i) {
    current = (i + slides.length) % slides.length;
    slides.forEach((s, k) => s.classList.toggle("active", k === current));
    buttons.forEach((b, k) => {
      b.classList.remove("active");
      b.classList.toggle("seen", k < current);
      if (k === current) { void b.offsetWidth; b.classList.add("active"); }   // restarts the progress fill
    });
  }
  function restart() {
    clearInterval(timer);
    if (!reduce) timer = setInterval(() => go(current + 1), 5000 + n * 150);
  }

  go(0);
  restart();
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
  document.querySelectorAll(".bar-strip").forEach((el) => el.remove());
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
