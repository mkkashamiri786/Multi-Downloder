/* Video Downloader loader: teeno hisse jod kar decode + integrity check + start.
   Ye code shielding hai (aam copy/capture mushkil), 100% na-mumkin ka dawa nahi. */
(function(){
"use strict";
var EXPECTED_SHA256 = "c881d4162fd3287904313d4fe37bf52b6d8a4b88f550ede47d4bd7130aa44f20";
var KEY = "ShaheenTV-VideoDownloader-CodeShield-2026";
function fail(msg){
  var el = document.getElementById("bootMsg");
  if (el) el.innerHTML = "🛡️ " + msg;
}
async function sha256Hex(buf){
  if (!window.crypto || !crypto.subtle) return null;
  var hash = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hash)).map(function(b){return b.toString(16).padStart(2,"0");}).join("");
}
async function boot(){
  try {
    var all = (window.__VD_P1__ || "") + (window.__VD_P2__ || "") + (window.__VD_P3__ || "");
    if (!all) { fail("Kuch files missing hain. Poora folder upload karo, sirf index.html akeli nahi chalegi."); return; }
    var bin = atob(all);
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i) ^ KEY.charCodeAt(i % KEY.length);
    var stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    var buf = await new Response(stream).arrayBuffer();
    var digest = await sha256Hex(buf);
    if (digest && digest !== EXPECTED_SHA256) {
      fail("Integrity check fail ho gaya — koi file badli gayi hai. Original ZIP se dobara upload karo.");
      return;
    }
    var data = JSON.parse(new TextDecoder().decode(buf));
    var style = document.createElement("style");
    style.textContent = data.css;
    document.head.appendChild(style);
    document.body.innerHTML = data.html;
    for (var j = 0; j < data.js.length; j++) {
      var sc = document.createElement("script");
      sc.textContent = data.js[j];
      document.body.appendChild(sc);
    }
  } catch (err) {
    fail("Website start nahi hui. Saari files/folders sath rakho aur Chrome ke naye version mein kholo. (" + err.message + ")");
  }
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
else boot();
})();
