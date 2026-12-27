/* On-site forms. Each <form data-google-form="…"> posts its named fields to that address:
   either a Google Form's /formResponse (field names are entry ids, name="entry.123") or a
   Google Apps Script web app that emails the answers (the contact form). The browser can't read Google's
   reply, so the thank-you shows once the request has been sent. */
(function () {
    document.querySelectorAll("form[data-google-form]").forEach(function (form) {
        var status = form.querySelector(".form-status");
        var sending = false;

        // "Remember My Name": keeps the name boxes filled in on this device (localStorage only)
        var remember = form.querySelector("[data-remember]");
        var rememberKey = remember && remember.dataset.remember;
        var nameBoxes = form.querySelectorAll("[data-remember-field]");
        function rememberSave() {
            try {
                var v = {};
                nameBoxes.forEach(function (b) { v[b.dataset.rememberField] = b.value.trim(); });
                localStorage.setItem(rememberKey, JSON.stringify(v));
            } catch (e) {}
        }
        function rememberRestore() {
            if (!remember) return;
            try {
                var v = JSON.parse(localStorage.getItem(rememberKey) || "null");
                if (!v) return;
                nameBoxes.forEach(function (b) { b.value = v[b.dataset.rememberField] || ""; });
                remember.checked = true;
            } catch (e) {}
        }
        if (remember) {
            rememberRestore();
            remember.addEventListener("change", function () {
                try { if (remember.checked) rememberSave(); else localStorage.removeItem(rememberKey); } catch (e) {}
            });
            nameBoxes.forEach(function (b) { b.addEventListener("input", function () { if (remember.checked) rememberSave(); }); });
        }

        // year dropdowns: data-years="4,16" lists the years for ages 4 to 16 (always up to date)
        form.querySelectorAll("select[data-years]").forEach(function (sel) {
            var r = sel.dataset.years.split(","), now = new Date().getFullYear();
            for (var y = now - +r[0]; y >= now - +r[1]; y--) sel.add(new Option(y, y));
        });

        // a select marked data-switch shows only the matching <fieldset data-when="…">
        // and tells Google which page of its form that choice belongs to
        var switcher = form.querySelector("select[data-switch]");
        if (switcher) {
            var applySwitch = function () {
                var opt = switcher.options[switcher.selectedIndex];
                var history = form.querySelector("[name=pageHistory]");
                if (history && opt) history.value = opt.dataset.page || "0";
                // the submit button stays hidden until a choice has been made
                form.querySelectorAll("[data-after-switch]").forEach(function (el) { el.hidden = !switcher.value; });
                form.querySelectorAll("fieldset[data-when]").forEach(function (fs) {
                    var on = fs.dataset.when === switcher.value;
                    fs.hidden = !on;
                    fs.disabled = !on;
                });
            };
            switcher.addEventListener("change", applySwitch);
            form.addEventListener("reset", function () { setTimeout(applySwitch, 0); });
            applySwitch();
        }

        // red asterisk after the label of every required field
        form.querySelectorAll("[required]").forEach(function (f) {
            var label = f.closest(".field") && f.closest(".field").querySelector(":scope > label");
            if (!label || label.querySelector(".req")) return;
            var star = document.createElement("span");
            star.className = "req";
            star.setAttribute("aria-hidden", "true");
            star.textContent = " *";
            label.appendChild(star);
        });

        // an invalid field just gets a red box (no message text)
        function fieldError(field, msg) {
            var wrap = field.closest(".field");
            // a field made of several controls (like Date of Birth) marks each control itself
            if (wrap && wrap.querySelectorAll("input, select, textarea").length === 1) wrap.classList.toggle("has-error", !!msg);
            field.setAttribute("aria-invalid", msg ? "true" : "false");
        }

        function check(field) {
            if (field.matches(":disabled") || field.type === "hidden") return true;
            if (field.type === "radio") {
                // a radio group is answered when any one of its buttons is chosen
                var chosen = form.querySelector('input[type=radio][name="' + field.name + '"]:checked');
                var wrap = field.closest(".field");
                if (wrap) wrap.classList.toggle("has-error", field.required && !chosen);
                return !(field.required && !chosen);
            }
            var v = field.value.trim();
            if (field.required && !v) { fieldError(field, "Required"); return false; }
            if (v && field.type === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { fieldError(field, "Enter a valid email address"); return false; }
            fieldError(field, "");
            return true;
        }

        form.addEventListener("input", function (e) { if (e.target.closest(".has-error")) check(e.target); });
        form.addEventListener("focusout", function (e) { if (e.target.matches("input, textarea, select")) check(e.target); });

        form.addEventListener("submit", function (e) {
            e.preventDefault();
            var ok = true, first = null;
            form.querySelectorAll("input, textarea, select").forEach(function (f) {
                if (!check(f)) { ok = false; if (!first) first = f; }
            });
            if (!ok) { if (first) first.focus(); return; }
            // honeypot: real visitors never see or fill this
            if (form.querySelector("[name=website]").value) { clearForm(); show(form.dataset.success || "Thanks for reaching out. We'll get back to you soon.", false); return; }

            var body = new URLSearchParams();
            form.querySelectorAll("input[name], textarea[name], select[name]").forEach(function (f) {
                if (f.type === "hidden") return;
                if (f.matches(":disabled")) return;
                if ((f.type === "checkbox" || f.type === "radio") && !f.checked) return;
                if (f.type === "date") {
                    // Google Forms takes dates as three separate values
                    var d = f.value.split("-");
                    if (d.length === 3) { body.append(f.name + "_year", d[0]); body.append(f.name + "_month", String(+d[1])); body.append(f.name + "_day", String(+d[2])); }
                    return;
                }
                body.append(f.name, f.value.trim());
            });
            // names typed as First + Last go to Google as one answer ("First Last")
            var joined = {}, order = [];
            form.querySelectorAll("[data-join]").forEach(function (f) {
                if (f.matches(":disabled")) return;
                var k = f.dataset.join;
                if (!(k in joined)) { joined[k] = []; order.push(k); }
                joined[k].push(f.value.trim());
            });
            order.forEach(function (k) { body.append(k, joined[k].filter(Boolean).join(" ")); });
            form.querySelectorAll("input[type=hidden][name]").forEach(function (f) { body.append(f.name, f.value); });

            if (sending) return;
            sending = true;
            status.hidden = false;
            status.className = "form-status is-sending";
            status.innerHTML = '<span class="spinner" aria-hidden="true"></span>Sending…';

            // Google's reply can't be read by the browser, so the page always shows "Sending…"
            // for 1.25 seconds, which gives visitors a clear sign that something happened.
            var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
            var request = fetch(form.dataset.googleForm, { method: "POST", mode: "no-cors", body: body, keepalive: true })
                .then(function () { return true; }, function () { return false; });
            Promise.all([wait(1250), Promise.race([request, wait(1250).then(function () { return true; })])]).then(function (res) {
                sending = false;
                if (res[1]) {
                    clearForm();
                    showAgain(true);
                    show(form.dataset.success || "Thanks for reaching out. We'll get back to you soon.", false);
                } else {
                    show("Something went wrong. Please try again, or email us directly.", true);
                }
            });
        });

        // empty the fields after sending, but stay on the chosen program so the thank-you stays visible
        function clearForm() {
            var keep = switcher ? switcher.value : null;
            form.reset();
            if (switcher) switcher.value = keep;
            rememberRestore();
        }

        // "Start Again": a tiny restart button that appears after a successful send
        var again = form.querySelector(".form-again");
        function showAgain(on) {
            if (!again) return;
            again.hidden = !on;
        }
        if (again) again.addEventListener("click", function () {
            form.reset();
            rememberRestore();
            showAgain(false);
            status.hidden = true;
            status.textContent = "";
            if (switcher) { switcher.dispatchEvent(new Event("change")); switcher.focus(); switcher.scrollIntoView({ block: "center", behavior: "smooth" }); }
        });

        function show(msg, isError) {
            status.hidden = false;
            status.className = "form-status" + (isError ? " is-error" : " is-ok");
            status.textContent = msg;
            if (again && !again.hidden) {
                // the tiny restart button sits right after the text; it shares a no-wrap span with
                // the last word, so it can never end up alone on its own line
                var cut = msg.lastIndexOf(" ") + 1;
                var tail = document.createElement("span");
                tail.className = "nowrap";
                tail.textContent = msg.slice(cut);
                tail.appendChild(again);
                status.textContent = msg.slice(0, cut);
                status.appendChild(tail);
            }
        }
    });
})();

// cards that pre-select a choice in a form, then jump to that form
document.querySelectorAll("[data-pick]").forEach(function (card) {
    card.addEventListener("click", function () {
        var sel = document.querySelector(card.dataset.target);
        if (!sel) return;
        sel.value = card.dataset.pick;
        sel.dispatchEvent(new Event("change"));
        var box = sel.closest(".form-card");
        if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
        var first = box && box.querySelector("input:not(.hp)");
        if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 400);
    });
});

// the card for the chosen option stays filled in, and follows the select if it changes or resets
(function () {
    var done = [];
    document.querySelectorAll("[data-pick]").forEach(function (card) {
        var sel = document.querySelector(card.dataset.target);
        if (!sel || done.indexOf(sel) > -1) return;
        done.push(sel);
        var sync = function () {
            document.querySelectorAll('[data-pick][data-target="' + card.dataset.target + '"]').forEach(function (c) {
                var on = !!sel.value && c.dataset.pick === sel.value;
                c.classList.toggle("is-active", on);
                c.setAttribute("aria-pressed", on ? "true" : "false");
            });
        };
        sel.addEventListener("change", sync);
        if (sel.form) sel.form.addEventListener("reset", function () { setTimeout(sync, 0); });
        sync();
    });
})();
