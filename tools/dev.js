import { lookup } from "./lookup.js";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".json": "application/json",
  ".woff2": "font/woff2",
};
export function serve(port = 0) {
  const server = createServer(async (req, res) => {
    const file = req.url.split("?")[0];
    if (/^\/api\/(places|road)\?/.test(req.url)) return lookup(req, res);
    if (file === "/") {
      res.writeHead(302, { Location: "/src/index.html" });
      res.end();
      return;
    }
    const type = types[extname(file)];
    if (type && /^\/(src|data|css|assets)\/(?:[\w-]+\/)*[\w-]+\.\w+$/.test(file)) {
      try {
        const content = await readFile("." + file);
        res.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" });
        res.end(content);
        return;
      } catch {}
    }
    res.writeHead(404);
    res.end();
  });
  return new Promise((resolve, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", () => resolve(server)),
  );
}
