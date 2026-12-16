(function () {
  if (window.__sbStageAddonsLoaded) return;
  window.__sbStageAddonsLoaded = true;

  // --- 1. KADA MOONWALK SPLASH FALLBACK (Only if inline splash did not already run) ---
  function initKadaSplashFallback() {
    if (window.__sbSplashInitialized) return;
    var splash = document.getElementById("sb-kada-splash");
    if (splash) splash.remove();
    document.documentElement.classList.remove("sb-splashing");
  }

  // --- 2. LIVE STAGE NEWS TICKER (Admin Broadcast Bar) ---
  function injectNewsStyles() {
    if (document.getElementById("sb-news-styles")) return;
    var style = document.createElement("style");
    style.id = "sb-news-styles";
    style.textContent = [
      ".sb-news-bar {",
      "  position: relative;",
      "  z-index: 35;",
      "  display: flex;",
      "  align-items: center;",
      "  gap: 10px;",
      "  padding: 6px 14px;",
      "  background: linear-gradient(90deg, rgba(255, 0, 127, 0.24), rgba(14, 7, 29, 0.96), rgba(0, 240, 255, 0.22));",
      "  border-bottom: 1px solid rgba(253, 224, 71, 0.45);",
      "  color: #fde047;",
      "  font-size: 0.84rem;",
      "  font-weight: 800;",
      "  overflow: hidden;",
      "}",
      ".sb-news-bar.hidden { display: none !important; }",
      ".sb-news-badge {",
      "  flex-shrink: 0;",
      "  background: linear-gradient(135deg, #ff007f, #f59e0b);",
      "  color: #fff;",
      "  font-size: 0.68rem;",
      "  font-weight: 900;",
      "  letter-spacing: 0.8px;",
      "  padding: 2px 8px;",
      "  border-radius: 999px;",
      "  text-transform: uppercase;",
      "}",
      ".sb-news-viewport {",
      "  flex: 1;",
      "  min-width: 0;",
      "  overflow: hidden;",
      "  white-space: nowrap;",
      "  position: relative;",
      "}",
      ".sb-news-track {",
      "  display: inline-block;",
      "  white-space: nowrap;",
      "  color: #f8fafc;",
      "}",
      ".sb-news-track.is-marquee {",
      "  padding-left: 100%;",
      "  animation: sbNewsMarquee 16s linear infinite;",
      "}",
      "@keyframes sbNewsMarquee {",
      "  0%   { transform: translateX(0%); }",
      "  100% { transform: translateX(-100%); }",
      "}",
      "body.stage-fullscreen .sb-news-bar { display: none !important; }"
    ].join("\n");
    document.head.appendChild(style);
  }

  function ensureNewsBarElement() {
    injectNewsStyles();
    var bar = document.getElementById("sb-stage-news-bar");
    if (bar) return bar;
    var topNav = document.querySelector(".top-nav");
    if (!topNav || !topNav.parentNode) return null;

    bar = document.createElement("div");
    bar.id = "sb-stage-news-bar";
    bar.className = "sb-news-bar hidden";
    bar.innerHTML =
      '<span class="sb-news-badge">📢 News</span>' +
      '<div class="sb-news-viewport"><span class="sb-news-track" id="sb-news-track"></span></div>';

    topNav.parentNode.insertBefore(bar, topNav.nextSibling);
    return bar;
  }

  function renderStageNews(newsText) {
    var clean = String(newsText || "").trim();
    var bar = ensureNewsBarElement();
    if (!bar) return;
    var track = document.getElementById("sb-news-track");
    var viewport = bar.querySelector(".sb-news-viewport");

    if (!clean) {
      bar.classList.add("hidden");
      if (track) {
        track.textContent = "";
        track.classList.remove("is-marquee");
      }
      return;
    }

    bar.classList.remove("hidden");
    if (track && viewport) {
      track.classList.remove("is-marquee");
      track.textContent = clean;
      requestAnimationFrame(function () {
        if (track.scrollWidth > viewport.clientWidth) {
          var durationSec = Math.max(12, Math.min(32, Math.round(clean.length * 0.22)));
          track.style.animationDuration = durationSec + "s";
          track.classList.add("is-marquee");
        }
      });
    }
  }

  function initNewsListener() {
    fetch("/api/news")
      .then(function (r) { return r.json(); })
      .then(function (d) { if (d && typeof d.news === "string") renderStageNews(d.news); })
      .catch(function () {});

    if (typeof socket !== "undefined" && socket && typeof socket.on === "function") {
      socket.on("news:update", function (d) {
        renderStageNews(d && d.news ? d.news : "");
      });
    }
  }

  // --- 3. MESSAGE US FORM SUBMISSION -> /api/contact ---
  function initContactFormSubmission() {
    var form = document.getElementById("contact-form");
    if (!form || form.dataset.sbWired) return;
    form.dataset.sbWired = "1";

    form.addEventListener("submit", async function (e) {
      e.preventDefault();
      var nameEl = document.getElementById("contact-name");
      var emailEl = document.getElementById("contact-email");
      var topicEl = document.getElementById("contact-topic");
      var msgEl = document.getElementById("contact-msg");
      var banner = document.getElementById("contact-sent-banner");
      var submitBtn = form.querySelector('button[type="submit"]');

      var name = nameEl ? nameEl.value.trim() : "";
      var email = emailEl ? emailEl.value.trim() : "";
      var topic = topicEl ? topicEl.value : "Feedback";
      var message = msgEl ? msgEl.value.trim() : "";
      if (!name || !message) return;

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "⏳ Sending...";
      }

      try {
        var res = await fetch("/api/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: name, email: email, topic: topic, message: message })
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          alert(data.error || "Could not send message. Please try again.");
        } else {
          if (msgEl) msgEl.value = "";
          if (banner) {
            banner.classList.remove("hidden");
            clearTimeout(banner._hideTimer);
            banner._hideTimer = setTimeout(function () { banner.classList.add("hidden"); }, 6000);
          }
        }
      } catch (err) {
        alert("Network error while sending your message. Please try again.");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "✉️ Send Message";
        }
      }
    });
  }

  // --- 4. SINGLE-APP MODE SYNC & CLEANUP ---
  function initSingleAppModeSync() {
    var navJoin = document.getElementById("nav-join");
    if (navJoin) {
      navJoin.innerHTML = "<span>📱 Join Room (Code / Scan QR)</span>";
    }
    var joinLink = document.querySelector('.footer-editorial-link[onclick*="switchToJoinMode"]');
    if (joinLink) {
      joinLink.textContent = "Join Room";
    }
  }

  function boot() {
    initKadaSplashFallback();
    initNewsListener();
    initContactFormSubmission();
    initSingleAppModeSync();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
