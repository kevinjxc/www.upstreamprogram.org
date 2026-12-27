#!/usr/bin/env node
/* Builds the password-protected Resources and Attendance pages.

   The readable pages and data live in ./private (never committed, see .gitignore).
   This script encrypts them with a password and writes the public resources.html and
   attendance.html, which contain only scrambled text plus the unlock screen.

   Usage:   node tools/lock.js            (asks for the password; type it twice)
   Re-run it whenever you edit private/*.html or private/curriculum.json (for example after
   python3 tools/sync_curriculum.py), or whenever you want to change the password. */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const readline = require("readline");

const ROOT = path.join(__dirname, "..");
const PRIV = path.join(ROOT, "private");
const ITER = 600000;
const PAGES = {
    "resources.html": ["curriculum.json", "games.json", "supplementary.json"],
    "attendance.html": [],
};

function ask(question) {
    return new Promise((resolve) => {
        const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
        rl._writeToOutput = (s) => { if (s.includes(question)) rl.output.write(s); else rl.output.write(""); };
        rl.question(question, (a) => { rl.close(); process.stdout.write("\n"); resolve(a); });
    });
}

async function getPassword() {
    if (process.env.LOCK_PASSWORD) return process.env.LOCK_PASSWORD;
    const a = await ask("New password: ");
    if (a.length < 6) throw new Error("Please use at least 6 characters.");
    const b = await ask("Type it again: ");
    if (a !== b) throw new Error("Those didn't match. Nothing was changed.");
    return a;
}

function encrypt(plain, password) {
    const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const key = crypto.pbkdf2Sync(password, salt, ITER, 32, "sha256");
    const c = crypto.createCipheriv("aes-256-gcm", key, iv);
    const ct = Buffer.concat([c.update(plain, "utf8"), c.final(), c.getAuthTag()]); // WebCrypto expects the tag at the end
    return { salt: salt.toString("base64"), iv: iv.toString("base64"), iter: ITER, ct: ct.toString("base64") };
}

function build(page, dataFiles, password) {
    const src = fs.readFileSync(path.join(PRIV, page), "utf8");
    const m = src.match(/<main id="main">([\s\S]*)<\/main>/);
    if (!m) throw new Error(page + ": no <main id=\"main\"> found");
    const inner = m[1];
    const cut = inner.indexOf("</section>") + "</section>".length;      // the title block stays public
    const head = inner.slice(0, cut), secret = inner.slice(cut);

    // every script except script.js moves inside the encrypted part and loads after unlocking
    const scripts = [];
    let shell = src.replace(/<script src="([^"]+)"><\/script>\n?/g, (all, s) => {
        if (/(^|\/)script\.js/.test(s)) return all;
        scripts.push(s); return "";
    });
    const data = {};
    dataFiles.forEach((f) => { data[f] = JSON.parse(fs.readFileSync(path.join(PRIV, f), "utf8")); });

    const box = encrypt(JSON.stringify({ main: secret, scripts, data }), password);
    const prefix = (src.match(/<script src="((?:\/)?)js\/script\.js/) || [0, ""])[1];

    shell = shell.replace(m[0], '<main id="main">' + head + '\n        <section class="section" id="gate-mount" style="padding-top:1rem"><div class="container"><p class="cur-loading">Loading…</p></div></section>\n    </main>');
    shell = shell.replace("</head>", '    <meta name="robots" content="noindex">\n</head>');
    shell = shell.replace(/(<script src="[^"]*script\.js[^"]*"><\/script>)/,
        '$1\n    <script type="application/json" id="locked-payload">' + JSON.stringify(box) + "</script>\n    <script src=\"" + prefix + "js/gate.js?v=10\"></script>");
    fs.writeFileSync(path.join(ROOT, page), shell);
    console.log("locked " + page + " (" + Math.round(JSON.stringify(box).length / 1024) + " KB encrypted)");
}

(async () => {
    const password = await getPassword();
    for (const [page, files] of Object.entries(PAGES)) build(page, files, password);
    console.log("Done. Nothing is committed or pushed; review the site, then deploy when you're ready.");
})().catch((e) => { console.error(e.message); process.exit(1); });
