"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { URL } = require("url");

const root = __dirname;
const port = Number(process.env.PORT || process.argv[2] || 5174);
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

const server = http.createServer(async (req, res) => {
  try {
    const requestUrl = new URL(req.url, `http://${req.headers.host || "localhost"}`);

    if (requestUrl.pathname === "/api/system") {
      sendJson(res, {
        ok: true,
        platform: process.platform,
        uptime: Math.round(process.uptime()),
        memory: process.memoryUsage(),
        time: new Date().toISOString()
      });
      return;
    }

    if (requestUrl.pathname === "/api/search") {
      const query = requestUrl.searchParams.get("q") || "";
      sendJson(res, { query, results: await searchWeb(query) });
      return;
    }

    if (requestUrl.pathname === "/api/chat" && req.method === "POST") {
      const body = await readJson(req);
      const reply = await getAssistantReply(body);
      sendJson(res, { reply });
      return;
    }

    if (requestUrl.pathname.startsWith("/api/")) {
      sendJson(res, { error: "Not found" }, 404);
      return;
    }

    await serveStatic(requestUrl.pathname, res);
  } catch (error) {
    sendJson(res, { error: error.message || "Server error" }, 500);
  }
});

server.listen(port, () => {
  console.log(`EVIE is running at http://localhost:${port}`);
});

async function serveStatic(pathname, res) {
  const cleanPath = decodeURIComponent(pathname.split("?")[0]);
  const requested = cleanPath === "/" ? "/index.html" : cleanPath;
  const filePath = path.normalize(path.join(root, requested));

  if (!filePath.toLowerCase().startsWith(root.toLowerCase())) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  try {
    const data = await fs.promises.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeTypes[ext] || "application/octet-stream",
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=3600"
    });
    res.end(data);
  } catch (error) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

async function getAssistantReply(body) {
  const messages = Array.isArray(body && body.messages) ? body.messages : [];
  const memories = Array.isArray(body && body.memories) ? body.memories : [];
  const latest = [...messages].reverse().find((message) => message.role === "user");
  const prompt = latest ? String(latest.content || "") : "";

  if (process.env.OPENAI_API_KEY || process.env.EVIE_AI_ENDPOINT) {
    try {
      return await getModelReply(messages, memories);
    } catch (error) {
      return localReply(prompt, memories, `Model link failed: ${error.message}`);
    }
  }

  return localReply(prompt, memories);
}

async function getModelReply(messages, memories) {
  const endpoint = process.env.EVIE_AI_ENDPOINT || "https://api.openai.com/v1/chat/completions";
  const model = process.env.EVIE_AI_MODEL || "gpt-5";
  const apiKey = process.env.OPENAI_API_KEY || process.env.EVIE_AI_KEY || "";
  const system = [
    "You are EVIE, a concise and capable AI assistant inside a personal web app.",
    "Be helpful, direct, and remember the user's saved memory context when relevant.",
    memories.length ? `Saved memories: ${memories.map((item) => item.text || item).join("; ")}` : ""
  ].filter(Boolean).join("\n");

  const payload = endpoint.includes("/responses")
    ? {
        model,
        input: [
          { role: "system", content: system },
          ...messages.map((message) => ({
            role: message.role === "evie" ? "assistant" : message.role,
            content: String(message.content || "")
          }))
        ]
      }
    : {
        model,
        messages: [
          { role: "system", content: system },
          ...messages.map((message) => ({
            role: message.role === "evie" ? "assistant" : message.role,
            content: String(message.content || "")
          }))
        ],
        temperature: 0.7
      };

  const response = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {})
    },
    body: JSON.stringify(payload)
  }, 30000);

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`${response.status} ${text.slice(0, 180)}`);
  }

  const data = await response.json();
  return data.output_text
    || (data.output && data.output[0] && data.output[0].content && data.output[0].content[0] && data.output[0].content[0].text)
    || (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content)
    || "Model response received.";
}

function localReply(prompt, memories, prefix) {
  const lower = prompt.toLowerCase();
  const memoryLine = memories.length
    ? ` I can see ${memories.length} saved ${memories.length === 1 ? "memory" : "memories"}.`
    : "";
  const lead = prefix ? `${prefix}\n\n` : "";

  if (!prompt) {
    return `${lead}EVIE local core is online.${memoryLine}`;
  }

  if (lower.includes("time") || lower.includes("date")) {
    return `${lead}Current server time is ${new Date().toLocaleString()}.${memoryLine}`;
  }

  if (lower.includes("memory") || lower.includes("remember")) {
    return `${lead}${memoryLine || "No saved memories are available yet."}`;
  }

  if (lower.includes("search")) {
    return `${lead}Use the Search console for live results. I can keep the conversation context here while search runs beside it.`;
  }

  return `${lead}I am running in local mode, so I can manage the app, memory, files, search, and voice. You said: "${prompt}"${memoryLine}`;
}

async function searchWeb(query) {
  if (!query.trim()) return [];

  const results = [];
  const duckUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_redirect=1&skip_disambig=1&no_html=1`;
  const duck = await fetchWithTimeout(duckUrl, {}, 12000).then((res) => res.json()).catch(() => null);

  if (duck) {
    if (duck.AbstractText && duck.AbstractURL) {
      results.push({
        title: duck.Heading || query,
        snippet: duck.AbstractText,
        url: duck.AbstractURL
      });
    }

    flattenDuckTopics(duck.RelatedTopics || []).forEach((item) => {
      if (item.Text && item.FirstURL) {
        results.push({
          title: item.Text.split(" - ")[0].slice(0, 90),
          snippet: item.Text,
          url: item.FirstURL
        });
      }
    });
  }

  if (results.length < 5) {
    const wikiUrl = `https://en.wikipedia.org/w/rest.php/v1/search/page?q=${encodeURIComponent(query)}&limit=5`;
    const wiki = await fetchWithTimeout(wikiUrl, {
      headers: { "User-Agent": "EVIE-local-assistant/1.0" }
    }, 12000).then((res) => res.json()).catch(() => null);

    if (wiki && Array.isArray(wiki.pages)) {
      wiki.pages.forEach((page) => {
        results.push({
          title: page.title,
          snippet: page.excerpt ? decodeEntities(stripHtml(page.excerpt)) : decodeEntities(page.description || ""),
          url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.key)}`
        });
      });
    }
  }

  return uniqueResults(results).slice(0, 8);
}

function flattenDuckTopics(topics) {
  return topics.flatMap((topic) => Array.isArray(topic.Topics) ? flattenDuckTopics(topic.Topics) : [topic]);
}

function uniqueResults(results) {
  const seen = new Set();
  return results.filter((result) => {
    if (!result.url || seen.has(result.url)) return false;
    seen.add(result.url);
    return true;
  });
}

function stripHtml(value) {
  return String(value).replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();
}

function decodeEntities(value) {
  return String(value)
    .replace(/&quot;/g, "\"")
    .replace(/&#039;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function readJson(req) {
  let body = "";
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1_000_000) throw new Error("Request body too large");
  }
  return body ? JSON.parse(body) : {};
}

function sendJson(res, payload, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store"
  });
  res.end(JSON.stringify(payload));
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}
