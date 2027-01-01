import {validate, loadData} from "./validate.js";

import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";

// Keep the standalone version usable over file://, including fonts and data.
const bundle = async (entry) => {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    minify: true,
    write: false,
    format: "iife",
    target: "es2022",
    loader: { ".woff2": "dataurl" },
    charset: "utf8",
    legalComments: "inline",
  });
  return result.outputFiles[0].text;
};
validate(await loadData());
const [template, styles, script, notice] = await Promise.all([
  readFile("src/index.html", "utf8"),
  bundle("css/main.css"),
  bundle("src/app.js"),
  readFile("assets/NOTICE.txt", "utf8"),
]);
const output = template
  .replace(
    '<link rel="stylesheet" href="../css/main.css" />',
    () => "<style>\n/* " + notice + " */\n" + styles + "</style>",
  )
  .replace('<script type="module" src="./app.js"></script>', () => "<script>\n" + script + "</script>");
if (!output.includes("<style>") || !output.includes("<script>") || output.includes('type="module"'))
  throw Error("Missing build entry in the HTML template");
if (process.argv.includes("--check")) {
  if (output !== await readFile("index.html", "utf8")) throw Error("Demo is stale. Run npm run build.");
} else {
  await writeFile("index.html", output);
}
