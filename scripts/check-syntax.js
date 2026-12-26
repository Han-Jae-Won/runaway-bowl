// Cross-platform JavaScript syntax verifier (runs `node --check` on every src/ and tests/ file)
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const rootDir = path.resolve(__dirname, "..");
const targetDirs = ["src", "tests", "scripts"];
const files = [];

for (const dir of targetDirs) {
  const fullDir = path.join(rootDir, dir);
  if (!fs.existsSync(fullDir)) continue;
  for (const entry of fs.readdirSync(fullDir)) {
    if (entry.endsWith(".js")) {
      files.push(path.join(fullDir, entry));
    }
  }
}

let failed = false;
for (const file of files) {
  const res = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
  if (res.status !== 0) {
    failed = true;
    console.error(`[SYNTAX ERROR] ${path.relative(rootDir, file)}\n${res.stderr}`);
  } else {
    console.log(`[OK] ${path.relative(rootDir, file)}`);
  }
}

if (failed) {
  process.exit(1);
}
console.log(`Checked ${files.length} JavaScript files with zero syntax errors.`);
