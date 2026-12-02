
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

// ===============================
// NOVA SERVER CONFIG
// ===============================

const PORT = Number(process.env.PORT) || 10000;
const HOST = "0.0.0.0";

const API_KEY = process.env.OPENAI_API_KEY || "";
const MODEL = process.env.OPENAI_MODEL || "gpt-5.6-luna";

const ROOT = path.resolve(__dirname);

// ===============================
// MIME TYPES
// ===============================

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".webp": "image/webp",
  ".txt": "text/plain; charset=utf-8"
};

// ===============================
// RESPONSE HELPER
// ===============================

function send(res, status, data, contentType) {
  res.writeHead(status, {
    "Content-Type":
      contentType || "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });

  if (Buffer.isBuffer(data)) {
    return res.end(data);
  }

  if (typeof data === "string") {
    return res.end(data);
  }

  return res.end(JSON.stringify(data));
}

// ===============================
// READ JSON REQUEST
// ===============================

async function readJSON(req) {
  let body = "";

  for await (const chunk of req) {
    body += chunk;

    if (body.length > 100000) {
      throw new Error("Request body too large");
    }
  }

  if (!body) return {};

  return JSON.parse(body);
}

// ===============================
// OPENAI AI CHAT
// ===============================

async function askNOVA(message) {
  if (!API_KEY) {
    throw new Error(
      "OPENAI_API_KEY configured nahi hai. " +
      "Render Environment mein API key set karo."
    );
  }

  const response = await fetch(
    "https://api.openai.com/v1/responses",
    {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + API_KEY
      },

      body: JSON.stringify({
        model: MODEL,

        instructions:
          "You are NOVA, a personal AI assistant. " +
          "Reply naturally in Hindi or Hinglish when appropriate. " +
          "Be helpful, clear and honest. " +
          "Never claim that an action or live-data check " +
          "was completed unless it actually happened.",

        input: message
      })
    }
  );

  const data = await response.json();

  if (!response.ok) {
    const errorMessage =
      data?.error?.message || "OpenAI API request failed";

    throw new Error(errorMessage);
  }

  return data.output_text ||
    "NOVA ko abhi response nahi mila.";
}

// ===============================
// HEALTH CHECK
// ===============================

function healthCheck(res) {
  return send(res, 200, {
    ok: true,
    service: "NOVA",
    version: "V12",
    aiConfigured: Boolean(API_KEY),
    model: MODEL,
    timestamp: new Date().toISOString()
  });
}

// ===============================
// CHAT API
// ===============================

async function chatAPI(req, res) {
  let body;

  try {
    body = await readJSON(req);
  } catch {
    return send(res, 400, {
      ok: false,
      error: "Invalid JSON request"
    });
  }

  const message = String(body.message || "").trim();

  if (!message) {
    return send(res, 400, {
      ok: false,
      error: "Message required"
    });
  }

  try {
    const reply = await askNOVA(message);

    return send(res, 200, {
      ok: true,
      reply: reply
    });

  } catch (error) {
    console.error("NOVA AI error:", error.message);

    return send(res, 502, {
      ok: false,
      error: error.message
    });
  }
}

// ===============================
// FRONTEND FILE SERVER
// ===============================

function serveFile(req, res, pathname) {
  let decodedPath;

  try {
    decodedPath = decodeURIComponent(pathname);
  } catch {
    return send(res, 400, {
      error: "Invalid URL path"
    });
  }

  if (decodedPath === "/") {
    decodedPath = "/index.html";
  }

  const filePath = path.resolve(
    ROOT,
    "." + decodedPath
  );

  // Prevent access outside project folder
  const relativePath = path.relative(ROOT, filePath);

  if (
    relativePath.startsWith("..") ||
    path.isAbsolute(relativePath)
  ) {
    return send(res, 403, {
      error: "Forbidden"
    });
  }

  if (!fs.existsSync(filePath)) {
    return send(res, 404, {
      error: "File not found"
    });
  }

  if (!fs.statSync(filePath).isFile()) {
    return send(res, 404, {
      error: "Not a file"
    });
  }

  const extension = path.extname(filePath).toLowerCase();

  const contentType =
    MIME_TYPES[extension] ||
    "application/octet-stream";

  return send(
    res,
    200,
    fs.readFileSync(filePath),
    contentType
  );
}

// ===============================
// MAIN SERVER
// ===============================

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(
      req.url,
      "http://localhost"
    );

    // Health endpoint
    if (
      req.method === "GET" &&
      url.pathname === "/api/health"
    ) {
      return healthCheck(res);
    }

    // AI chat endpoint
    if (
      req.method === "POST" &&
      url.pathname === "/api/chat"
    ) {
      return await chatAPI(req, res);
    }

    // Frontend
    if (req.method === "GET") {
      return serveFile(req, res, url.pathname);
    }

    return send(res, 405, {
      error: "Method not allowed"
    });

  } catch (error) {
    console.error("NOVA server error:", error.message);

    return send(res, 500, {
      ok: false,
      error: "Internal server error"
    });
  }
});

// ===============================
// START SERVER
// ===============================

server.listen(PORT, HOST, () => {
  console.log("================================");
  console.log("NOVA V12 Backend Started");
  console.log("Port:", PORT);
  console.log("Host:", HOST);
  console.log("AI Configured:", Boolean(API_KEY));
  console.log("Model:", MODEL);
  console.log("================================");
});

