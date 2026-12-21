import http from "node:http";
import https from "node:https";
import { SocksProxyAgent } from "socks-proxy-agent";

const port = Number(process.env.PORT || 8080);
const token = process.env.TOR_GATEWAY_TOKEN;
const agent = new SocksProxyAgent("socks5h://127.0.0.1:9050");
const allowedHosts = new Set(["api.tavily.com", "generativelanguage.googleapis.com"]);

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

async function verifyTorCircuit() {
  return new Promise((resolve, reject) => {
    const request = https.get("https://check.torproject.org/api/ip", { agent, timeout: 15000 }, response => {
      const chunks = [];
      response.on("data", chunk => chunks.push(chunk));
      response.on("end", () => {
        try {
          const result = JSON.parse(Buffer.concat(chunks).toString("utf8"));
          if (response.statusCode === 200 && result.IsTor === true) resolve(true);
          else reject(new Error("Tor exit verification returned a non-Tor connection"));
        } catch (error) {
          reject(error);
        }
      });
    });
    request.on("timeout", () => request.destroy(new Error("Tor circuit verification timed out")));
    request.on("error", reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === "GET" && req.url === "/health") {
    try {
      await verifyTorCircuit();
      return send(res, 200, { ok: true, tor: "verified" });
    } catch {
      return send(res, 503, { ok: false, tor: "not-verified" });
    }
  }
  if (req.method !== "POST" || req.url !== "/relay") {
    return send(res, 404, { error: "not_found" });
  }
  if (!token || req.headers.authorization !== `Bearer ${token}`) {
    return send(res, 401, { error: "unauthorized" });
  }

  let raw = "";
  for await (const chunk of req) {
    raw += chunk.toString("utf8");
    if (raw.length > 3_000_000) return send(res, 413, { error: "payload_too_large" });
  }

  try {
    const input = JSON.parse(raw);
    const target = new URL(input.url);
    if (target.protocol !== "https:" || !allowedHosts.has(target.hostname) || (target.port && target.port !== "443")) {
      return send(res, 403, { error: "destination_not_allowed" });
    }
    if (!["GET", "POST"].includes(input.method)) {
      return send(res, 405, { error: "method_not_allowed" });
    }

    const safeHeaders = {};
    for (const key of ["content-type", "authorization", "x-goog-api-key"]) {
      if (typeof input.headers?.[key] === "string") safeHeaders[key] = input.headers[key];
    }
    const body = input.body == null ? undefined : Buffer.from(input.body, "base64");

    const upstream = await new Promise((resolve, reject) => {
      const request = https.request(target, {
        method: input.method,
        headers: safeHeaders,
        agent,
        timeout: 90000
      }, response => {
        const chunks = [];
        response.on("data", chunk => chunks.push(chunk));
        response.on("end", () => resolve({
          status: response.statusCode || 502,
          headers: {
            "content-type": response.headers["content-type"] || "application/octet-stream"
          },
          body: Buffer.concat(chunks).toString("base64")
        }));
      });
      request.on("timeout", () => request.destroy(new Error("upstream_timeout")));
      request.on("error", reject);
      if (body) request.write(body);
      request.end();
    });
    return send(res, upstream.status, upstream);
  } catch (error) {
    return send(res, 502, { error: "tor_upstream_failed", message: String(error?.message || "unknown").slice(0, 180) });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Tor relay listening on ${port}`);
});
