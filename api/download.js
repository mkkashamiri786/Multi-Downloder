
import crypto from "node:crypto";

const DEVELOPER = "Developed by Muhammad Kashif";
const JOIN_GROUP = "https://whatsapp.com/channel/0029VaC5Nk40VycCVuNq362Q";

const UA =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/127.0.0.0 Mobile Safari/537.36";

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "*");
  res.setHeader("Vary", "Origin");
}

function send(res, status, data) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  setCors(res);
  res.setHeader("Cache-Control", "no-store");

  res.end(JSON.stringify({
    developer: DEVELOPER,
    join_group: JOIN_GROUP,
    ...data
  }, null, 2));
}

// =====================================================
// PLATFORM DETECTION
// =====================================================

function detectPlatform(url) {
  if (/youtube\.com|youtu\.be|youtube-nocookie\.com/i.test(url))
    return "youtube";

  if (/tiktok\.com/i.test(url))
    return "tiktok";

  if (/instagram\.com/i.test(url))
    return "instagram";

  if (/facebook\.com|fb\.watch/i.test(url))
    return "facebook";

  if (/(twitter|x)\.com/i.test(url))
    return "twitter";

  if (/pinterest\.|pin\.it/i.test(url))
    return "pinterest";

  if (/soundcloud\.com/i.test(url))
    return "soundcloud";

  if (/capcut\.com/i.test(url))
    return "capcut";

  return null;
}

function cleanQuality(q) {
  return String(q || "Standard")
    .replace(/^[^\w]+/, "")
    .trim() || "Standard";
}

// =====================================================
// FETCH JSON
// =====================================================

async function fetchJson(url, options = {}, timeoutMs = 30000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const r = await fetch(url, {
      ...options,
      signal: controller.signal,
      redirect: "follow"
    });

    const text = await r.text();

    try {
      return {
        ok: r.ok,
        status: r.status,
        data: JSON.parse(text)
      };
    } catch {
      return {
        ok: false,
        status: r.status,
        data: null
      };
    }
  } finally {
    clearTimeout(timer);
  }
}

// =====================================================
// VIDSAVE YOUTUBE CONFIG
// =====================================================

const VIDSAVE_API = "https://api.vidssave.com";
const VIDSAVE_AUTH = "4c9b7d21";
const VIDSAVE_DOMAIN = "api-ak.vidssave.com";

const RAW_KEY = "4c9b7d2e".repeat(3) + "4c9b7d21";
const AES_KEY = Buffer.from(RAW_KEY, "utf8");
const AES_IV = Buffer.from(RAW_KEY.slice(0, 16), "utf8");

function decryptPayload(value) {
  const decipher = crypto.createDecipheriv(
    "aes-256-cbc",
    AES_KEY,
    AES_IV
  );

  decipher.setAutoPadding(false);

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(value, "base64")),
    decipher.final()
  ]);

  let end = decrypted.length;

  while (end > 0 && decrypted[end - 1] === 0)
    end--;

  return JSON.parse(decrypted.slice(0, end).toString("utf8"));
}

function decodeData(data) {
  return typeof data === "string"
    ? decryptPayload(data)
    : data;
}

async function vidssaveRequest(endpoint, params) {
  const response = await fetchJson(
    `${VIDSAVE_API}/api/contentsite_api${endpoint}`,
    {
      method: "POST",
      headers: {
        "User-Agent": UA,
        "Origin": "https://vidssave.com",
        "Referer": "https://vidssave.com/",
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "application/json"
      },
      body: new URLSearchParams(params).toString()
    }
  );

  if (!response.ok || response.data?.status !== 1)
    throw new Error("VidsSave request failed");

  return decodeData(response.data.data);
}

// =====================================================
// YOUTUBE
// =====================================================

async function viaVidssave(inputUrl) {
  const data = await vidssaveRequest("/media/parse", {
    hostname: "vidssave.com",
    auth: VIDSAVE_AUTH,
    domain: VIDSAVE_DOMAIN,
    origin: "source",
    link: inputUrl
  });

  if (!Array.isArray(data.resources))
    throw new Error("YouTube formats unavailable");

  const resources = data.resources.filter(
    r => r.resource_content
  );

  const formats = resources.map((r, index) => ({
    quality: cleanQuality(r.quality),
    type: String(r.type).toLowerCase() === "audio"
      ? "audio" : "video",
    extension: r.format || "mp4",
    size: r.size || null,
    resource_content: r.resource_content,
    format_index: index
  }));

  return {
    source: "vidssave",
    title: data.title || "YouTube Video",
    thumbnail: data.thumbnail || null,
    duration: data.duration || null,
    formats
  };
}

// =====================================================
// TIKTOK
// =====================================================

async function viaTikwm(inputUrl) {
  const { data } = await fetchJson(
    `https://www.tikwm.com/api/?url=${encodeURIComponent(inputUrl)}`,
    {
      headers: {
        "User-Agent": UA,
        "Referer": "https://www.tikwm.com/"
      }
    }
  );

  if (!data || data.code !== 0 || !data.data?.play)
    return null;

  const d = data.data;

  const formats = [{
    quality: "Standard",
    type: "video",
    extension: "mp4",
    download_url: d.play
  }];

  if (d.hdplay) {
    formats.unshift({
      quality: "HD",
      type: "video",
      extension: "mp4",
      download_url: d.hdplay
    });
  }

  if (d.music) {
    formats.push({
      quality: "Audio Only",
      type: "audio",
      extension: "mp3",
      download_url: d.music
    });
  }

  return {
    source: "tikwm",
    title: d.title || "TikTok Video",
    thumbnail: d.cover || null,
    author: d.author?.nickname || null,
    duration: d.duration ?? null,
    video: d.hdplay || d.play,
    formats
  };
}

// =====================================================
// SAVEMEDIA
// =====================================================

async function viaSavemedia(inputUrl) {
  const { data } = await fetchJson(
    "https://savemedia.site/api/fetch.php",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "User-Agent": UA
      },
      body: JSON.stringify({ url: inputUrl })
    }
  );

  if (!data || !Array.isArray(data.formats) || !data.formats.length)
    return null;

  const formats = data.formats.map(f => {
    const ext = f.ext || "mp4";
    const formatId = f.format_id || "best";

    return {
      quality: cleanQuality(f.quality),
      type: f.type || "video",
      extension: ext,
      download_url:
        `https://savemedia.site/api/download.php?url=${encodeURIComponent(inputUrl)}` +
        `&format=${encodeURIComponent(formatId)}` +
        `&ext=${encodeURIComponent(ext)}`
    };
  });

  return {
    source: "savemedia",
    title: data.title || "Video File",
    thumbnail: data.thumbnail || null,
    author: data.uploader || null,
    duration: data.duration || null,
    video: formats[0].download_url,
    formats
  };
}

// =====================================================
// CAPCUT
// =====================================================

// SMDownloader public extraction API is not verified.
// Do not invent endpoints or download URLs.

async function viaCapcut(inputUrl) {
  return {
    source: "smdownloader",
    status: "provider_required",
    message:
      "CapCut link detected. A verified SMDownloader API endpoint is required to extract video formats.",
    original_url: inputUrl,
    provider_page:
      "https://www.smdownloader.com/platforms/capcut/capcut-video-downloader",
    formats: []
  };
}

// =====================================================
// MAIN HANDLER
// =====================================================

export default async function handler(req, res) {
  if (req.method === "OPTIONS") {
    setCors(res);
    res.statusCode = 204;
    return res.end();
  }

  if (!["GET", "POST"].includes(req.method)) {
    return send(res, 405, {
      status: "error",
      message: "Method not allowed"
    });
  }

  const requestUrl = new URL(req.url, "http://localhost");

  const inputUrl =
    req.query?.url ||
    requestUrl.searchParams.get("url");

  if (!inputUrl) {
    return send(res, 400, {
      status: "error",
      message: "Missing url parameter",
      example: "/api/download?url=https://www.youtube.com/watch?v=VIDEO_ID",
      supported: [
        "YouTube",
        "TikTok",
        "Instagram",
        "Facebook",
        "Twitter/X",
        "Pinterest",
        "SoundCloud",
        "CapCut"
      ]
    });
  }

  let parsed;

  try {
    parsed = new URL(inputUrl);
  } catch {
    return send(res, 400, {
      status: "error",
      message: "Invalid URL"
    });
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return send(res, 400, {
      status: "error",
      message: "Invalid protocol"
    });
  }

  const platform = detectPlatform(inputUrl);

  if (!platform) {
    return send(res, 400, {
      status: "error",
      message: "Unsupported URL"
    });
  }

  try {
    let result = null;

    if (platform === "youtube") {
      result = await viaVidssave(inputUrl);
    }

    else if (platform === "tiktok") {
      result = await viaTikwm(inputUrl).catch(() => null);

      if (!result)
        result = await viaSavemedia(inputUrl).catch(() => null);

      if (!result) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        result = await viaTikwm(inputUrl).catch(() => null);
      }
    }

    else if (platform === "capcut") {
      result = await viaCapcut(inputUrl);
    }

    else {
      result = await viaSavemedia(inputUrl).catch(() => null);
    }

    if (!result) {
      return send(res, 200, {
        status: "error",
        platform,
        message:
          "Could not fetch this media. Link may be private, removed or unavailable.",
        original_url: inputUrl
      });
    }

    return send(res, 200, {
      status: platform === "capcut" ? "pending" : "success",
      platform,
      original_url: inputUrl,
      ...result
    });

  } catch (error) {
    return send(res, 200, {
      status: "error",
      platform,
      message: error.message || "Something went wrong",
      original_url: inputUrl
    });
  }
}