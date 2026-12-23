/* Curriculum browser: reads curriculum.json (made by sync_curriculum.py) and lets
   visitors move through units and open worksheets without leaving the page. */
(function () {
    var root = document.getElementById("curriculum");
    if (!root) return;

    var data = null;
    var lastFocus = null;

    function el(tag, cls, text) {
        var n = document.createElement(tag);
        if (cls) n.className = cls;
        if (text != null) n.textContent = text;
        return n;
    }

    var TYPE_LABEL = { doc: "Doc", slides: "Slides", sheet: "Sheet", pdf: "PDF", image: "Image", video: "Video", file: "File" };

    /* "[1.2] Equivalent Fractions" -> { num: "1.2", name: "Equivalent Fractions" } */
    function splitTitle(t) {
        var m = /^\[([^\]]+)\]\s*(.*)$/.exec(t);
        var r = m ? { num: m[1], name: m[2] || t } : { num: "", name: t };
        // worksheets are named "Master Copy of ..." in Drive; the page drops that prefix
        r.name = r.name.replace(/^master copy of\s+/i, "");
        r.name = r.name.charAt(0).toUpperCase() + r.name.slice(1);
        return r;
    }

    function fileCount(items) {
        return items.reduce(function (n, i) { return n + (i.type === "folder" ? fileCount(i.children || []) : 1); }, 0);
    }

    /* "2026-12-21T15:45-08:00" -> "12/21/2026" */
    function stamp(iso) {
        var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
        return m ? m[2] + "/" + m[3] + "/" + m[1] : (iso || "");
    }

    /* Drive gives "Sep 11" for this year and "9/11/24" for older files; show both as MM/DD/YY */
    function modDate(s) {
        var yr = String(data && data.generated || "").slice(0, 4);
        var mons = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
        var two = function (n) { return ("0" + n).slice(-2); };
        var m = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2})(?:,\s*(\d{4}))?$/.exec(s || "");
        if (m && mons[m[1].toLowerCase()]) return two(mons[m[1].toLowerCase()]) + "/" + two(m[2]) + "/" + two((m[3] || yr).slice(-2));
        m = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(s || "");
        if (m) return two(m[1]) + "/" + two(m[2]) + "/" + two(m[3].slice(-2));
        return s || "";
    }

    function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

    /* ---------- routing: /resources/ela  /resources/ela/<unitId>  /resources/ela/<unitId>/<subId> ---------- */
    function abs(u) { return /^(https?:)?\/\//.test(u) || u.charAt(0) === "/" ? u : "/" + u; }

    // links from older versions (#ela/...) and from the 404 page (?p=ela/...) become clean paths
    (function tidyAddress() {
        var q = new URLSearchParams(location.search).get("p");
        var legacy = location.hash.replace(/^#/, "");
        if (q) history.replaceState(null, "", "/resources/" + q);
        else if (legacy && /^[\w-]+(\/|$)/.test(legacy)) history.replaceState(null, "", "/resources/" + legacy);
    })();

    function slug(it) {
        return String(it.title).replace(/^\[[^\]]*\]\s*/, "").toLowerCase().replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || it.id;
    }

    function route() {
        var m = location.pathname.match(/^\/resources(?:\.html)?(?:\/(.*))?$/);
        var parts = ((m && m[1]) || "").split("/").filter(Boolean).map(decodeURIComponent);
        var section = data.sections.filter(function (s) { return s.id === parts[0]; })[0] || data.sections[0];
        var trail = [];
        var items = section.items;
        for (var i = 1; i < parts.length; i++) {
            var hit = items.filter(function (it) { return (slug(it) === parts[i] || it.id === parts[i]) && it.type === "folder"; })[0];
            if (!hit) break;
            trail.push(hit);
            items = hit.children || [];
        }
        return { section: section, trail: trail, items: items };
    }

    function hashFor(section, trail) {
        return "/resources/" + [section.id].concat(trail.map(slug)).join("/");
    }

    /* ---------- cards ---------- */
    function folderCard(item, href, isUnit) {
        var t = splitTitle(item.title);
        var a = el("a", "cur-card cur-folder" + (isUnit ? " is-unit" : ""));
        a.href = href;
        a.appendChild(el("span", "cur-num", t.num || "+"));
        a.appendChild(el("h3", "cur-name", t.name));
        a.appendChild(el("p", "cur-meta", plural(fileCount(item.children || []), "Lesson")));
        return a;
    }

    function fileCard(item) {
        var t = splitTitle(item.title);
        var b = el("button", "cur-card cur-file");
        b.type = "button";
        var thumb = el("span", "cur-thumb");
        var label = el("span", "cur-thumb-label", "Lesson");
        thumb.appendChild(label);
        if (item.thumb) {
            var img = el("img");
            img.src = abs(item.thumb);
            img.alt = "";
            img.loading = "lazy";
            img.referrerPolicy = "no-referrer";
            img.addEventListener("error", function () { img.remove(); });
            thumb.appendChild(img);
        }
        b.appendChild(thumb);
        var body = el("span", "cur-body");
        var top = el("span", "cur-row");
        top.appendChild(el("span", "cur-chip", t.num ? "Lesson " + t.num : "Lesson"));
        body.appendChild(top);
        body.appendChild(el("span", "cur-name", t.name));
        if (item.modified) body.appendChild(el("span", "cur-meta", "Updated " + modDate(item.modified)));
        b.appendChild(body);
        b.addEventListener("click", function () { openViewer(item, b); });
        return b;
    }

    var ICONS = {"gamepad": "<rect x=\"4\" y=\"26\" width=\"92\" height=\"52\" rx=\"24\" fill=\"#355bf2\"/><path d=\"M30 44v16M22 52h16\" stroke=\"#fff\" stroke-width=\"6\" stroke-linecap=\"round\"/><circle cx=\"68\" cy=\"60\" r=\"6\" fill=\"#aee155\"/><circle cx=\"80\" cy=\"48\" r=\"6\" fill=\"#fff\"/>", "cap": "<path d=\"M50 14L4 38l46 24 46-24z\" fill=\"#355bf2\"/><path d=\"M24 52v18c0 8 12 16 26 16s26-8 26-16V52L50 66z\" fill=\"#355bf2\"/><path d=\"M90 42v28\" stroke=\"#aee155\" stroke-width=\"6\" stroke-linecap=\"round\"/><circle cx=\"90\" cy=\"74\" r=\"6\" fill=\"#aee155\"/>", "timer": "<rect x=\"42\" y=\"6\" width=\"16\" height=\"10\" rx=\"3\" fill=\"#aee155\"/><circle cx=\"50\" cy=\"56\" r=\"38\" fill=\"#355bf2\"/><circle cx=\"50\" cy=\"56\" r=\"29\" fill=\"#fff\"/><path d=\"M50 56V36M50 56l14 8\" stroke=\"#222\" stroke-width=\"6\" stroke-linecap=\"round\" fill=\"none\"/><circle cx=\"50\" cy=\"56\" r=\"4\" fill=\"#aee155\"/>", "check": "<rect x=\"18\" y=\"12\" width=\"64\" height=\"80\" rx=\"10\" fill=\"#355bf2\"/><rect x=\"28\" y=\"26\" width=\"44\" height=\"58\" rx=\"4\" fill=\"#fff\"/><rect x=\"36\" y=\"6\" width=\"28\" height=\"14\" rx=\"5\" fill=\"#aee155\"/><path d=\"M36 52l9 9 18-20\" stroke=\"#355bf2\" stroke-width=\"7\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><path d=\"M36 74h28\" stroke=\"#aee155\" stroke-width=\"6\" stroke-linecap=\"round\"/>", "play": "<rect x=\"8\" y=\"22\" width=\"84\" height=\"58\" rx=\"12\" fill=\"#355bf2\"/><path d=\"M42 38l22 13-22 13z\" fill=\"#fff\"/><rect x=\"22\" y=\"86\" width=\"56\" height=\"6\" rx=\"3\" fill=\"#aee155\"/>", "star": "<circle cx=\"50\" cy=\"52\" r=\"42\" fill=\"#355bf2\"/><path d=\"M50 18l10.5 21.5 23.5 3.4-17 16.6 4 23.5L50 71.8 29 83l4-23.5-17-16.6 23.5-3.4z\" fill=\"#aee155\"/>", "shapes": "<rect x=\"8\" y=\"36\" width=\"46\" height=\"46\" rx=\"8\" fill=\"#355bf2\"/><circle cx=\"66\" cy=\"38\" r=\"26\" fill=\"#aee155\"/><path d=\"M42 92l26-40 26 40z\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linejoin=\"round\"/>", "graph": "<rect x=\"8\" y=\"10\" width=\"84\" height=\"80\" rx=\"10\" fill=\"#fff\"/><path d=\"M24 20v62h62\" stroke=\"#222\" stroke-opacity=\".35\" stroke-width=\"3\" stroke-linecap=\"round\" fill=\"none\"/><path d=\"M26 30C40 100 60 100 84 30\" stroke=\"#355bf2\" stroke-width=\"6\" stroke-linecap=\"round\" fill=\"none\" transform=\"translate(0 -4)\"/><circle cx=\"55\" cy=\"68\" r=\"6\" fill=\"#aee155\"/>", "mic": "<rect x=\"34\" y=\"6\" width=\"32\" height=\"52\" rx=\"16\" fill=\"#aee155\"/><path d=\"M22 44c0 20 12 30 28 30s28-10 28-30\" stroke=\"#355bf2\" stroke-width=\"7\" stroke-linecap=\"round\" fill=\"none\"/><path d=\"M50 74v16M36 92h28\" stroke=\"#355bf2\" stroke-width=\"7\" stroke-linecap=\"round\"/>", "books": "<rect x=\"8\" y=\"64\" width=\"84\" height=\"22\" rx=\"6\" fill=\"#355bf2\"/><rect x=\"16\" y=\"38\" width=\"72\" height=\"22\" rx=\"6\" fill=\"#aee155\"/><rect x=\"10\" y=\"12\" width=\"76\" height=\"22\" rx=\"6\" fill=\"#355bf2\"/><path d=\"M22 75h26M30 49h26M24 23h26\" stroke=\"#fff\" stroke-width=\"4\" stroke-linecap=\"round\"/>", "book": "<path d=\"M50 24C36 14 18 14 6 20v62c12-6 30-6 44 4z\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linejoin=\"round\"/><path d=\"M50 24c14-10 32-10 44-4v62c-12-6-30-6-44 4z\" fill=\"#355bf2\"/><path d=\"M62 38c8-3 18-3 24 0M62 52c8-3 18-3 24 0M62 66c8-3 18-3 24 0\" stroke=\"#fff\" stroke-width=\"4\" stroke-linecap=\"round\" fill=\"none\"/><path d=\"M50 24v62\" stroke=\"#aee155\" stroke-width=\"5\"/>", "doc": "<path d=\"M20 8h42l20 20v64H20z\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"6\" stroke-linejoin=\"round\"/><path d=\"M62 8v20h20\" fill=\"#aee155\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linejoin=\"round\"/><path d=\"M32 46h38M32 60h38M32 74h24\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linecap=\"round\"/>", "news": "<rect x=\"8\" y=\"14\" width=\"84\" height=\"72\" rx=\"8\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"5\"/><rect x=\"18\" y=\"24\" width=\"30\" height=\"24\" rx=\"3\" fill=\"#aee155\"/><path d=\"M56 28h26M56 40h26M18 60h64M18 72h46\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linecap=\"round\"/>", "pencil": "<g transform=\"rotate(40 50 50)\"><rect x=\"38\" y=\"4\" width=\"24\" height=\"12\" rx=\"4\" fill=\"#355bf2\"/><rect x=\"38\" y=\"18\" width=\"24\" height=\"54\" fill=\"#aee155\"/><path d=\"M38 74h24L50 96z\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"3\" stroke-linejoin=\"round\"/><path d=\"M45 87l5 9 5-9z\" fill=\"#355bf2\"/></g>", "bulb": "<path d=\"M50 6C30 6 18 20 18 36c0 12 6 18 12 26 4 5 5 9 5 14h30c0-5 1-9 5-14 6-8 12-14 12-26C82 20 70 6 50 6z\" fill=\"#aee155\"/><rect x=\"34\" y=\"80\" width=\"32\" height=\"8\" rx=\"4\" fill=\"#355bf2\"/><rect x=\"40\" y=\"90\" width=\"20\" height=\"6\" rx=\"3\" fill=\"#355bf2\"/><path d=\"M42 54l8-14 8 14\" stroke=\"#fff\" stroke-width=\"5\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/>", "mag": "<circle cx=\"42\" cy=\"42\" r=\"30\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"9\"/><path d=\"M64 64l24 24\" stroke=\"#aee155\" stroke-width=\"13\" stroke-linecap=\"round\"/><path d=\"M28 36c4-8 12-12 20-10\" stroke=\"#355bf2\" stroke-width=\"5\" stroke-linecap=\"round\" fill=\"none\"/>", "atom": "<g fill=\"none\" stroke=\"#355bf2\" stroke-width=\"5\"><ellipse cx=\"50\" cy=\"50\" rx=\"42\" ry=\"16\"/><ellipse cx=\"50\" cy=\"50\" rx=\"42\" ry=\"16\" transform=\"rotate(60 50 50)\"/><ellipse cx=\"50\" cy=\"50\" rx=\"42\" ry=\"16\" transform=\"rotate(120 50 50)\"/></g><circle cx=\"50\" cy=\"50\" r=\"10\" fill=\"#aee155\"/>", "globe": "<circle cx=\"50\" cy=\"50\" r=\"42\" fill=\"#355bf2\"/><path d=\"M22 34c8-14 26-14 32-4s-4 18-12 22-6 14-16 8-12-14-4-26zM58 58c10-4 22 2 20 12s-12 14-20 8-6-16 0-20z\" fill=\"#aee155\"/>", "rocket": "<path d=\"M50 6c18 12 24 34 20 58H30C26 40 32 18 50 6z\" fill=\"#355bf2\"/><circle cx=\"50\" cy=\"38\" r=\"10\" fill=\"#fff\"/><path d=\"M30 50L14 70l16 2zM70 50l16 20-16 2z\" fill=\"#aee155\"/><path d=\"M40 70h20l-10 22z\" fill=\"#aee155\"/>", "flask": "<path d=\"M38 6h24M42 6v30L14 82a8 8 0 0 0 7 12h58a8 8 0 0 0 7-12L58 36V6\" fill=\"#fff\" stroke=\"#355bf2\" stroke-width=\"6\" stroke-linejoin=\"round\" stroke-linecap=\"round\"/><path d=\"M26 66h48l12 18a4 4 0 0 1-3 7H17a4 4 0 0 1-3-7z\" fill=\"#aee155\"/><circle cx=\"46\" cy=\"76\" r=\"4\" fill=\"#fff\"/><circle cx=\"60\" cy=\"82\" r=\"3\" fill=\"#fff\"/>", "blocks": "<rect x=\"8\" y=\"10\" width=\"60\" height=\"22\" rx=\"6\" fill=\"#355bf2\"/><rect x=\"22\" y=\"38\" width=\"64\" height=\"22\" rx=\"6\" fill=\"#aee155\"/><rect x=\"8\" y=\"66\" width=\"52\" height=\"22\" rx=\"6\" fill=\"#355bf2\"/><circle cx=\"20\" cy=\"21\" r=\"4\" fill=\"#fff\"/><circle cx=\"34\" cy=\"49\" r=\"4\" fill=\"#fff\"/><circle cx=\"20\" cy=\"77\" r=\"4\" fill=\"#fff\"/>", "code": "<rect x=\"6\" y=\"16\" width=\"88\" height=\"68\" rx=\"10\" fill=\"#355bf2\"/><path d=\"M36 38L22 50l14 12M64 38l14 12-14 12\" stroke=\"#fff\" stroke-width=\"6\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\"/><path d=\"M54 34L46 66\" stroke=\"#aee155\" stroke-width=\"6\" stroke-linecap=\"round\"/>", "keys": "<rect x=\"4\" y=\"22\" width=\"92\" height=\"58\" rx=\"10\" fill=\"#355bf2\"/><g fill=\"#fff\"><rect x=\"12\" y=\"30\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"28\" y=\"30\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"44\" y=\"30\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"60\" y=\"30\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"76\" y=\"30\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"12\" y=\"46\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"28\" y=\"46\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"44\" y=\"46\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"60\" y=\"46\" width=\"12\" height=\"12\" rx=\"3\"/><rect x=\"76\" y=\"46\" width=\"12\" height=\"12\" rx=\"3\"/></g><rect x=\"24\" y=\"62\" width=\"52\" height=\"10\" rx=\"4\" fill=\"#aee155\"/>"};

    function addStamp() {
        if (data.generated) root.appendChild(el("p", "cur-stamp", "Last Refreshed " + stamp(data.generated)));
    }

    // centre each icon on its real drawn bounds (the icons are drawn off-centre in their 100x100 boxes)
    function centerIcons(scope) {
        scope.querySelectorAll("g.cur-ic").forEach(function (g) {
            try {
                var b = g.getBBox();
                if (!b.width) { return; }
                g.setAttribute("transform", "translate(" + (400 - 3 * (b.x + b.width / 2)) + " " + (300 - 3 * (b.y + b.height / 2)) + ") scale(3)");
            } catch (e) {}
        });
    }

    function linkCard(l) {
        var a = el("a", "cur-card cur-link");
        a.href = l.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        var thumb = el("span", "cur-thumb");
        thumb.innerHTML = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">' +
            '<g class="cur-ic" transform="translate(250 150) scale(3)">' + (ICONS[l.icon] || "") + "</g></svg>";
        a.appendChild(thumb);
        var body = el("span", "cur-body");
        body.appendChild(el("span", "cur-name", l.title));
        body.appendChild(el("span", "cur-desc", l.description));
        body.appendChild(el("span", "cur-go", l.url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/.*$/, "")));
        a.appendChild(body);
        return a;
    }

    function gameCard(game) {
        var b = el("button", "cur-card cur-game");
        b.type = "button";
        var thumb = el("span", "cur-thumb");
        thumb.appendChild(el("span", "cur-thumb-label", "Game"));
        if (game.image) {
            var img = el("img");
            img.src = abs(game.image) + "?v=3";
            img.alt = "";
            img.loading = "lazy";
            img.addEventListener("error", function () { img.remove(); });
            thumb.appendChild(img);
        }
        b.appendChild(thumb);
        var body = el("span", "cur-body");
        body.appendChild(el("span", "cur-name", game.title));
        body.appendChild(el("span", "cur-desc", game.description));
        b.appendChild(body);
        b.addEventListener("click", function () { openViewer({ title: game.title, preview: abs(game.play) + "?v=5", game: true, w: game.w, h: game.h, maxWidth: game.maxWidth }, b); });
        return b;
    }

    /* ---------- viewer ---------- */
    var viewer = null;

    function buildViewer() {
        viewer = el("div", "cur-viewer");
        viewer.hidden = true;
        viewer.setAttribute("role", "dialog");
        viewer.setAttribute("aria-modal", "true");
        viewer.setAttribute("aria-label", "Preview");
        var panel = el("div", "cur-panel");
        var bar = el("div", "cur-bar");
        bar.appendChild(el("h3", "cur-bar-title"));
        var actions = el("div", "cur-actions");
        var open = el("a", "btn cur-open", "Make a Copy");
        open.target = "_blank";
        open.rel = "noopener";
        var zoom = el("div", "cur-zoom");
        function zbtn(label, aria, svg) {
            var b = el("button", "cur-zbtn");
            b.type = "button";
            b.setAttribute("aria-label", aria);
            b.innerHTML = svg;
            return b;
        }
        var zout = zbtn("-", "Zoom out", '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14"/></svg>');
        var zin = zbtn("+", "Zoom in", '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 12h14M12 5v14"/></svg>');
        var zval = el("button", "cur-zval", "100%");
        zval.type = "button";
        zval.setAttribute("aria-label", "Reset zoom");
        zoom.appendChild(zout);
        zoom.appendChild(zval);
        zoom.appendChild(zin);
        var close = el("button", "cur-close");
        close.type = "button";
        close.setAttribute("aria-label", "Close preview");
        close.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
        close.addEventListener("click", closeViewer);
        actions.appendChild(zoom);
        actions.appendChild(open);
        actions.appendChild(close);
        bar.appendChild(actions);
        var stage = el("div", "cur-stage");
        var frame = el("iframe", "cur-frame");
        frame.title = "Preview";
        frame.setAttribute("allow", "fullscreen; autoplay");
        stage.appendChild(frame);
        panel.appendChild(bar);
        panel.appendChild(stage);
        /* Games are built for a fixed 1450 x 650 screen. The frame keeps that size and is
           scaled to fit; scaling the frame (not the game page) keeps mouse clicks accurate. */
        function fitGame() {
            if (!panel.classList.contains("is-game")) {
                var z = viewer.zoom || 1;
                zval.textContent = Math.round(z * 100) + "%";
                zout.disabled = z <= 0.5;
                zin.disabled = z >= 2;
                /* Zooming resizes the frame's own viewport and scales it back to fit, so the
                   document re-flows (zoom in = larger text, zoom out = more of the page). */
                frame.style.cssText = z === 1 ? "" : "inset:auto;left:0;top:0;width:" + (100 / z) + "%;height:" + (100 / z) + "%;transform-origin:0 0;transform:scale(" + z + ")";
                return;
            }
            var gw = (viewer.game && viewer.game.w) || 1450, gh = (viewer.game && viewer.game.h) || 650;
            var w = stage.clientWidth, h = stage.clientHeight;
            var k = Math.min(w / gw, h / gh);
            frame.style.cssText = "width:" + gw + "px;height:" + gh + "px;inset:auto;left:" + ((w - gw * k) / 2) + "px;top:" + ((h - gh * k) / 2) + "px;transform-origin:0 0;transform:scale(" + k + ")";
        }
        viewer.fitGame = fitGame;
        function setZoom(z) { viewer.zoom = Math.max(0.5, Math.min(2, Math.round(z * 100) / 100)); fitGame(); }
        zout.addEventListener("click", function () { setZoom((viewer.zoom || 1) - 0.25); });
        zin.addEventListener("click", function () { setZoom((viewer.zoom || 1) + 0.25); });
        zval.addEventListener("click", function () { setZoom(1); });
        if (window.ResizeObserver) new ResizeObserver(fitGame).observe(stage);
        viewer.appendChild(panel);
        viewer.addEventListener("click", function (e) { if (e.target === viewer) closeViewer(); });
        document.body.appendChild(viewer);
    }

    function openViewer(item, trigger) {
        if (!viewer) buildViewer();
        lastFocus = trigger;
        var vt = splitTitle(item.title);
        viewer.querySelector(".cur-bar-title").textContent = (vt.num ? vt.num + " · " : "") + vt.name;
        var open = viewer.querySelector(".cur-open");
        open.hidden = !item.open;
        if (item.open) {
            // Docs, Slides and Sheets offer a copy link; PDFs can only be opened in Drive
            var copy = /\/(document|presentation|spreadsheets)\/d\//.test(item.open);
            open.href = copy ? item.open.replace(/\/(view|edit)[^\/]*$/, "/copy") : item.open;
            open.textContent = copy ? "Make a Copy" : "Open in Drive";
        }
        viewer.zoom = 1;
        viewer.querySelector(".cur-panel").classList.toggle("is-game", !!item.game);
        viewer.game = item.game ? { w: item.w || 1450, h: item.h || 650 } : null;
        var gp = viewer.querySelector(".cur-panel");
        gp.style.setProperty("--game-width", item.maxWidth || "68rem");
        gp.style.setProperty("--game-r", viewer.game ? viewer.game.w / viewer.game.h : 2.23);
        viewer.hidden = false;
        viewer.fitGame();
        viewer.querySelector(".cur-frame").src = item.preview;
        viewer.hidden = false;
        document.documentElement.classList.add("cur-lock");
        viewer.querySelector(".cur-close").focus();
    }

    function closeViewer() {
        if (!viewer || viewer.hidden) return;
        viewer.hidden = true;
        viewer.querySelector(".cur-frame").src = "about:blank";
        document.documentElement.classList.remove("cur-lock");
        if (lastFocus) lastFocus.focus();
    }

    document.addEventListener("keydown", function (e) { if (e.key === "Escape") closeViewer(); });

    /* ---------- page ---------- */
    function render() {
        var r = route();
        root.textContent = "";

        var tabs = el("nav", "cur-tabs perk-grid");
        tabs.setAttribute("aria-label", "Resources subject");
        var TAB_INFO = {
            ela: ["Reading and Writing", '<path d="M12 6c-2-1.5-5-2-8-1.5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5v-13C17 4 14 4.5 12 6zM12 6v13"/>'],
            stem: ["Math and Science", '<path d="M9 3h6M10 3v6l-5 9a2 2 0 001.7 3h10.6A2 2 0 0019 18l-5-9V3M7.5 15h9"/>'],
            games: ["Play and Learn", '<rect x="3" y="7" width="18" height="11" rx="5"/><path d="M8 10v5M5.5 12.5h5M15.5 11h.01M18 13.5h.01"/>'],
            supplementary: ["External Websites", '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 01-2 2H6a2 2 0 01-2-2V8a2 2 0 012-2h4"/>']
        };
        data.sections.forEach(function (s) {
            var info = TAB_INFO[s.id] || ["", ""];
            var a = el("a", "perk-card cur-tab" + (s === r.section ? " is-active" : ""));
            a.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + info[1] + "</svg><small></small><span></span>";
            a.querySelector("small").textContent = info[0];
            a.querySelector("span").textContent = s.title;
            a.href = "/resources/" + s.id;
            if (s === r.section) a.setAttribute("aria-current", "page");
            tabs.appendChild(a);
        });
        root.appendChild(tabs);

        var crumbs = el("nav", "cur-crumbs");
        crumbs.setAttribute("aria-label", "Breadcrumb");
        var rootLink = el("a", "", r.section.games ? "Educational Games" : r.section.groups ? "Supplementary Resources" : r.section.title + " Curriculum");
        rootLink.href = "/resources/" + r.section.id;
        crumbs.appendChild(rootLink);
        r.trail.forEach(function (t, i) {
            crumbs.appendChild(el("span", "cur-sep", "›"));
            var name = splitTitle(t.title).name;
            if (i === r.trail.length - 1) {
                crumbs.appendChild(el("span", "cur-here", name));
            } else {
                var l = el("a", "", name);
                l.href = hashFor(r.section, r.trail.slice(0, i + 1));
                crumbs.appendChild(l);
            }
        });
        root.appendChild(crumbs);

        if (r.section.groups) {
            r.section.groups.forEach(function (grp) {
                root.appendChild(el("h3", "cur-label", grp.group));
                var lg = el("div", "cur-grid cur-links");
                grp.links.forEach(function (l) { lg.appendChild(linkCard(l)); });
                root.appendChild(lg);
                centerIcons(lg);
            });
            root.appendChild(el("p", "cur-stamp cur-note", "These are external websites that are not run by UpSTREAM. Please use caution and review each site before using it with students."));
            return;
        }

        if (r.section.games) {
            var gg = el("div", "cur-grid cur-games");
            r.section.games.forEach(function (g) { gg.appendChild(gameCard(g)); });
            root.appendChild(gg);
            addStamp();
            return;
        }

        var folders = r.items.filter(function (i) { return i.type === "folder"; });
        var files = r.items.filter(function (i) { return i.type !== "folder"; });
        var isTop = r.trail.length === 0;

        if (folders.length) {
            var g1 = el("div", "cur-grid");
            folders.forEach(function (f) {
                g1.appendChild(folderCard(f, hashFor(r.section, r.trail.concat([f])), isTop));
            });
            root.appendChild(g1);
        }
        if (files.length) {
            if (folders.length) root.appendChild(el("h3", "cur-label", "Lessons"));
            var g2 = el("div", "cur-grid");
            files.forEach(function (f) { g2.appendChild(fileCard(f)); });
            root.appendChild(g2);
        }
        if (!folders.length && !files.length) {
            root.appendChild(el("p", "cur-empty", "Nothing here yet."));
        }
        addStamp();
    }

    function fail() {
        root.textContent = "";
        var p = el("p", "cur-empty", "The resources could not be loaded. You can still browse them in Google Drive: ");
        [["ELA", root.dataset.ela], ["STEM", root.dataset.stem]].forEach(function (s, i) {
            if (!s[1]) return;
            var a = el("a", "", s[0] + " Curriculum");
            a.href = "https://drive.google.com/drive/folders/" + s[1];
            a.target = "_blank";
            a.rel = "noopener";
            if (i) p.appendChild(document.createTextNode(" · "));
            p.appendChild(a);
        });
        root.appendChild(p);
    }

    // the page's data arrives already decrypted when the page is password protected (see gate.js)
    function getJSON(name, optional) {
        var locked = window.__UNLOCKED && window.__UNLOCKED[name];
        if (locked) return Promise.resolve(locked);
        return fetch("/" + name, { cache: "no-cache" })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .catch(function (e) { if (optional) return []; throw e; });
    }

    getJSON("curriculum.json")
        .then(function (d) {
            return getJSON("games.json", true).then(function (games) {
                if (games.length) d.sections.push({ id: "games", title: "Games", games: games, items: [] });
                return getJSON("supplementary.json", true).then(function (groups) {
                    if (groups.length) d.sections.push({ id: "supplementary", title: "Supplementary", groups: groups, items: [] });
                    return d;
                });
            });
        })
        .then(function (d) {
            data = d;
            render();
            function show() { closeViewer(); render(); window.scrollTo({ top: root.getBoundingClientRect().top + window.scrollY - 110 }); }
            // moving between folders swaps the address without reloading the page
            root.addEventListener("click", function (e) {
                var a = e.target.closest && e.target.closest("a[href^='/resources']");
                if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
                e.preventDefault();
                history.pushState(null, "", a.getAttribute("href"));
                show();
            });
            window.addEventListener("popstate", show);
        })
        .catch(fail);
})();
