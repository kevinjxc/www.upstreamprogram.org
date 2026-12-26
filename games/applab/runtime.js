/* A small stand-in for the Code.org App Lab runtime, so the UpSTREAM games that were
   built there can run from this site's own files.

   A game folder holds an index.html and a game.json:
     html    the screens and controls exactly as designed in App Lab
     source  the game's JavaScript, unchanged
     tables  the data tables the game reads with getColumn()

   Only the App Lab functions the games actually use are implemented. */
(function () {
    "use strict";

    var BLANK = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

    function start(jsonUrl, app) {
        fetch(jsonUrl, { cache: "no-cache" })
            .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
            .then(function (game) { run(game, app); })
            .catch(function (e) {
                app.textContent = "This game could not be loaded.";
                console.error(e);
            });
    }

    function run(game, app) {
        app.innerHTML = game.html;
        var viz = app.querySelector("#designModeViz");
        if (viz) viz.style.display = "block";

        var loops = {};     // timedLoop handles, keyed by interval
        var sounds = {};    // playing sounds, keyed by url
        var pending = [];   // sounds the browser blocked until the first click

        function $(id) { return app.querySelector("#" + CSS.escape(id)); }

        function asset(name) {
            if (!name) return BLANK;
            if (/^(https?:|data:|\/)/.test(name)) return name;
            return "assets/" + name;
        }

        /* ---------- elements ---------- */
        var PX = { width: "width", height: "height", x: "left", y: "top", "font-size": "fontSize", "border-width": "borderWidth", "border-radius": "borderRadius" };

        function setProperty(id, prop, value) {
            var el = $(id);
            if (!el) return;
            if (value === undefined || value === null) value = "";   // never print "undefined" on screen
            var tag = el.tagName;
            if (prop === "text") {
                // like App Lab, labels and text areas turn line breaks in the text into <br>
                // App Lab keeps leading and doubled spaces by turning each pair into space + non-breaking space
                if (tag === "INPUT" || tag === "TEXTAREA") el.value = value;
                else el.innerText = String(value).replace(/ {2}/g, " \u00a0");
            } else if (prop === "image") {
                el.src = asset(value);
            } else if (prop === "text-color") {
                el.style.color = value;
            } else if (prop === "background-color") {
                el.style.backgroundColor = value;
            } else if (prop === "border-color") {
                el.style.borderColor = value;
            } else if (PX[prop]) {
                el.style[PX[prop]] = typeof value === "number" ? value + "px" : value;
            } else if (prop === "hidden") {
                el.style.display = value ? "none" : "";
            } else if (prop === "placeholder") {
                el.setAttribute("placeholder", value);
            } else if (prop === "value") {
                el.value = value;
            } else {
                el.setAttribute(prop, value);
            }
        }

        function setText(id, text) { setProperty(id, "text", text); }

        function getText(id) {
            var el = $(id);
            if (!el) return "";
            return el.tagName === "INPUT" || el.tagName === "TEXTAREA" ? el.value : el.innerText;
        }

        function setStyle(id, css) {
            var el = $(id);
            if (el) el.style.cssText += ";" + css;
        }

        function showElement(id) {
            var el = $(id);
            if (!el) return;
            el.classList.remove("design-mode-hidden");
            if (el.style.display === "none") el.style.display = "";
        }

        function hideElement(id) {
            var el = $(id);
            if (el) el.style.display = "none";
        }

        function setScreen(id) {
            var target = $(id);
            if (!target) return;
            Array.prototype.forEach.call(app.querySelectorAll(".screen"), function (s) { s.style.display = "none"; });
            target.style.display = "block";
        }

        function onEvent(id, type, fn) {
            var el = $(id);
            if (!el) return;
            el.addEventListener(type, function (e) {
                try {
                    fn({ type: type, targetId: id, key: e.key, button: e.button });
                } catch (err) { console.error(err); }
            });
        }

        /* ---------- timing, random, lists, data ---------- */
        function timedLoop(ms, fn) {
            clearInterval(loops[ms]);
            loops[ms] = setInterval(function () {
                try { fn(); } catch (err) { console.error(err); }
            }, ms);
        }

        function stopTimedLoop(ms) {
            if (ms === undefined) {
                Object.keys(loops).forEach(function (k) { clearInterval(loops[k]); });
                loops = {};
            } else {
                clearInterval(loops[ms]);
                delete loops[ms];
            }
        }

        function randomNumber(min, max) {
            return Math.floor(Math.random() * (max - min + 1)) + min;
        }

        function getColumn(table, column) {
            var t = game.tables && game.tables[table];
            return t && t[column] ? t[column].slice() : [];
        }

        function appendItem(list, item) { list.push(item); }
        function insertItem(list, index, item) { list.splice(index, 0, item); }
        function removeItem(list, index) { list.splice(index, 1); }

        /* ---------- sound and speech ---------- */
        function soundUrl(url) {
            return String(url).replace(/^sound:\/\//, "../applab/sounds/");
        }

        function tryPlay(audio) {
            var p = audio.play();
            if (p && p.catch) p.catch(function () { pending.push(audio); });
        }

        function playSound(url, loop) {
            var audio = new Audio(soundUrl(url));
            audio.loop = !!loop;
            if (loop) sounds[url] = audio;
            tryPlay(audio);
        }

        function stopSound(url) {
            Object.keys(sounds).forEach(function (k) {
                if (url === undefined || k === url) { sounds[k].pause(); delete sounds[k]; }
            });
            if (url === undefined) pending = [];
        }

        // browsers block sound until the first click; start anything that was waiting
        document.addEventListener("pointerdown", function () {
            var wait = pending;
            pending = [];
            wait.forEach(tryPlay);
        });

        function playSpeech(text, gender, language) {
            if (!window.speechSynthesis) return;
            var u = new SpeechSynthesisUtterance(String(text));
            u.lang = /spanish/i.test(language) ? "es-ES" : "en-US";
            var voices = speechSynthesis.getVoices().filter(function (v) { return v.lang.indexOf(u.lang.slice(0, 2)) === 0; });
            var female = /female|samantha|victoria|karen|zira|susan|google us/i;
            var pick = voices.filter(function (v) { return (gender === "female") === female.test(v.name); })[0] || voices[0];
            if (pick) u.voice = pick;
            speechSynthesis.cancel();
            speechSynthesis.speak(u);
        }

        /* ---------- run the game's own code ---------- */
        var api = {
            setProperty: setProperty, setText: setText, getText: getText, setStyle: setStyle,
            showElement: showElement, hideElement: hideElement, setScreen: setScreen,
            onEvent: onEvent, timedLoop: timedLoop, stopTimedLoop: stopTimedLoop,
            randomNumber: randomNumber, getColumn: getColumn,
            appendItem: appendItem, insertItem: insertItem, removeItem: removeItem,
            playSound: playSound, stopSound: stopSound, playSpeech: playSpeech
        };
        var names = Object.keys(api);
        var values = names.map(function (n) { return api[n]; });
        try {
            new Function(names.join(","), game.source).apply(null, values);
        } catch (err) {
            console.error(err);
            app.textContent = "This game hit an error and could not start.";
        }
    }

    window.AppLab = { start: start };
})();
