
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
// RAMZANDEV API (additional / fallback provider)
// https://ramzandev.cv/api/downloader/fetch?url=VIDEO_LINK
// Response: { status, source, video_info: { title, thumbnail,
//   uploader, duration, available_formats: [{ quality, type,
//   extension, file_size_str, download_url }] } }
// Yahan usay apni API ke format (title / author / formats[] /
// video) mein badal kar dete hain, taake website ko koi
// tabdeeli na karni pare.
// =====================================================

const RAMZAN_API = "https://ramzandev.cv/api/downloader/fetch?url=";

async function viaRamzanDev(inputUrl) {
  const { ok, data } = await fetchJson(
    RAMZAN_API + encodeURIComponent(inputUrl),
    {
      headers: {
        "User-Agent": UA,
        "Accept": "application/json"
      }
    },
    20000
  );

  if (!ok || !data || data.status !== "success")
    return null;

  const info = data.video_info || data;
  const rawFormats =
    info.available_formats || data.available_formats || data.formats || [];

  if (!Array.isArray(rawFormats) || !rawFormats.length)
    return null;

  const seen = new Set();
  const formats = [];

  for (const f of rawFormats) {
    const downloadUrl = f.download_url || f.url || f.link;
    if (!downloadUrl || seen.has(downloadUrl)) continue;
    seen.add(downloadUrl);

    formats.push({
      quality: cleanQuality(f.quality),
      type: String(f.type || "video").toLowerCase() === "audio"
        ? "audio" : "video",
      extension: f.extension || f.ext || "mp4",
      file_size_str: f.file_size_str || null,
      size: f.file_size_str || f.size || null,
      download_url: downloadUrl
    });
  }

  if (!formats.length)
    return null;

  const firstVideo = formats.find(f => f.type === "video") || formats[0];

  return {
    source: data.source ? `ramzandev:${data.source}` : "ramzandev",
    title: info.title || data.title || "Video File",
    thumbnail: info.thumbnail || data.thumbnail || null,
    author: info.uploader || info.author || data.uploader || null,
    duration: info.duration ?? data.duration ?? null,
    video: firstVideo.download_url,
    formats,
    // Asal RamzanDev wala hissa bhi sath bhej dete hain,
    // taake koi app video_info.available_formats bhi parh sake.
    video_info: info
  };
}

function hasUsableDownload(result) {
  if (!result) return false;
  if (result.video) return true;
  return Array.isArray(result.formats) &&
    result.formats.some(f => f && (f.download_url || f.url || f.link));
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

  try {
    let result = null;

    if (platform === "youtube") {
      // RamzanDev pehle: is ke formats mein seedha download_url
      // aata hai. Vidssave backup hai (us ke formats mein
      // download_url nahi hota, sirf resource_content hota hai).
      result = await viaRamzanDev(inputUrl).catch(() => null);

      if (!hasUsableDownload(result))
        result = await viaVidssave(inputUrl).catch(() => result);
    }

    else if (platform === "tiktok") {
      result = await viaTikwm(inputUrl).catch(() => null);

      if (!hasUsableDownload(result))
        result = await viaSavemedia(inputUrl).catch(() => null);

      if (!hasUsableDownload(result))
        result = await viaRamzanDev(inputUrl).catch(() => null);

      if (!hasUsableDownload(result)) {
        await new Promise(resolve => setTimeout(resolve, 1200));
        result = await viaTikwm(inputUrl).catch(() => null);
      }
    }

    else if (platform === "capcut") {
      result = await viaRamzanDev(inputUrl).catch(() => null);

      if (!hasUsableDownload(result))
        result = await viaCapcut(inputUrl);
    }

    else if (platform) {
      // Instagram, Facebook, Twitter/X, Pinterest, SoundCloud
      result = await viaSavemedia(inputUrl).catch(() => null);

      if (!hasUsableDownload(result))
        result = await viaRamzanDev(inputUrl).catch(() => null);
    }

    else {
      // Platform pehchana nahi gaya — phir bhi RamzanDev se
      // try kar lo, shayad woh is website ko support karta ho.
      result = await viaRamzanDev(inputUrl).catch(() => null);

      if (!hasUsableDownload(result)) {
        return send(res, 400, {
          status: "error",
          message: "Unsupported URL"
        });
      }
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
      status: platform === "capcut" && !hasUsableDownload(result) ? "pending" : "success",
      platform: platform || "other",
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