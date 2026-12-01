// Local stand-in for the hosted /api routes: node desk/server.mjs (PORT, default 8787).
import http from "node:http";
import handler from "./lib/break-handler.mjs";

const port = Number(process.env.PORT ?? 8787);
http.createServer(async (req, res) => {
  let body = "";
  for await (const chunk of req) body += chunk;
  const r = { method: req.method, body: body ? JSON.parse(body) : {} };
  const out = { status(c) { res.statusCode = c; return out; }, json(o) { res.setHeader("content-type", "application/json"); res.end(JSON.stringify(o)); } };
  if (req.url?.startsWith("/api/break")) return handler(r, out);
  out.status(404).json({ error: "not found" });
}).listen(port, () => console.log(`desk on http://localhost:${port}`));
