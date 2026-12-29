/* SingBarkada — Barkada Moments, Beauty Studio, Shout-Outs & Reactions */
(function () {
  const STORAGE_KEY = "singbarkada_moments_v2";
  const SHOUTOUT_KEY = "singbarkada_shoutouts_v2";
  const REACTIONS = ["❤️", "🔥", "😂", "👏", "🎤"];

  const defaultMoments = [
    {
      id: "m1",
      author: "Barkada Stage Crew",
      time: "Just now",
      theme: "theme-neon",
      caption: "Friday night acoustic & birit session! Drop your song request below 🎶",
      filter: "brightness(106%) contrast(104%) saturate(112%)",
      img: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='480' viewBox='0 0 640 480'%3E%3Cdefs%3E%3ClinearGradient id='a' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23312e81'/%3E%3Cstop offset='100%25' stop-color='%23be185d'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='640' height='480' fill='url(%23a)'/%3E%3Ctext x='320' y='215' font-family='sans-serif' font-size='78' text-anchor='middle' fill='white'%3E%F0%9F%8E%A4%E2%9C%A8%3C/text%3E%3Ctext x='320' y='305' font-family='sans-serif' font-size='30' font-weight='800' text-anchor='middle' fill='white'%3EBarkada Night Highlights%3C/text%3E%3C/svg%3E",
      reactions: { "❤️": 18, "🔥": 9, "😂": 4, "👏": 6, "🎤": 11 },
      userReacted: {}
    }
  ];

  const defaultShoutouts = [
    { author: "Team KTV", msg: "Shout-out to everyone singing tonight! Keep the mic warm 🎤" },
    { author: "Host Admin", msg: "Use the Photo Studio tab to add themes & beauty glow to your barkada shots!" }
  ];

  let moments = loadJSON(STORAGE_KEY, defaultMoments);
  let shoutouts = loadJSON(SHOUTOUT_KEY, defaultShoutouts);
  let currentTheme = "theme-neon";
  let currentPhotoData = document.getElementById("studioPreviewImg").src;

  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ignore quota errors on large mobile images
    }
  }

  // Tabs
  const tabBtns = document.querySelectorAll(".tab-btn");
  const tabPanels = document.querySelectorAll(".tab-panel");

  function switchTab(target) {
    tabBtns.forEach((btn) => {
      const active = btn.dataset.tab === target;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });
    tabPanels.forEach((panel) => {
      panel.classList.toggle("active", panel.id === "tab-" + target);
    });
  }

  tabBtns.forEach((btn) => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
  document.getElementById("openUploadBtn").addEventListener("click", () => switchTab("studio"));
  document.getElementById("heroShareBtn").addEventListener("click", () => switchTab("studio"));

  // Render Shout-Outs
  const shoutoutStrip = document.getElementById("shoutoutStrip");
  const shoutoutCount = document.getElementById("shoutoutCount");
  const tickerText = document.getElementById("tickerText");

  function renderShoutouts() {
    shoutoutCount.textContent = shoutouts.length + " live";
    shoutoutStrip.innerHTML = "";
    shoutouts.forEach((s) => {
      const card = document.createElement("div");
      card.className = "shoutout-card";
      card.innerHTML =
        '<div class="shoutout-author">' + escapeHTML(s.author) + "</div>" +
        '<div class="shoutout-msg">' + escapeHTML(s.msg) + "</div>";
      shoutoutStrip.appendChild(card);
    });
    if (shoutouts[0]) {
      tickerText.textContent = shoutouts[0].author + ": " + shoutouts[0].msg;
    }
  }

  // Render Moments Feed
  const momentsGrid = document.getElementById("momentsGrid");

  function renderMoments() {
    momentsGrid.innerHTML = "";
    moments.forEach((m) => {
      const card = document.createElement("article");
      card.className = "moment-card";

      const reactionsHTML = REACTIONS.map((emoji) => {
        const count = (m.reactions && m.reactions[emoji]) || 0;
        const activeClass = m.userReacted && m.userReacted[emoji] ? " reacted" : "";
        return (
          '<button type="button" class="react-btn' + activeClass + '" data-id="' + m.id + '" data-emoji="' + emoji + '">' +
          "<span>" + emoji + "</span><span>" + count + "</span></button>"
        );
      }).join("");

      card.innerHTML =
        '<div class="moment-head">' +
          '<span class="moment-author">' + escapeHTML(m.author) + "</span>" +
          '<span class="moment-time">' + escapeHTML(m.time) + "</span>" +
        "</div>" +
        '<div class="theme-frame ' + escapeHTML(m.theme) + '">' +
          '<img src="' + m.img + '" alt="Barkada moment by ' + escapeHTML(m.author) + '" style="filter:' + escapeHTML(m.filter) + ';" />' +
          '<div class="frame-caption">' + escapeHTML(m.caption) + "</div>" +
        "</div>" +
        '<div class="moment-body">' +
          '<div class="reaction-bar">' + reactionsHTML + "</div>" +
        "</div>";

      momentsGrid.appendChild(card);
    });

    momentsGrid.querySelectorAll(".react-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const emoji = btn.dataset.emoji;
        const item = moments.find((x) => x.id === id);
        if (!item) return;
        item.reactions = item.reactions || {};
        item.userReacted = item.userReacted || {};
        if (item.userReacted[emoji]) {
          item.userReacted[emoji] = false;
          item.reactions[emoji] = Math.max(0, (item.reactions[emoji] || 1) - 1);
        } else {
          item.userReacted[emoji] = true;
          item.reactions[emoji] = (item.reactions[emoji] || 0) + 1;
        }
        saveJSON(STORAGE_KEY, moments);
        renderMoments();
      });
    });
  }

  // Photo Studio & Beauty Controls
  const studioImg = document.getElementById("studioPreviewImg");
  const studioFrame = document.getElementById("studioFrame");
  const previewCaption = document.getElementById("previewCaption");
  const captionInput = document.getElementById("captionInput");

  const ctrlGlow = document.getElementById("ctrlGlow");
  const ctrlBrightness = document.getElementById("ctrlBrightness");
  const ctrlContrast = document.getElementById("ctrlContrast");
  const ctrlWarmth = document.getElementById("ctrlWarmth");
  const ctrlSaturate = document.getElementById("ctrlSaturate");

  function computeFilter() {
    const glow = Number(ctrlGlow.value);
    const bright = Number(ctrlBrightness.value) + Math.round(glow * 0.12);
    const contrast = Number(ctrlContrast.value) - Math.round(glow * 0.08);
    const warmth = Number(ctrlWarmth.value);
    const sat = Number(ctrlSaturate.value);

    document.getElementById("valGlow").textContent = glow + "%";
    document.getElementById("valBrightness").textContent = ctrlBrightness.value + "%";
    document.getElementById("valContrast").textContent = ctrlContrast.value + "%";
    document.getElementById("valWarmth").textContent = warmth + "%";
    document.getElementById("valSaturate").textContent = sat + "%";

    const filterStr = "brightness(" + bright + "%) contrast(" + contrast + "%) sepia(" + warmth + "%) saturate(" + sat + "%)";
    studioImg.style.filter = filterStr;
    return filterStr;
  }

  [ctrlGlow, ctrlBrightness, ctrlContrast, ctrlWarmth, ctrlSaturate].forEach((el) =>
    el.addEventListener("input", computeFilter)
  );

  document.getElementById("resetBeautyBtn").addEventListener("click", () => {
    ctrlGlow.value = 0;
    ctrlBrightness.value = 100;
    ctrlContrast.value = 100;
    ctrlWarmth.value = 0;
    ctrlSaturate.value = 100;
    computeFilter();
  });

  // Theme Picker
  document.querySelectorAll(".theme-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".theme-chip").forEach((c) => c.classList.remove("active"));
      chip.classList.add("active");
      currentTheme = chip.dataset.theme;
      studioFrame.className = "theme-frame " + currentTheme;
    });
  });

  // Caption Live Preview
  captionInput.addEventListener("input", () => {
    previewCaption.textContent = captionInput.value.trim() || "Ready for our next karaoke night! 🎶";
  });

  // File Upload
  document.getElementById("photoInput").addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      currentPhotoData = reader.result;
      studioImg.src = currentPhotoData;
    };
    reader.readAsDataURL(file);
  });

  // Publish Moment
  document.getElementById("publishMomentBtn").addEventListener("click", () => {
    const author = document.getElementById("authorInput").value.trim() || "Barkada Member";
    const caption = captionInput.value.trim() || "SingBarkada moment! 🎤";
    const filter = computeFilter();

    moments.unshift({
      id: "m_" + Date.now(),
      author,
      time: "Just now",
      theme: currentTheme,
      caption,
      filter,
      img: currentPhotoData,
      reactions: { "❤️": 1, "🔥": 0, "😂": 0, "👏": 0, "🎤": 0 },
      userReacted: { "❤️": true }
    });
    saveJSON(STORAGE_KEY, moments);

    if (document.getElementById("pinShoutoutCheck").checked) {
      shoutouts.unshift({ author, msg: caption });
      shoutouts = shoutouts.slice(0, 12);
      saveJSON(SHOUTOUT_KEY, shoutouts);
      renderShoutouts();
    }

    captionInput.value = "";
    previewCaption.textContent = "Ready for our next karaoke night! 🎶";
    renderMoments();
    switchTab("moments");
  });

  // Quick Shout-Out Modal
  const modal = document.getElementById("shoutoutModal");
  document.getElementById("openShoutoutBtn").addEventListener("click", () => {
    modal.hidden = false;
  });
  document.getElementById("closeShoutoutModal").addEventListener("click", () => {
    modal.hidden = true;
  });
  modal.addEventListener("click", (e) => {
    if (e.target === modal) modal.hidden = true;
  });
  document.getElementById("submitShoutoutBtn").addEventListener("click", () => {
    const author = document.getElementById("modalShoutAuthor").value.trim() || "Anonymous Singer";
    const msg = document.getElementById("modalShoutMsg").value.trim();
    if (!msg) return;
    shoutouts.unshift({ author, msg });
    shoutouts = shoutouts.slice(0, 12);
    saveJSON(SHOUTOUT_KEY, shoutouts);
    renderShoutouts();
    document.getElementById("modalShoutMsg").value = "";
    modal.hidden = true;
  });

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Initial render
  computeFilter();
  renderShoutouts();
  renderMoments();
})();
