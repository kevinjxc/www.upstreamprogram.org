/* Password gate for the Resources and Attendance pages.
   The real page content is encrypted (AES-256-GCM, key from PBKDF2) by lock.js and sits in the
   page as scrambled text. Nothing readable is on the site until the right password is entered.
   The password itself is never stored in the site's files. */
(function () {
    var payloadEl = document.getElementById("locked-payload");
    var mount = document.getElementById("gate-mount");
    if (!payloadEl || !mount || !window.crypto || !crypto.subtle) {
        if (mount) mount.innerHTML = '<div class="container"><p class="cur-empty">This page needs a current browser to unlock.</p></div>';
        return;
    }
    var payload = JSON.parse(payloadEl.textContent);
    var STORE = "upstream-access";

    function b64(s) { var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }

    function decrypt(password) {
        var enc = new TextEncoder();
        return crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"])
            .then(function (base) {
                return crypto.subtle.deriveKey(
                    { name: "PBKDF2", salt: b64(payload.salt), iterations: payload.iter, hash: "SHA-256" },
                    base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
            })
            .then(function (key) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(payload.iv) }, key, b64(payload.ct)); })
            .then(function (buf) { return JSON.parse(new TextDecoder().decode(buf)); });
    }

    function loadScripts(list, done) {
        var i = 0;
        (function next() {
            if (i >= list.length) return done && done();
            var s = document.createElement("script");
            s.src = list[i++];
            s.onload = next;
            document.body.appendChild(s);
        })();
    }

    function open(content) {
        window.__UNLOCKED = content.data || {};
        mount.outerHTML = content.main;
        loadScripts(content.scripts || []);
    }

    var EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    var EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.7 10.7 0 0 1 12 5c6.4 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.7A17.7 17.7 0 0 0 2 12s3.6 7 10 7a10.6 10.6 0 0 0 4.4-.9M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';

    // "Back" returns to the page the visitor came from; with no earlier page on this site it goes home
    var PAGES = { "/": "Home", "/index": "Home", "/about": "About", "/stream": "STREAM", "/volunteer": "Volunteer",
                  "/contact": "Contact", "/apply": "Apply", "/feedback": "Feedback", "/attendance": "Attendance", "/resources": "Resources" };
    var back = (function () {
        var home = { href: "/", label: "Back to Home", prev: false };
        try {
            if (!document.referrer) return home;
            var r = new URL(document.referrer);
            if (r.origin !== location.origin) return home;
            var path = r.pathname.replace(/\.html$/, "").replace(/(.)\/$/, "$1");
            if (path === location.pathname.replace(/\.html$/, "").replace(/(.)\/$/, "$1")) return home;
            var name = path.indexOf("/resources") === 0 ? "Resources" : path.indexOf("/stream") === 0 ? "STREAM" : PAGES[path] || "Previous Page";
            return { href: r.pathname + r.search + r.hash, label: "Back to " + name, prev: true };
        } catch (err) { return home; }
    })();

    function show() {
        mount.innerHTML = "";
        var gate = document.createElement("div");
        gate.className = "gate";
        gate.innerHTML =
            '<form class="gate-box" id="gate-form" novalidate>' +
            '<h1 class="gate-title">Enter Password</h1>' +
            '<div class="gate-field" id="gate-field">' +
            '<input id="gate-pw" type="password" autocomplete="current-password" aria-label="Password" required>' +
            '<button class="gate-eye" id="gate-eye" type="button" aria-label="Show password" aria-pressed="false">' + EYE + '</button>' +
            '</div>' +
            '<label class="gate-check"><input type="checkbox" id="gate-remember"> Remember Password</label>' +
            '<button class="gate-go" type="submit" id="gate-go">Unlock <span aria-hidden="true">→</span></button>' +
            '<p class="gate-status" id="gate-status" role="status" aria-live="polite"></p>' +
            '<a class="gate-back" id="gate-back" href="' + back.href + '">← ' + back.label + '</a>' +
            '</form>';
        // the page's own toggle sits under this screen, so the screen carries its own copy
        var themeBtn = document.querySelector(".theme-toggle");
        if (themeBtn) {
            var copy = themeBtn.cloneNode(true);
            copy.addEventListener("click", function () {
                var root = document.documentElement;
                var dark = root.getAttribute("data-theme") !== "dark";
                if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
                try {
                    sessionStorage.setItem("theme", dark ? "dark" : "light");
                    sessionStorage.setItem("themeSys", window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
                } catch (err) {}
                [copy, themeBtn].forEach(function (b) {
                    b.setAttribute("aria-pressed", dark);
                    b.setAttribute("aria-label", dark ? "Switch to Light Mode" : "Switch to Dark Mode");
                });
            });
            gate.appendChild(copy);
        }
        document.body.appendChild(gate);
        document.documentElement.classList.add("gate-open");

        var form = document.getElementById("gate-form");
        var pw = document.getElementById("gate-pw");
        var eye = document.getElementById("gate-eye");
        var status = document.getElementById("gate-status");
        var field = document.getElementById("gate-field");
        var go = document.getElementById("gate-go");
        pw.focus({ preventScroll: true });

        eye.addEventListener("click", function () {
            var showing = pw.type === "text";
            pw.type = showing ? "password" : "text";
            eye.innerHTML = showing ? EYE : EYE_OFF;
            eye.setAttribute("aria-pressed", showing ? "false" : "true");
            eye.setAttribute("aria-label", showing ? "Show password" : "Hide password");
            pw.focus({ preventScroll: true });
        });

        document.getElementById("gate-back").addEventListener("click", function (e) {
            if (back.prev && history.length > 1) { e.preventDefault(); history.back(); }
        });

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            if (!pw.value) { field.classList.add("has-error"); return; }
            field.classList.remove("has-error");
            status.textContent = "Checking…";
            go.disabled = true;
            var typed = pw.value;
            decrypt(typed).then(function (content) {
                if (document.getElementById("gate-remember").checked) {
                    try { localStorage.setItem(STORE, typed); } catch (err) {}
                }
                gate.remove();
                document.documentElement.classList.remove("gate-open");
                open(content);
            }).catch(function () {
                status.textContent = "That password isn't right. Please try again.";
                field.classList.add("has-error");
                go.disabled = false;
                pw.select();
            });
        });
        pw.addEventListener("input", function () { field.classList.remove("has-error"); });
    }

    // adding ?lock to the address forgets the saved password and shows this screen again
    if (/[?&]lock(&|=|$)/.test(location.search)) {
        try { localStorage.removeItem(STORE); } catch (err) {}
    }

    var saved = null;
    try { saved = localStorage.getItem(STORE); } catch (err) {}
    if (saved) {
        decrypt(saved).then(open).catch(function () {
            try { localStorage.removeItem(STORE); } catch (err) {}   // the password changed
            show();
        });
    } else {
        show();
    }
})();
