import dns from "node:dns/promises";
import net from "node:net";

const MAX_BYTES = 400_000;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 3;

export function websiteOrigin(raw) {
  const value = String(raw || "").trim();
  if (!value) return "";
  const withProtocol = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

function ipv4ToInt(ip) {
  return ip.split(".").reduce((sum, part) => (sum << 8) + Number(part), 0) >>> 0;
}

function inCidr(ip, cidr, bits) {
  const mask = bits === 0 ? 0 : (~0 << (32 - bits)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(cidr) & mask);
}

export function isPrivateIp(ip) {
  const value = String(ip || "").toLowerCase();
  if (net.isIP(value) === 4) {
    return (
      inCidr(value, "0.0.0.0", 8)
      || inCidr(value, "10.0.0.0", 8)
      || inCidr(value, "127.0.0.0", 8)
      || inCidr(value, "169.254.0.0", 16)
      || inCidr(value, "172.16.0.0", 12)
      || inCidr(value, "192.168.0.0", 16)
      || inCidr(value, "224.0.0.0", 4)
    );
  }
  if (net.isIP(value) === 6) {
    return (
      value === "::1"
      || value === "::"
      || value.startsWith("fc")
      || value.startsWith("fd")
      || value.startsWith("fe80:")
      || value.startsWith("::ffff:")
    );
  }
  return true;
}

export async function assertPublicUrl(rawUrl) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("Enter a public http or https URL.");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Only http and https URLs are allowed.");
  }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
    throw new Error("Local and private hosts are not allowed.");
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error("Local and private hosts are not allowed.");
    return url;
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((record) => isPrivateIp(record.address))) {
    throw new Error("Local and private hosts are not allowed.");
  }
  return url;
}

async function readCapped(response) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  while (received < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    const room = MAX_BYTES - received;
    chunks.push(chunk.length > room ? chunk.subarray(0, room) : chunk);
    received += Math.min(chunk.length, room);
    if (chunk.length > room) break;
  }
  try {
    await reader.cancel();
  } catch {
    // ignore
  }
  return Buffer.concat(chunks).toString("utf8");
}

export async function fetchPublic(rawUrl, { userAgent, accept } = {}) {
  let current = await assertPublicUrl(rawUrl);
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response;
    try {
      response = await fetch(current, {
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": userAgent || "RanktuneAgentSkills/1.0 (+https://github.com/RanktuneAI/agent-skills)",
          Accept: accept || "text/html,application/xml,text/plain;q=0.9,*/*;q=0.8",
        },
      });
    } catch (error) {
      clearTimeout(timer);
      return { ok: false, status: 0, url: current.href, text: "", contentType: "", error: error.message };
    }
    clearTimeout(timer);

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        return { ok: false, status: response.status, url: current.href, text: "", contentType: "", error: "Redirect missing Location." };
      }
      current = await assertPublicUrl(new URL(location, current).href);
      continue;
    }

    const text = await readCapped(response);
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      url: current.href,
      text,
      contentType: String(response.headers.get("content-type") || ""),
      error: "",
    };
  }
  return { ok: false, status: 0, url: current.href, text: "", contentType: "", error: "Too many redirects." };
}

export function looksLikeHtml(text) {
  return /^\s*(<!doctype html|<html)/i.test(String(text || ""));
}

export function looksLikeChallenge(text) {
  return /cf-browser-verification|attention required|access denied|captcha|bot detection|please enable javascript/i.test(String(text || ""));
}
