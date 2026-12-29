# Video Downloader — YouTube, TikTok, Instagram, Facebook, Twitter/X, Pinterest, SoundCloud

Developed by Ramzan Ahsan

Website (index.html) bhi hai aur API bhi. Kisi bhi bot, web ya app se
istemal kar sakte hain — CORS open hai (`Access-Control-Allow-Origin: *`),
OPTIONS preflight bhi handle hota hai, koi CORS issue nahi hoga.

## Files

- `api/download.js` — Vercel serverless API (asal code)
- `package.json`, `vercel.json` — Vercel settings (koi library install nahi karni)

Har response mein lazmi aata hai:

- `developer: "Developed by Ramzan Ahsan"`
- `join_group: "https://chat.whatsapp.com/BHX5wzdNBIs78i2HBPyJdh"`

## GitHub + Vercel deploy

1. GitHub par naya repository banao, is zip ki saari files upload karo
   (`api` folder ke andar `download.js` hona chahiye, structure na badlo).
2. vercel.com → **Add New → Project** → repository **Import** → **Deploy**.
3. Koi setting nahi badalni. Deploy ke baad Vercel link dega, masalan
   `https://video-downloader.vercel.app`

## API istemal

```
https://aapki-site.vercel.app/api/download?url=VIDEO_LINK
```

Masalan:

```
https://aapki-site.vercel.app/api/download?url=https://www.tiktok.com/@tiktok/video/7106594312292453675
```

Response mein `status`, `platform`, `title`, `thumbnail`, `author`,
`video` (best download link) aur `formats` aate hain, saath mein
`developer` aur `join_group` bhi.

## Sachai wali baat

- 26 Dec 2026 live test: TikTok, Instagram, Facebook, Twitter/X,
  Pinterest, SoundCloud pass. Vimeo, Dailymotion, Reddit, Snapchat fail
  (login/auth), supported list mein nahi — un par API saaf error degi.
- Free third-party services hain, kabhi slow/band ho sakti hain; API
  saaf JSON error degi, hang nahi hogi. Private video nahi ayega.

## RamzanDev API bhi add hai

Doosri API bhi andar add kar di gayi hai:

```
https://ramzandev.cv/api/downloader/fetch?url=VIDEO_LINK
```

- **Backend (`api/download.js`)** mein ye `viaRamzanDev()` hai. Us ka jawab
  (`video_info.available_formats[]`) apni API ke format (`title`, `author`,
  `formats[]`, `video`) mein badal kar diya jata hai, aur asal `video_info`
  bhi sath aata hai.
- **YouTube** par RamzanDev pehle chalta hai (is ke formats mein seedha
  `download_url` + `file_size_str` aata hai), Vidssave backup hai.
- **TikTok** par order: TikWM → SaveMedia → RamzanDev → TikWM dobara.
- **Instagram / Facebook / Twitter-X / Pinterest / SoundCloud** par:
  SaveMedia → RamzanDev.
- **CapCut** aur pehchani na gayi websites par bhi pehle RamzanDev try hota hai.
- **Website (frontend)** mein bhi yehi API fallback hai: agar apni API se
  video na mile to browser seedha RamzanDev se le aata hai. YouTube ka purana
  block hata diya gaya hai, ab YouTube link bhi chalega, aur quality chip par
  file size bhi dikhega.

Deploy ke baad Vercel par **redeploy** lazmi hai, warna purani API chalti
rahegi (website wala fallback phir bhi RamzanDev se kaam kar lega).
