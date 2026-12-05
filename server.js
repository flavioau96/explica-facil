// Explica Fácil — explains hard documents in plain language using the Grok API.
// Zero dependencies: needs only Node.js 18+.
import http from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Minimal .env loader (so no dotenv dependency is needed)
const envPath = path.join(__dirname, ".env");
if (existsSync(envPath)) {
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const PORT = Number(process.env.PORT) || 3000;
const XAI_API_KEY = process.env.XAI_API_KEY;
const GROK_MODEL = process.env.GROK_MODEL || "grok-4";
const XAI_BASE_URL = process.env.XAI_BASE_URL || "https://api.x.ai/v1";
const MAX_BODY = 8 * 1024 * 1024; // 8 MB (images are sent as base64)

const LANGUAGES = {
  pt: "Brazilian Portuguese",
  en: "English",
  es: "Spanish",
};

function systemPrompt(lang) {
  const language = LANGUAGES[lang] || LANGUAGES.pt;
  return `You help ordinary people understand difficult documents: contracts, bills, letters from government agencies, medical leaflets, court notices, bank statements.
Always answer in ${language}, using very simple words, as if talking to someone with little formal education. Never be condescending.
Structure the answer in Markdown with exactly these sections (translate the headings to ${language}):
## In short
(2-3 sentences: what this document is and why the person received it)
## Important values and dates
(bullet list of amounts, deadlines and dates. Write "none found" if there are none)
## What you need to do
(numbered, concrete steps. Say clearly if no action is needed)
## Watch out
(risks, penalties, fine print, or signs of a scam. Write "nothing special" if none)
Rules: do not invent information that is not in the document. If something is unclear or the image is unreadable, say so. You are not a lawyer or doctor: for serious legal or medical matters, recommend free help (e.g. Defensoria Pública, SUS, Procon in Brazil).`;
}

function extractText(data) {
  if (typeof data.output_text === "string" && data.output_text) return data.output_text;
  const parts = [];
  for (const item of data.output || []) {
    for (const c of item.content || []) {
      if (typeof c.text === "string") parts.push(c.text);
    }
  }
  if (parts.length) return parts.join("\n");
  // Fallback for the Chat Completions shape
  return data.choices?.[0]?.message?.content || "";
}

async function explain({ text, image, lang }) {
  const content = [];
  if (text) content.push({ type: "input_text", text: `Explain this document:\n\n${text}` });
  if (image) {
    if (!text) content.push({ type: "input_text", text: "Explain the document in this image." });
    content.push({ type: "input_image", image_url: image });
  }

  const res = await fetch(`${XAI_BASE_URL}/responses`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${XAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: GROK_MODEL,
      input: [
        { role: "system", content: systemPrompt(lang) },
        { role: "user", content },
      ],
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data.error?.message || data.error || `HTTP ${res.status}`;
    throw new Error(`Grok API error: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`);
  }
  return extractText(data);
}

// Simple in-memory rate limit per IP, so a public demo can't drain your API credits.
const RATE_LIMIT = Number(process.env.RATE_LIMIT_PER_HOUR) || 20;
const hits = new Map();
function rateLimited(req) {
  const ip = (req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress;
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= RATE_LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 10000) hits.clear();
  return false;
}

function sendJson(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(obj));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error("Request too large (max 8 MB)."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const STATIC = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/app.js": ["app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
};

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === "GET" && STATIC[req.url]) {
      const [file, type] = STATIC[req.url];
      const body = await readFile(path.join(__dirname, "public", file));
      res.writeHead(200, { "Content-Type": type });
      return res.end(body);
    }

    if (req.method === "GET" && req.url === "/api/health") {
      return sendJson(res, 200, { ok: true, model: GROK_MODEL, configured: Boolean(XAI_API_KEY) });
    }

    if (req.method === "POST" && req.url === "/api/explain") {
      if (!XAI_API_KEY) {
        return sendJson(res, 500, { error: "XAI_API_KEY is not set. Copy .env.example to .env and add your key." });
      }
      if (rateLimited(req)) {
        return sendJson(res, 429, { error: "Muitos pedidos. Tente de novo mais tarde. / Too many requests, try again later." });
      }
      let payload;
      try {
        payload = JSON.parse(await readBody(req));
      } catch (e) {
        return sendJson(res, 400, { error: e.message.includes("large") ? e.message : "Invalid JSON." });
      }
      const text = String(payload.text || "").trim().slice(0, 20000);
      const image = typeof payload.image === "string" && payload.image.startsWith("data:image/") ? payload.image : null;
      if (!text && !image) return sendJson(res, 400, { error: "Send some text or an image." });

      const answer = await explain({ text, image, lang: payload.lang });
      return sendJson(res, 200, { answer });
    }

    sendJson(res, 404, { error: "Not found" });
  } catch (err) {
    console.error(err);
    sendJson(res, 502, { error: err.message });
  }
});

server.listen(PORT, () => {
  console.log(`Explica Fácil running at http://localhost:${PORT} (model: ${GROK_MODEL})`);
  if (!XAI_API_KEY) console.warn("Warning: XAI_API_KEY is not set — see .env.example");
});
