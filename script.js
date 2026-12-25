// The area revealed when you pull past the top or bottom of the page is painted with the <html> background.
// Past the top it should match the page; past the bottom it should match the footer.
// It switches at the halfway point (body covers it there), so a fast scroll never reaches the bottom before the colour has changed.
function paintCanvas() {
  const root = document.documentElement;
  const dark = root.getAttribute("data-theme") === "dark";
  const footer = document.querySelector(".site-footer");
  const nearBottom = window.scrollY * 2 >= root.scrollHeight - window.innerHeight;
  root.style.backgroundColor = nearBottom && footer ? getComputedStyle(footer).backgroundColor : (dark ? "#14161B" : "#F2F2F2");
}
let canvasQueued = false;
const queueCanvas = () => {
  if (canvasQueued) return;
  canvasQueued = true;
  requestAnimationFrame(() => { canvasQueued = false; paintCanvas(); });
};
window.addEventListener("scroll", queueCanvas, { passive: true });
window.addEventListener("resize", queueCanvas, { passive: true });

// iOS Safari tints the area above the page (status bar / top edge) from <meta name="theme-color">, so keep it in step with light/dark.
// Replacing the tag (not just editing it) makes Safari repaint straight away instead of waiting for a refresh.
function paintBrowserChrome() {
  const dark = document.documentElement.getAttribute("data-theme") === "dark";
  const color = dark ? "#14161B" : "#F2F2F2";
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.remove());
  const meta = document.createElement("meta");
  meta.name = "theme-color";
  meta.content = color;
  document.head.appendChild(meta);
  paintCanvas();
  // iOS Safari only re-samples the colour of the strip above the page when the page scrolls, so give it a 1px scroll and put it back.
  if (paintBrowserChrome.ready) {
    // password page: the page can't scroll (so the nudge below does nothing), but the fixed password layer covers the top edge.
    // Taking that layer out of the page and putting it straight back makes Safari re-read its colour for the strip above the page.
    const gate = document.querySelector(".gate");
    if (gate && gate.parentNode) {
      requestAnimationFrame(() => {
        const parent = gate.parentNode, next = gate.nextSibling;
        if (!parent) return;
        parent.removeChild(gate);
        requestAnimationFrame(() => parent.insertBefore(gate, next));
      });
    }
    const y = window.scrollY;
    requestAnimationFrame(() => {
      window.scrollTo({ top: y + 1, behavior: "instant" });
      requestAnimationFrame(() => window.scrollTo({ top: y, behavior: "instant" }));
    });
  }
}
paintBrowserChrome();
paintBrowserChrome.ready = true;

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

// dark mode toggle (the saved choice is applied early by a tiny inline script in each page's <head>)
(() => {
  const btn = document.querySelector(".theme-toggle");
  if (!btn) return;
  const root = document.documentElement;
  const sync = () => {
    const dark = root.getAttribute("data-theme") === "dark";
    btn.setAttribute("aria-pressed", dark);
    btn.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
  };
  btn.addEventListener("click", () => {
    const dark = root.getAttribute("data-theme") !== "dark";
    if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
    try {
      sessionStorage.setItem("theme", dark ? "dark" : "light");
      sessionStorage.setItem("themeSys", window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    } catch (e) {}
    sync();
    paintBrowserChrome();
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
    let saved = null;
    const sysDark = !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    try {
      saved = sessionStorage.getItem("theme");
      // a toggle choice only counts while the device setting is still what it was when the choice was made
      if (saved && sessionStorage.getItem("themeSys") !== (sysDark ? "dark" : "light")) { saved = null; sessionStorage.removeItem("theme"); }
    } catch (e) {}
    // a choice made with the toggle lasts for this visit only (this tab); otherwise the page follows the device's light/dark setting
    const dark = saved === "dark" || (saved !== "light" && !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches));
    const root = document.documentElement;
    if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
    paintBrowserChrome();
    document.querySelectorAll(".theme-toggle").forEach((b) => {
      b.setAttribute("aria-pressed", dark);
      b.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
    });
  };
  window.addEventListener("pageshow", (e) => { if (e.persisted) apply(); });
  window.addEventListener("storage", (e) => { if (e.key === "theme") apply(); });
  // if the device switches between light and dark (for example automatically at sunset) and no choice was saved here, follow it live
  if (window.matchMedia) {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const follow = () => apply(); // the device changed: apply() drops any older toggle choice and follows the device
    if (mq.addEventListener) mq.addEventListener("change", follow); else if (mq.addListener) mq.addListener(follow);
  }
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
