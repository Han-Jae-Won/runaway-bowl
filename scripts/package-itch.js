// Packages RUNAWAY BOWL into a clean static HTML5 ZIP ready for itch.io upload (AI Browser Game Jam 6)
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const rootDir = path.resolve(__dirname, "..");
const distDir = path.join(rootDir, "dist");
const outZip = path.join(distDir, "runaway-bowl-itch.zip");

fs.mkdirSync(distDir, { recursive: true });
if (fs.existsSync(outZip)) fs.unlinkSync(outZip);

const items = ["index.html", "style.css", "favicon.svg", "src", "assets"];
const missing = items.filter((item) => !fs.existsSync(path.join(rootDir, item)));
if (missing.length > 0) {
  console.error("Missing required files for itch.io package:", missing.join(", "));
  process.exit(1);
}

const res = spawnSync("zip", ["-r", "-q", outZip, ...items], { cwd: rootDir, encoding: "utf8" });
if (res.status !== 0) {
  console.error("zip failed:", res.stderr || res.stdout);
  process.exit(1);
}

const sizeKB = Math.round(fs.statSync(outZip).size / 1024);
console.log(`[OK] Created itch.io package: dist/runaway-bowl-itch.zip (${sizeKB} KB)`);
