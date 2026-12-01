const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const target = path.resolve(process.argv[2] || "national-teams/index.html");
const html = fs.readFileSync(target, "utf8");
const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)]
  .filter((match) => !/\\bsrc\\s*=/i.test(match[1]) && match[2].trim())
  .map((match) => match[2]);
if (!scripts.length) throw new Error("No inline JavaScript found in " + target);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "slfa-inline-check-"));
try {
  scripts.forEach((source, index) => {
    const file = path.join(dir, "inline-" + index + ".js");
    fs.writeFileSync(file, source, "utf8");
    const check = spawnSync(process.execPath, ["--check", file], { encoding: "utf8" });
    if (check.status !== 0) {
      process.stderr.write("Inline script " + index + " failed syntax validation\\n");
      process.stderr.write(check.stderr || check.stdout || "");
      process.exitCode = 1;
    }
  });
  if (process.exitCode) process.exit(process.exitCode);
  process.stdout.write("Validated " + scripts.length + " inline JavaScript blocks in " + target + "\\n");
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}
