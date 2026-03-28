import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function stripModules(src) {
  return (
    src
      .split("\n")
      .filter((line) => !/^\s*import\s/.test(line))
      .filter((line) => !/^\s*export\s+\{[^}]+\}\s+from\s+/.test(line))
      .join("\n")
      .replace(/^\s*export\s+function\s+/gm, "function ")
      .replace(/^\s*export\s+class\s+/gm, "class ")
      .replace(/^\s*export\s+const\s+/gm, "const ")
  );
}

let css = fs.readFileSync(path.join(root, "css", "style.css"), "utf8");
css = css.replace(
  /font-family:\s*"Nunito",\s*system-ui[^;]+;/,
  'font-family: system-ui, -apple-system, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;'
);

const bundleJs = [
  stripModules(fs.readFileSync(path.join(root, "js", "rng.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "solver.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "generator.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "handcrafted.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "game.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "sounds.js"), "utf8")),
  stripModules(fs.readFileSync(path.join(root, "js", "main.js"), "utf8")),
].join("\n\n");

let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
html = html.replace(/<link rel="preconnect"[^>]*>\s*/g, "");
html = html.replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>\s*/g, "");
html = html.replace(/<link rel="stylesheet" href="css\/style\.css"\s*\/>/, `<style>\n${css}\n</style>`);
html = html.replace(
  /<script type="module" src="js\/main\.js"><\/script>/,
  `<script>\n${bundleJs}\n</script>`
);

html = html.replace(
  /<title>[^<]*<\/title>/,
  "<title>小马牧场 · 一格一伴（单机版）</title>"
);

const out = path.join(root, "小马牧场-单机版.html");
fs.writeFileSync(out, html, "utf8");
console.log("Wrote", out, "(" + Math.round(Buffer.byteLength(html, "utf8") / 1024) + " KB)");
