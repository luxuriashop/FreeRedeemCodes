// =======================================================
// GOOGLE SHEET WEB APP URL (Live Connected)
// =======================================================
const SHEET_API_URL = "https://script.google.com/macros/s/AKfycbyaxhGqbYrjRZ7OwHJ9Sfyf0dTQxLP6NXE2iC9x-UVBU0sS9u45kKqrFBrNgZzIaPyB4Q/exec";
const SETTINGS_CACHE_KEY = "proredeem_sheet_cache_v1";
const ACTIVE_SESSION_KEY = "proredeem_active_session_v1";
const COMPLETED_EMAILS_KEY = "proredeem_completed_emails_v1";

// =======================================================
// DEFAULT CONFIG (Google Sheet load hote hi live update ho jayega)
// 6:13 = (6 * 60) + 13 = 373 seconds
// =======================================================
const GAME_DROPS = {
  bgmi: {
    name: "BGMI",
    heading: "Today's BGMI Redeem Drop",
    summary: "BGMI Free Redeem Code",
    youtubeUrl: "https://www.youtube.com/live/XMkiympD2JY?si=79tNwwlQJZG8mvxq",
    codePrefix: "BGMI",
    partialCode: "",
    fullCode: "",
    requiredSeconds: 373 // 6:13
  },
  freefire: {
    name: "Free Fire",
    heading: "Today's Free Fire Redeem Drop",
    summary: "Free Fire Free Redeem Code",
    youtubeUrl: "https://www.youtube.com/live/XMkiympD2JY?si=79tNwwlQJZG8mvxq",
    codePrefix: "FF26",
    partialCode: "",
    fullCode: "",
    requiredSeconds: 373 // 6:13
  }
};

let DROP_END_DATE = new Date("2026-12-30T23:59:59+05:30").getTime();

// Real-time player tracking variables
let ytPlayer = null;
let watchMonitorTimer = null;
let maxAllowedTime = 0;
let currentGame = "bgmi";
let currentEmail = "";
let videoCompleted = false;
let isVideoPlayingSession = false;
let lastSyncSec = -1;
let particleAnimId = null;

// =======================================================
// DYNAMIC UNIQUE REDEEM CODE GENERATOR (16-CHAR FORMAT)
// =======================================================
function randomSegment(length = 4) {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function generateFreshCodeForGame(gameKey) {
  const drop = GAME_DROPS[gameKey];
  if (!drop) return;

  const seg2 = randomSegment(4);
  const seg3 = randomSegment(4);
  const seg4 = randomSegment(4);

  drop.partialCode = `${drop.codePrefix}-${seg2}-****-****`;
  drop.fullCode = `${drop.codePrefix}-${seg2}-${seg3}-${seg4}`;

  if (gameKey === currentGame) {
    const codeEl = document.getElementById("partialCodeDisplay");
    if (codeEl && !videoCompleted) {
      codeEl.textContent = drop.partialCode;
      codeEl.style.color = "";
    }
  }
}

// =======================================================
// ACTIVE SESSION PERSISTENCE (Refresh par wahin se resume)
// =======================================================
function saveActiveSession() {
  if (!currentEmail || videoCompleted) {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
    return;
  }
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({
      email: currentEmail,
      game: currentGame,
      maxAllowedTime: Math.floor(maxAllowedTime)
    }));
  } catch (e) {}
}

function markEmailCompletedLocally(email) {
  if (!email) return;
  try {
    const list = JSON.parse(localStorage.getItem(COMPLETED_EMAILS_KEY) || "[]");
    if (!list.includes(email)) {
      list.push(email);
      localStorage.setItem(COMPLETED_EMAILS_KEY, JSON.stringify(list));
    }
  } catch (e) {}
}

function isEmailCompletedLocally(email) {
  try {
    const list = JSON.parse(localStorage.getItem(COMPLETED_EMAILS_KEY) || "[]");
    return list.includes(email);
  } catch (e) {
    return false;
  }
}

// =======================================================
// AUTOMATED 12-MONTH INDIAN FESTIVAL THEMING SYSTEM
// =======================================================
const FESTIVAL_THEMES = {
  newyear: { icon: "🎉", text: "Happy New Year! Naye saal ki shuruaat free redeem codes ke saath!", badge: "NEW YEAR", accent: "#ffd166", secondary: "#06d6a0", glow: "rgba(255, 209, 102, 0.35)", bg: "radial-gradient(circle at top center, #1b2845 0%, #111824 45%, #0c121c 100%)", particles: ["#ffd166", "#06d6a0", "#ef476f", "#ffffff"], particleType: "confetti" },
  sankranti: { icon: "🪁", text: "Happy Makar Sankranti & Pongal! Til-gul ghya, god god bola!", badge: "SANKRANTI", accent: "#ff9f1c", secondary: "#2ec4b6", glow: "rgba(255, 159, 28, 0.35)", bg: "radial-gradient(circle at top center, #2c1e16 0%, #111824 45%, #0c121c 100%)", particles: ["#ff9f1c", "#ffbf69", "#2ec4b6", "#ff595e"], particleType: "confetti" },
  republic: { icon: "🇮🇳", text: "Happy Republic Day! Proud to be Indian Gamers!", badge: "26 JAN", accent: "#ff9933", secondary: "#138808", glow: "rgba(255, 153, 51, 0.35)", bg: "radial-gradient(circle at top center, #1d2b24 0%, #111824 45%, #0c121c 100%)", particles: ["#ff9933", "#ffffff", "#138808"], particleType: "confetti" },
  shivratri: { icon: "🕉️", text: "Har Har Mahadev! Happy Maha Shivratri!", badge: "SHIVRATRI", accent: "#a29bfe", secondary: "#6c5ce7", glow: "rgba(162, 155, 254, 0.35)", bg: "radial-gradient(circle at top center, #1e183a 0%, #111824 45%, #0c121c 100%)", particles: ["#a29bfe", "#dfe6e9", "#74b9ff"], particleType: "sparkle" },
  holi: { icon: "🎨", text: "Happy Holi! Rang barse aur free redeem codes bhi!", badge: "HOLI SPECIAL", accent: "#ff2e93", secondary: "#00e5ff", glow: "rgba(255, 46, 147, 0.38)", bg: "radial-gradient(circle at top center, #2d1436 0%, #111824 45%, #0c121c 100%)", particles: ["#ff2e93", "#00e5ff", "#ffde00", "#70ff00", "#ff6d00"], particleType: "gulal" },
  eid: { icon: "🌙", text: "Eid Mubarak! Khushiyon aur rewards se bhari Eid!", badge: "EID MUBARAK", accent: "#2ed573", secondary: "#ffd166", glow: "rgba(46, 213, 115, 0.35)", bg: "radial-gradient(circle at top center, #102a22 0%, #111824 45%, #0c121c 100%)", particles: ["#ffd166", "#2ed573", "#ffffff"], particleType: "sparkle" },
  independence: { icon: "🇮🇳", text: "Happy Independence Day! Azadi Special Gaming Season!", badge: "15 AUG", accent: "#ff9933", secondary: "#138808", glow: "rgba(255, 153, 51, 0.35)", bg: "radial-gradient(circle at top center, #162920 0%, #111824 45%, #0c121c 100%)", particles: ["#ff9933", "#ffffff", "#138808"], particleType: "confetti" },
  rakhi: { icon: "🧵", text: "Happy Raksha Bandhan! Khushiyon ka tyohaar!", badge: "RAKHI", accent: "#ff6b6b", secondary: "#feca57", glow: "rgba(255, 107, 107, 0.35)", bg: "radial-gradient(circle at top center, #2e1923 0%, #111824 45%, #0c121c 100%)", particles: ["#ff6b6b", "#feca57", "#ff9ff3"], particleType: "sparkle" },
  janmashtami: { icon: "🦚", text: "Happy Janmashtami! Radhe Radhe!", badge: "JANMASHTAMI", accent: "#00d2d3", secondary: "#feca57", glow: "rgba(0, 210, 211, 0.35)", bg: "radial-gradient(circle at top center, #10263a 0%, #111824 45%, #0c121c 100%)", particles: ["#00d2d3", "#feca57", "#54a0ff"], particleType: "sparkle" },
  ganesh: { icon: "🙏", text: "Ganpati Bappa Morya! Happy Ganesh Chaturthi!", badge: "FESTIVE", accent: "#ff7f50", secondary: "#ffd166", glow: "rgba(255, 127, 80, 0.38)", bg: "radial-gradient(circle at top center, #331914 0%, #111824 45%, #0c121c 100%)", particles: ["#ff7f50", "#ffd166", "#ff4757"], particleType: "sparkle" },
  navratri: { icon: "🪔", text: "Happy Navratri & Dussehra! Shubh Festive Season!", badge: "NAVRATRI", accent: "#ff4757", secondary: "#ffa502", glow: "rgba(255, 71, 87, 0.38)", bg: "radial-gradient(circle at top center, #321324 0%, #111824 45%, #0c121c 100%)", particles: ["#ff4757", "#ffa502", "#ffd32a"], particleType: "sparkle" },
  diwali: { icon: "🪔", text: "Happy Diwali! Roshni aur dhamakedaar drops ka tyohaar!", badge: "DIWALI SPECIAL", accent: "#ffb703", secondary: "#fb8500", glow: "rgba(255, 183, 3, 0.42)", bg: "radial-gradient(circle at top center, #38210d 0%, #111824 45%, #0c121c 100%)", particles: ["#ffb703", "#ffd166", "#fb8500", "#ff4757"], particleType: "sparkle" },
  christmas: { icon: "🎄", text: "Merry Christmas! Winter Gaming Drop is Live!", badge: "XMAS SPECIAL", accent: "#ff4757", secondary: "#2ed573", glow: "rgba(255, 71, 87, 0.35)", bg: "radial-gradient(circle at top center, #1f2f42 0%, #111824 45%, #0c121c 100%)", particles: ["#ffffff", "#dff9fb", "#ff4757", "#2ed573"], particleType: "snow" }
};

const LUNAR_FESTIVAL_DATES = {
  2026: { shivratri: ["02-15"], holi: ["03-03", "03-04"], eid: ["03-20", "03-21"], rakhi: ["08-28"], janmashtami: ["09-04"], ganesh: ["09-14", "09-15"], navratri: ["10-11", "10-19", "10-20"], diwali: ["11-06", "11-07", "11-08", "11-09"] },
  2027: { shivratri: ["03-06"], holi: ["03-22", "03-23"], eid: ["03-09", "03-10"], rakhi: ["08-17"], janmashtami: ["08-25"], ganesh: ["09-04", "09-05"], navratri: ["09-30", "10-08", "10-09"], diwali: ["10-27", "10-28", "10-29", "10-30"] }
};

function detectActiveFestival() {
  const now = new Date();
  const year = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const mmdd = `${mm}-${dd}`;
  const yearEl = document.getElementById("footerYear");
  if (yearEl) yearEl.textContent = year;
  if (["12-31", "01-01", "01-02", "01-03"].includes(mmdd)) return "newyear";
  if (["01-13", "01-14", "01-15"].includes(mmdd)) return "sankranti";
  if (["01-25", "01-26"].includes(mmdd)) return "republic";
  if (["08-14", "08-15"].includes(mmdd)) return "independence";
  if (["12-24", "12-25", "12-26"].includes(mmdd)) return "christmas";
  const yearSchedule = LUNAR_FESTIVAL_DATES[year];
  if (yearSchedule) {
    for (const [festKey, dates] of Object.entries(yearSchedule)) {
      if (dates.includes(mmdd)) return festKey;
    }
  }
  return null;
}

function stopFestiveParticles() {
  if (particleAnimId) {
    cancelAnimationFrame(particleAnimId);
    particleAnimId = null;
  }
  const canvas = document.getElementById("festiveCanvas");
  if (canvas) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
}

function clearFestiveTheme() {
  stopFestiveParticles();
  const banner = document.getElementById("festiveBanner");
  if (banner) banner.classList.add("hidden");
  const root = document.documentElement;
  root.style.setProperty("--accent", "#ff9f1c");
  root.style.setProperty("--accent-secondary", "#ff3b5c");
  root.style.setProperty("--accent-glow", "rgba(255, 159, 28, 0.35)");
  root.style.setProperty("--bg-gradient", "radial-gradient(circle at top center, #1f2f42 0%, #111824 45%, #0c121c 100%)");
}

function applyFestiveTheme(forcedKey = "") {
  const activeKey = forcedKey || detectActiveFestival();
  if (!activeKey || !FESTIVAL_THEMES[activeKey]) {
    clearFestiveTheme();
    return;
  }
  const theme = FESTIVAL_THEMES[activeKey];
  const root = document.documentElement;
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--accent-secondary", theme.secondary);
  root.style.setProperty("--accent-glow", theme.glow);
  root.style.setProperty("--bg-gradient", theme.bg);
  const banner = document.getElementById("festiveBanner");
  if (banner) {
    document.getElementById("festiveIcon").textContent = theme.icon;
    document.getElementById("festiveText").textContent = theme.text;
    document.getElementById("festiveBadge").textContent = theme.badge;
    banner.classList.remove("hidden");
  }
  startFestiveParticles(theme.particles, theme.particleType);
}

function startFestiveParticles(colors, type) {
  stopFestiveParticles();
  const canvas = document.getElementById("festiveCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  function resize() { canvas.width = window.innerWidth; canvas.height = window.innerHeight; }
  resize();
  window.addEventListener("resize", resize);
  const count = window.innerWidth < 600 ? 22 : 38;
  const particles = Array.from({ length: count }, () => ({
    x: Math.random() * canvas.width, y: Math.random() * canvas.height,
    r: type === "gulal" ? Math.random() * 5 + 2 : Math.random() * 3.5 + 1.5,
    dx: (Math.random() - 0.5) * 0.7, dy: type === "sparkle" ? Math.random() * 0.5 + 0.2 : Math.random() * 1.1 + 0.4,
    color: colors[Math.floor(Math.random() * colors.length)], alpha: Math.random() * 0.65 + 0.25
  }));
  function animate() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of particles) {
      ctx.save(); ctx.globalAlpha = p.alpha; ctx.fillStyle = p.color;
      if (type === "confetti") ctx.fillRect(p.x, p.y, p.r * 2.2, p.r);
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
      p.x += p.dx; p.y += p.dy;
      if (p.y > canvas.height + 10) { p.y = -10; p.x = Math.random() * canvas.width; }
      if (p.x > canvas.width + 10) p.x = -10;
      if (p.x < -10) p.x = canvas.width + 10;
    }
    particleAnimId = requestAnimationFrame(animate);
  }
  animate();
}

// =======================================================
// 0ms INSTANT CACHE + FAST BACKGROUND GOOGLE SHEET SYNC
// =======================================================
function applySettingsData(data) {
  if (!data) return;

  const singleUrl = data.youtubeUrl || data.bgmiUrl || data.ffUrl || "";
  if (singleUrl) {
    GAME_DROPS.bgmi.youtubeUrl = singleUrl;
    GAME_DROPS.freefire.youtubeUrl = singleUrl;
  }

  if (data.requiredSeconds && Number(data.requiredSeconds) > 0) {
    const reqSec = Number(data.requiredSeconds);
    GAME_DROPS.bgmi.requiredSeconds = reqSec;
    GAME_DROPS.freefire.requiredSeconds = reqSec;
  }

  if (data.endDate) {
    const parsed = new Date(data.endDate).getTime();
    if (!isNaN(parsed)) DROP_END_DATE = parsed;
  }

  if (data.theme === "none") {
    clearFestiveTheme();
  } else if (data.theme && data.theme !== "auto" && FESTIVAL_THEMES[data.theme]) {
    applyFestiveTheme(data.theme);
  } else {
    applyFestiveTheme();
  }
}

function hydrateSettingsFromCache() {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (raw) {
      applySettingsData(JSON.parse(raw));
      return true;
    }
  } catch (e) {}
  return false;
}

async function loadSettingsFromSheet() {
  if (!SHEET_API_URL) {
    applyFestiveTheme();
    return;
  }
  try {
    const res = await fetch(`${SHEET_API_URL}?t=${Date.now()}`, {
      cache: "no-store"
    });
    const data = await res.json();
    if (!data.ok) return;

    localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(data));
    applySettingsData(data);
  } catch (err) {
    console.log("Sheet sync skipped:", err);
  }
}

function syncToSheet(email, gameName, watchSeconds, status, code = "") {
  if (!SHEET_API_URL || !email) return;

  if (status === "Completed") {
    markEmailCompletedLocally(email);
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  }

  const payload = JSON.stringify({
    email: email,
    game: gameName,
    watchSeconds: Math.floor(watchSeconds),
    status: status,
    code: code
  });

  if (navigator.sendBeacon) {
    const blob = new Blob([payload], { type: "text/plain;charset=UTF-8" });
    navigator.sendBeacon(SHEET_API_URL, blob);
  } else {
    fetch(SHEET_API_URL, {
      method: "POST",
      mode: "no-cors",
      keepalive: true,
      headers: { "Content-Type": "text/plain" },
      body: payload
    }).catch(() => {});
  }
}

// =======================================================
// COUNTDOWN TIMER (4-BOX STYLE, AUTO-SYNCED WITH SHEET)
// =======================================================
function startCountdown() {
  const daysEl = document.getElementById("cd-days");
  const hoursEl = document.getElementById("cd-hours");
  const minsEl = document.getElementById("cd-mins");
  const secsEl = document.getElementById("cd-secs");
  if (!daysEl || !hoursEl || !minsEl || !secsEl) return;
  function update() {
    const now = new Date().getTime();
    const diff = DROP_END_DATE - now;
    if (diff <= 0) {
      daysEl.textContent = "00"; hoursEl.textContent = "00"; minsEl.textContent = "00"; secsEl.textContent = "00";
      const claimBtn = document.getElementById("claimBtn");
      if (claimBtn) { claimBtn.disabled = true; claimBtn.textContent = "Offer Ended"; }
      return;
    }
    const claimBtn = document.getElementById("claimBtn");
    if (claimBtn && claimBtn.disabled && claimBtn.textContent === "Offer Ended") {
      claimBtn.disabled = false;
      claimBtn.textContent = "Claim Your Free Redeem Code →";
    }
    daysEl.textContent = String(Math.floor(diff / (1000 * 60 * 60 * 24))).padStart(2, "0");
    hoursEl.textContent = String(Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60))).padStart(2, "0");
    minsEl.textContent = String(Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60))).padStart(2, "0");
    secsEl.textContent = String(Math.floor((diff % (1000 * 60)) / 1000)).padStart(2, "0");
  }
  update();
  setInterval(update, 1000);
}

// =======================================================
// HELPERS: EXTRACT VIDEO ID & FORMAT TIME (MM:SS)
// =======================================================
function getYouTubeVideoId(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("youtu.be")) return parsed.pathname.slice(1);
    if (parsed.searchParams.get("v")) return parsed.searchParams.get("v");
    if (parsed.pathname.includes("/embed/")) return parsed.pathname.split("/embed/")[1];
    if (parsed.pathname.includes("/shorts/")) return parsed.pathname.split("/shorts/")[1];
    if (parsed.pathname.includes("/live/")) return parsed.pathname.split("/live/")[1];
  } catch (e) {
    return "";
  }
  return "";
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, "0")}`;
}

function stopWatchMonitor() {
  if (watchMonitorTimer) {
    clearInterval(watchMonitorTimer);
    watchMonitorTimer = null;
  }
}

function startWatchMonitor(drop) {
  stopWatchMonitor();
  const errorEl = document.getElementById("email-error");
  const successEl = document.getElementById("email-success");
  lastSyncSec = Math.floor(maxAllowedTime);

  watchMonitorTimer = setInterval(() => {
    if (!ytPlayer || typeof ytPlayer.getCurrentTime !== "function") return;
    const activeDrop = GAME_DROPS[currentGame];
    const current = ytPlayer.getCurrentTime();

    if (current > maxAllowedTime + 2) {
      ytPlayer.seekTo(maxAllowedTime, true);
      errorEl.textContent = `⚠️ Aapne video skip kiya hai! Redeem code ke liye video poora (${formatTime(activeDrop.requiredSeconds)}) dekhna zaroori hai.`;
      return;
    }

    if (current > maxAllowedTime) {
      maxAllowedTime = current;
      saveActiveSession();
    }

    // Har 5 second mein watch time Google Sheet mein sync hoga
    if (!videoCompleted && Math.floor(maxAllowedTime) - lastSyncSec >= 5) {
      lastSyncSec = Math.floor(maxAllowedTime);
      syncToSheet(currentEmail, activeDrop.name, maxAllowedTime, "Watching", "");
    }

    if (!videoCompleted && maxAllowedTime >= activeDrop.requiredSeconds - 2) {
      videoCompleted = true;
      isVideoPlayingSession = false;
      errorEl.textContent = "";

      const codeEl = document.getElementById("partialCodeDisplay");
      if (codeEl) {
        codeEl.textContent = activeDrop.fullCode;
        codeEl.style.color = "#2ed573";
      }

      syncToSheet(currentEmail, activeDrop.name, activeDrop.requiredSeconds, "Completed", activeDrop.fullCode);

      successEl.textContent = `🎉 Badhai ho! Aapne ${activeDrop.name} video poora (${formatTime(activeDrop.requiredSeconds)}) dekh liya hai. Aapka unique code upar unlock ho gaya hai!`;
      stopWatchMonitor();
      return;
    }

    if (!videoCompleted) {
      successEl.textContent = `Success! ${activeDrop.name} video unlock ho gaya hai. Full watch karein (${formatTime(activeDrop.requiredSeconds)}) — skip karne par code nahi milega! (${formatTime(maxAllowedTime)} / ${formatTime(activeDrop.requiredSeconds)})`;
    }
  }, 500);
}

// =======================================================
// GAME SWITCH: Video chal rahi ho toh STOP/CLOSE NAHI hogi!
// =======================================================
function switchGame(gameKey) {
  currentGame = gameKey;
  const drop = GAME_DROPS[gameKey];

  document.querySelectorAll(".game-tab").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.game === gameKey);
  });

  document.getElementById("showcase-heading").textContent = drop.heading;
  document.getElementById("selectedGameText").textContent = drop.summary;

  // Agar video currently play ho rahi hai, toh usse BILKUL stop/close mat karo
  if (isVideoPlayingSession && !videoCompleted) {
    generateFreshCodeForGame(gameKey);
    saveActiveSession();
    return;
  }

  generateFreshCodeForGame(gameKey);
  stopWatchMonitor();
  maxAllowedTime = 0;
  videoCompleted = false;

  if (ytPlayer && typeof ytPlayer.stopVideo === "function") {
    ytPlayer.stopVideo();
  }

  document.getElementById("youtubePlayer").classList.add("hidden");
  document.getElementById("videoPlaceholder").classList.remove("hidden");
  document.getElementById("email-error").textContent = "";
  document.getElementById("email-success").textContent = "";
}

// =======================================================
// VIDEO LAUNCH / RESUME HELPER
// =======================================================
function launchMonitoredVideo(videoId, drop, startAtSeconds = 0) {
  isVideoPlayingSession = true;
  maxAllowedTime = startAtSeconds;
  videoCompleted = false;

  document.getElementById("videoPlaceholder").classList.add("hidden");
  document.getElementById("youtubePlayer").classList.remove("hidden");

  if (ytPlayer && typeof ytPlayer.loadVideoById === "function") {
    ytPlayer.loadVideoById({ videoId: videoId, startSeconds: startAtSeconds });
    startWatchMonitor(drop);
  } else {
    ytPlayer = new YT.Player("youtubePlayer", {
      width: "100%",
      height: "100%",
      videoId: videoId,
      playerVars: {
        autoplay: 1,
        controls: 0,
        disablekb: 1,
        fs: 0,
        rel: 0,
        iv_load_policy: 3,
        modestbranding: 1,
        playsinline: 1,
        start: Math.floor(startAtSeconds)
      },
      events: {
        onReady: (event) => {
          if (startAtSeconds > 0) {
            event.target.seekTo(startAtSeconds, true);
          }
          startWatchMonitor(drop);
        }
      }
    });
  }
}

// Refresh hone par agar user ki video beech mein thi toh AUTO-RESUME karo
function tryResumeActiveSession() {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return;
    const session = JSON.parse(raw);
    if (!session || !session.email) return;

    currentEmail = session.email;
    currentGame = session.game && GAME_DROPS[session.game] ? session.game : "bgmi";
    const startSec = Number(session.maxAllowedTime) || 0;

    const emailInput = document.getElementById("userEmail");
    if (emailInput) emailInput.value = currentEmail;

    document.querySelectorAll(".game-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.game === currentGame);
    });

    const drop = GAME_DROPS[currentGame];
    document.getElementById("showcase-heading").textContent = drop.heading;
    document.getElementById("selectedGameText").textContent = drop.summary;

    const videoId = getYouTubeVideoId(drop.youtubeUrl);
    if (!videoId) return;

    const successEl = document.getElementById("email-success");
    if (successEl) {
      successEl.textContent = `▶️ Aapki video wahin se resume ho gayi hai (${formatTime(startSec)} / ${formatTime(drop.requiredSeconds)}). Poora watch karein!`;
    }

    // Wait briefly for YouTube IFrame API to be ready
    const waitYT = setInterval(() => {
      if (typeof YT !== "undefined" && YT.Player) {
        clearInterval(waitYT);
        launchMonitoredVideo(videoId, drop, startSec);
      }
    }, 200);
  } catch (e) {}
}

// =======================================================
// SIMPLE @gmail.com + LOCK ONLY AFTER FULL WATCH
// =======================================================
async function handleClaimCode() {
  const emailInput = document.getElementById("userEmail");
  const errorEl = document.getElementById("email-error");
  const successEl = document.getElementById("email-success");
  const claimBtn = document.getElementById("claimBtn");
  const email = emailInput.value.trim().toLowerCase();

  errorEl.textContent = "";
  successEl.textContent = "";

  // 1. Simple @gmail.com only rule
  const gmailRegex = /^[^\s@]+@gmail\.com$/;
  if (!email || !gmailRegex.test(email)) {
    errorEl.textContent = "❌ Sirf @gmail.com email address hi accept hoga (e.g. name@gmail.com).";
    emailInput.focus();
    return;
  }

  // Instant local check (sirf un emails ke liye jo video poora dekh chuke hain)
  if (isEmailCompletedLocally(email)) {
    errorEl.textContent = "🔒 Yeh Gmail pehle hi poora video dekh chuka hai! Ek Gmail se video sirf 1 baar hi dekha ja sakta hai.";
    return;
  }

  // 2. Cross-Device Lock Check via Google Sheet (lock ONLY if status === "Completed")
  claimBtn.disabled = true;
  claimBtn.textContent = "Checking Email...";

  let savedSeconds = 0;
  try {
    const checkRes = await fetch(`${SHEET_API_URL}?checkEmail=${encodeURIComponent(email)}&t=${Date.now()}`, {
      cache: "no-store"
    });
    const checkData = await checkRes.json();

    if (checkData.invalidGmail) {
      errorEl.textContent = "❌ Sirf @gmail.com email address hi accept hoga.";
      claimBtn.disabled = false;
      claimBtn.textContent = "Claim Your Free Redeem Code →";
      return;
    }

    if (checkData.locked || checkData.exists) {
      markEmailCompletedLocally(email);
      errorEl.textContent = "🔒 Yeh Gmail pehle hi poora video dekh chuka hai! Ek Gmail se video sirf 1 baar hi dekha ja sakta hai.";
      claimBtn.disabled = false;
      claimBtn.textContent = "Claim Your Free Redeem Code →";
      return;
    }

    if (checkData.savedSeconds && Number(checkData.savedSeconds) > 0) {
      savedSeconds = Number(checkData.savedSeconds);
    }
  } catch (err) {
    console.log("Email check error:", err);
  }

  claimBtn.disabled = false;
  claimBtn.textContent = "Claim Your Free Redeem Code →";

  // 3. Start or Resume Video
  currentEmail = email;

  if (videoCompleted) {
    generateFreshCodeForGame(currentGame);
  }

  const drop = GAME_DROPS[currentGame];
  const videoId = getYouTubeVideoId(drop.youtubeUrl);

  if (!videoId) {
    errorEl.textContent = "YouTube URL sahi nahi hai. Google Sheet mein YouTube_URL check karein.";
    return;
  }

  const codeEl = document.getElementById("partialCodeDisplay");
  if (codeEl) {
    codeEl.textContent = drop.partialCode;
    codeEl.style.color = "";
  }

  syncToSheet(currentEmail, drop.name, savedSeconds, "Started", "");
  launchMonitoredVideo(videoId, drop, savedSeconds);
  saveActiveSession();

  successEl.textContent = `Success! ${drop.name} video unlock ho gaya hai. Video ko poora (${formatTime(drop.requiredSeconds)}) watch karein — skip kiya toh redeem code nahi milega!`;
  document.getElementById("videoBox").scrollIntoView({ behavior: "smooth", block: "center" });
}

// Initialize (0ms cache load + instant countdown + resume + live background sync)
generateFreshCodeForGame("bgmi");
generateFreshCodeForGame("freefire");
hydrateSettingsFromCache();
startCountdown();
tryResumeActiveSession();
loadSettingsFromSheet();
setInterval(loadSettingsFromSheet, 3000);
