// Joins src/js/*.js (in filename order) into public/app.js and stamps the service worker with a build id.
// Usage: node build.js           build once
//        node build.js --watch   rebuild when a file in src/ changes
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const SRC = path.join(__dirname, "src"), PUB = path.join(__dirname, "public");

function build() {
  const files = fs.readdirSync(path.join(SRC, "js")).filter(f => f.endsWith(".js")).sort();
  const parts = files.map(f => "/* ==== " + f + " ==== */\n" + fs.readFileSync(path.join(SRC, "js", f), "utf8"));
  const app = "(function () {\n" + parts.join("\n") + "})();\n";
  fs.writeFileSync(path.join(PUB, "app.js"), app);
  const h = crypto.createHash("sha1");
  [app].concat(["index.html", "css/tokens.css", "css/base.css", "css/stage.css", "css/studio.css", "css/console.css", "css/learn.css", "css/look.css", "css/shell.css", "manifest.webmanifest", "rec-worklet.js", "tick-worker.js"]
    .map(f => fs.readFileSync(path.join(PUB, f), "utf8"))).forEach(x => h.update(x));
  const sw = fs.readFileSync(path.join(SRC, "sw.js"), "utf8").replace("__BUILD__", h.digest("hex").slice(0, 10));
  fs.writeFileSync(path.join(PUB, "sw.js"), sw);
  console.log("built app.js from " + files.length + " files (" + (app.length / 1024).toFixed(0) + " KB)");
}
build();
if (process.argv.includes("--watch")) {
  let t;
  fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => { try { build(); } catch (e) { console.error(e.message); } }, 100); });
  fs.watch(path.join(PUB, "css"), () => { clearTimeout(t); t = setTimeout(build, 100); });
  console.log("watching src/ ...");
}
