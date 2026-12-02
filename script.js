(() => {
  "use strict";

  /* ========================================================================
     1. DATA & CONFIGURATION
     ======================================================================== */
  const SLIDES = [
    {
      src: "assets/foto1.jpg",
      caption: "One of my favorite moments with you.",
      alt: "Kenangan pertama bersama Dinda"
    },
    {
      src: "assets/foto2.jpg",
      caption: "A little memory, a whole lot of happiness.",
      alt: "Kenangan kedua penuh kebahagiaan"
    },
    {
      src: "assets/foto3.jpg",
      caption: "Your smile makes everything better.",
      alt: "Senyum Dinda yang membuat segalanya lebih indah"
    },
    {
      src: "assets/foto4.jpg",
      caption: "Every moment has its own story.",
      alt: "Setiap momen punya ceritanya sendiri"
    },
    {
      src: "assets/foto5.jpg",
      caption: "I'm grateful to have you.",
      alt: "Bersyukur memilikimu"
    },
    {
      src: "assets/foto6.jpg",
      caption: "And I hope we create many more memories.",
      alt: "Semoga kita terus membuat lebih banyak kenangan"
    }
  ];

  const CANDLE_GAME_SECONDS = 30;
  const SLIDESHOW_INTERVAL_MS = 4000;

  /* ========================================================================
     2. APPLICATION STATE
     ======================================================================== */
  const state = {
    currentScreen: "screen-mic",
    micStream: null,
    micGranted: false,
    audioCtx: null,
    analyser: null,
    blowRafId: null,
    ambientIntervalId: null,

    // Audio playback state
    activeAudio: null,
    activeAudioType: null, // 'prank' | 'romantic' | null
    isMuted: false,

    // Candle game state
    candlesOutCount: 0,
    candleTimerId: null,
    secondsLeft: CANDLE_GAME_SECONDS,
    blowHoldFrames: 0,
    noiseBaseline: 0.02,
    candlesCompleted: false,

    // Slideshow state
    currentSlideIndex: 0,
    slideshowTimerId: null,
    slideshowProgressTimerId: null,
    touchStartX: 0
  };

  /* ========================================================================
     3. DOM REFERENCES
     ======================================================================== */
  const dom = {
    screens: {
      mic: document.getElementById("screen-mic"),
      ninja: document.getElementById("screen-ninja"),
      candles: document.getElementById("screen-candles"),
      greeting: document.getElementById("screen-greeting"),
      slideshow: document.getElementById("screen-slideshow"),
      closing: document.getElementById("screen-closing")
    },

    // Mic screen
    btnAllowMic: document.getElementById("btn-allow-mic"),
    btnSkipMic: document.getElementById("btn-skip-mic"),
    micStatusMsg: document.getElementById("mic-status-msg"),

    // Audio
    audioPrank: document.getElementById("audio-prank"),
    audioRomantic: document.getElementById("audio-romantic"),
    audioBar: document.getElementById("audio-control-bar"),
    btnAudioToggle: document.getElementById("btn-audio-toggle"),
    btnAudioMute: document.getElementById("btn-audio-mute"),
    iconPlayPause: document.getElementById("icon-play-pause"),
    iconMute: document.getElementById("icon-mute"),
    audioLabel: document.getElementById("audio-label"),

    // Ninja screen
    ninjaPhoto: document.getElementById("ninja-photo"),
    btnNextSurprise: document.getElementById("btn-next-surprise"),

    // Candle screen
    countdownTimer: document.getElementById("countdown-timer"),
    candlesRemaining: document.getElementById("candles-remaining"),
    micMeterContainer: document.getElementById("mic-meter-container"),
    micMeterFill: document.getElementById("mic-meter-fill"),
    micHintText: document.getElementById("mic-hint-text"),
    sensitivityControl: document.getElementById("sensitivity-control"),
    micSensitivity: document.getElementById("mic-sensitivity"),
    candles: Array.from(document.querySelectorAll("#candles-row .candle")),
    celebrationOverlay: document.getElementById("celebration-overlay"),

    // Greeting screen
    btnToSlideshow: document.getElementById("btn-to-slideshow"),

    // Slideshow screen
    slideStage: document.getElementById("slide-stage"),
    slideBgBlur: document.getElementById("slide-bg-blur"),
    slideImage: document.getElementById("slide-image"),
    slideCaption: document.getElementById("slide-caption"),
    slideCounter: document.getElementById("slide-counter"),
    slideProgressFill: document.getElementById("slide-progress-fill"),
    btnPrevSlide: document.getElementById("btn-prev-slide"),
    btnNextSlide: document.getElementById("btn-next-slide"),
    slideDots: Array.from(document.querySelectorAll("#slide-dots .dot")),
    btnToClosing: document.getElementById("btn-to-closing"),

    // Ambient particles
    ambientLayer: document.getElementById("ambient-layer")
  };

  /* ========================================================================
     4. ELEGANT ASSET FALLBACKS (NO BROKEN IMAGES OR AUDIO ERRORS)
     ======================================================================== */
  function createPlaceholderSvgDataUri(labelText) {
    const safeLabel = String(labelText || "Dinda ❤️").replace(/[<>&"']/g, "");
    const svg = `
      <svg xmlns="http://www.w3.org/2000/svg" width="600" height="750" viewBox="0 0 600 750">
        <defs>
          <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#ffe4ec"/>
            <stop offset="100%" stop-color="#ffc2d4"/>
          </linearGradient>
        </defs>
        <rect width="600" height="750" fill="url(#bg)"/>
        <circle cx="300" cy="310" r="95" fill="#ffffff" opacity="0.72"/>
        <text x="300" y="328" text-anchor="middle" font-size="64" fill="#e63956">♥</text>
        <text x="300" y="455" text-anchor="middle" font-family="Georgia, serif" font-size="28" fill="#590d22">
          ${safeLabel}
        </text>
        <text x="300" y="492" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#9d4edd" opacity="0.8">
          Place photo in assets/ folder
        </text>
      </svg>
    `.trim();
    return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  }

  function applyImageFallback(imgEl, label) {
    if (!imgEl || imgEl.dataset.fallbackApplied === "true") return;
    imgEl.dataset.fallbackApplied = "true";
    imgEl.src = createPlaceholderSvgDataUri(label);
  }

  function initImageErrorHandlers() {
    if (dom.ninjaPhoto) {
      dom.ninjaPhoto.addEventListener("error", () => {
        applyImageFallback(dom.ninjaPhoto, "Dinda's Birthday Photo");
      });
    }

    if (dom.slideImage) {
      dom.slideImage.addEventListener("error", () => {
        const currentSlide = SLIDES[state.currentSlideIndex];
        const fallbackUri = createPlaceholderSvgDataUri(
          `Memory ${state.currentSlideIndex + 1} • Dinda`
        );
        dom.slideImage.src = fallbackUri;
        if (dom.slideBgBlur && currentSlide) {
          dom.slideBgBlur.style.backgroundImage = `url("${fallbackUri}")`;
        }
      });
    }
  }

  /* ========================================================================
     5. AUDIO MANAGEMENT (STRICT SEPARATION, NO OVERLAP)
     ======================================================================== */
  function stopAllAudio() {
    [dom.audioPrank, dom.audioRomantic].forEach((audioEl) => {
      if (!audioEl) return;
      try {
        audioEl.pause();
        audioEl.currentTime = 0;
      } catch (_) {
        // Ignore media reset errors
      }
    });
    state.activeAudio = null;
    state.activeAudioType = null;
    updateAudioUI();
  }

  async function playAudioTrack(type) {
    const targetAudio = type === "prank" ? dom.audioPrank : dom.audioRomantic;
    const otherAudio = type === "prank" ? dom.audioRomantic : dom.audioPrank;

    // Guarantee the other track is completely stopped
    if (otherAudio) {
      try {
        otherAudio.pause();
        otherAudio.currentTime = 0;
      } catch (_) {}
    }

    if (!targetAudio) return;

    state.activeAudio = targetAudio;
    state.activeAudioType = type;
    targetAudio.muted = state.isMuted;

    dom.audioBar.classList.remove("hidden");
    dom.audioLabel.textContent = type === "prank" ? "Ninja Beats 🎵" : "Birthday Song ❤️";

    try {
      if (type === "romantic") {
        targetAudio.volume = 0.15;
        await targetAudio.play();
        fadeInAudio(targetAudio, 0.85, 1400);
      } else {
        targetAudio.volume = 0.85;
        await targetAudio.play();
      }
    } catch (_) {
      // Autoplay blocked or file missing; UI remains responsive without throwing
      dom.audioLabel.textContent = "Tap ▶ for Music";
    }

    updateAudioUI();
  }

  function fadeInAudio(audioEl, targetVolume, durationMs) {
    const steps = 14;
    const stepTime = durationMs / steps;
    const increment = (targetVolume - audioEl.volume) / steps;
    let currentStep = 0;

    const fadeTimer = setInterval(() => {
      currentStep += 1;
      if (!audioEl || audioEl.paused || currentStep >= steps) {
        if (audioEl) audioEl.volume = targetVolume;
        clearInterval(fadeTimer);
        return;
      }
      audioEl.volume = Math.min(targetVolume, audioEl.volume + increment);
    }, stepTime);
  }

  function updateAudioUI() {
    if (!state.activeAudio) {
      dom.audioBar.classList.add("hidden");
      return;
    }

    const isPaused = state.activeAudio.paused;
    dom.iconPlayPause.textContent = isPaused ? "▶" : "⏸";
    dom.iconMute.textContent = state.isMuted ? "🔇" : "🔊";
  }

  function bindAudioControls() {
    dom.btnAudioToggle.addEventListener("click", async () => {
      if (!state.activeAudio) return;
      try {
        if (state.activeAudio.paused) {
          await state.activeAudio.play();
          dom.audioLabel.textContent =
            state.activeAudioType === "prank" ? "Ninja Beats 🎵" : "Birthday Song ❤️";
        } else {
          state.activeAudio.pause();
        }
      } catch (_) {
        dom.audioLabel.textContent = "Audio Unavailable";
      }
      updateAudioUI();
    });

    dom.btnAudioMute.addEventListener("click", () => {
      state.isMuted = !state.isMuted;
      if (dom.audioPrank) dom.audioPrank.muted = state.isMuted;
      if (dom.audioRomantic) dom.audioRomantic.muted = state.isMuted;
      updateAudioUI();
    });

    [dom.audioPrank, dom.audioRomantic].forEach((audioEl) => {
      if (!audioEl) return;
      audioEl.addEventListener("play", updateAudioUI);
      audioEl.addEventListener("pause", updateAudioUI);
      audioEl.addEventListener("error", () => {
        if (state.activeAudio === audioEl) {
          dom.audioLabel.textContent = "Ready (No MP3)";
          updateAudioUI();
        }
      });
    });
  }

  /* ========================================================================
     6. SCREEN NAVIGATION & AMBIENT PARTICLES
     ======================================================================== */
  function showScreen(targetKey) {
    Object.entries(dom.screens).forEach(([key, el]) => {
      if (!el) return;
      if (key === targetKey) {
        el.hidden = false;
        requestAnimationFrame(() => {
          el.classList.add("active");
        });
      } else {
        el.classList.remove("active");
        el.hidden = true;
      }
    });

    state.currentScreen = targetKey;
    configureAmbientParticles(targetKey);
  }

  function configureAmbientParticles(screenKey) {
    if (state.ambientIntervalId) {
      clearInterval(state.ambientIntervalId);
      state.ambientIntervalId = null;
    }
    dom.ambientLayer.innerHTML = "";

    const symbolsByScreen = {
      ninja: ["🎉", "✨", "🎈", "⭐"],
      greeting: ["❤️", "🌸", "✨", "💕"],
      slideshow: ["❤️", "🌷", "✨"],
      closing: ["❤️", "💖", "🌸", "✨"]
    };

    const symbols = symbolsByScreen[screenKey];
    if (!symbols) return;

    const spawnParticle = () => {
      if (dom.ambientLayer.childElementCount > 14) return;
      const particle = document.createElement("span");
      particle.className = "floating-particle";
      particle.textContent = symbols[Math.floor(Math.random() * symbols.length)];
      particle.style.left = `${Math.random() * 94 + 3}%`;
      particle.style.fontSize = `${0.85 + Math.random() * 0.65}rem`;
      const duration = 5.5 + Math.random() * 4;
      particle.style.animationDuration = `${duration}s`;
      dom.ambientLayer.appendChild(particle);

      setTimeout(() => {
        particle.remove();
      }, duration * 1000);
    };

    spawnParticle();
    state.ambientIntervalId = setInterval(spawnParticle, 1150);
  }

  /* ========================================================================
     7. STEP 0: MICROPHONE PERMISSION
     ======================================================================== */
  async function handleAllowMicrophone() {
    dom.btnAllowMic.disabled = true;
    dom.btnSkipMic.disabled = true;
    dom.micStatusMsg.textContent = "Requesting microphone access...";

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      state.micGranted = false;
      dom.micStatusMsg.textContent =
        "Microphone API is unavailable on this browser. Continuing with timer mode!";
      setTimeout(() => enterNinjaPage(), 700);
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: false
          }
        });
      } catch (_) {
        // Fallback for devices rejecting raw audio constraints
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }

      state.micStream = stream;
      state.micGranted = true;
      dom.micStatusMsg.textContent = "Microphone ready! Starting surprise...";
      setTimeout(() => enterNinjaPage(), 350);
    } catch (_) {
      state.micStream = null;
      state.micGranted = false;
      dom.micStatusMsg.textContent =
        "No problem! Continuing without microphone (30s timer enabled).";
      setTimeout(() => enterNinjaPage(), 650);
    }
  }

  function handleSkipMicrophone() {
    state.micStream = null;
    state.micGranted = false;
    enterNinjaPage();
  }

  /* ========================================================================
     8. STEP 1: NINJA PRANK PAGE
     ======================================================================== */
  function enterNinjaPage() {
    showScreen("ninja");
    playAudioTrack("prank");
  }

  function leaveNinjaPage() {
    stopAllAudio();
    startCandleGame();
  }

  /* ========================================================================
     9. STEP 2: BLOW THE CANDLES GAME (WEB AUDIO + 30S FALLBACK)
     ======================================================================== */
  function startCandleGame() {
    showScreen("candles");

    // Reset game variables
    state.candlesOutCount = 0;
    state.secondsLeft = CANDLE_GAME_SECONDS;
    state.blowHoldFrames = 0;
    state.candlesCompleted = false;

    dom.candles.forEach((c) => c.classList.remove("out"));
    dom.celebrationOverlay.classList.add("hidden");
    dom.countdownTimer.textContent = `${state.secondsLeft}s`;
    dom.candlesRemaining.textContent = "6 candles glowing ✨";
    dom.micMeterFill.style.width = "0%";

    // Start mandatory 30-second countdown timer
    startCandleCountdown();

    // Initialize Web Audio API blow detection if permission was granted
    if (state.micGranted && state.micStream) {
      dom.micHintText.textContent = "Blow gently toward your phone microphone 💨";
      dom.sensitivityControl.classList.remove("hidden");
      initBlowDetector();
    } else {
      dom.micHintText.textContent =
        "Microphone off — make your wish while the 30s timer counts down ✨";
      dom.sensitivityControl.classList.add("hidden");
    }
  }

  function startCandleCountdown() {
    if (state.candleTimerId) {
      clearInterval(state.candleTimerId);
    }

    state.candleTimerId = setInterval(() => {
      state.secondsLeft -= 1;
      dom.countdownTimer.textContent = `${Math.max(0, state.secondsLeft)}s`;

      if (state.secondsLeft <= 0) {
        clearInterval(state.candleTimerId);
        state.candleTimerId = null;
        extinguishAllRemainingCandles();
      }
    }, 1000);
  }

  function initBlowDetector() {
    try {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextClass) return;

      const audioCtx = new AudioContextClass();
      if (audioCtx.state === "suspended") {
        audioCtx.resume();
      }

      const source = audioCtx.createMediaStreamSource(state.micStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.45;
      source.connect(analyser);

      state.audioCtx = audioCtx;
      state.analyser = analyser;

      const timeData = new Uint8Array(analyser.fftSize);
      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let calibrationFrames = 0;
      let baselineAccum = 0;

      const detectLoop = () => {
        if (state.candlesCompleted || !state.analyser) return;

        analyser.getByteTimeDomainData(timeData);
        analyser.getByteFrequencyData(freqData);

        // Compute time-domain RMS amplitude (0..1)
        let sumSquares = 0;
        for (let i = 0; i < timeData.length; i++) {
          const normalized = (timeData[i] - 128) / 128;
          sumSquares += normalized * normalized;
        }
        const rms = Math.sqrt(sumSquares / timeData.length);

        // Compute low-frequency wind energy (bins 1..16 ~ 45Hz - 750Hz)
        let lowBandSum = 0;
        for (let i = 1; i <= 16; i++) {
          lowBandSum += freqData[i];
        }
        const lowBandNorm = lowBandSum / (16 * 255);

        // Compute mid-high frequency energy (bins 24..90) to reject pure high-pitched chatter
        let highBandSum = 0;
        for (let i = 24; i <= 90; i++) {
          highBandSum += freqData[i];
        }
        const highBandNorm = highBandSum / (67 * 255);

        // Brief ambient noise floor calibration during first ~35 frames
        if (calibrationFrames < 35) {
          baselineAccum += rms;
          calibrationFrames += 1;
          state.noiseBaseline = Math.min(0.08, (baselineAccum / calibrationFrames) * 1.35 + 0.015);
        }

        // User-adjustable sensitivity (1 = less sensitive, 5 = very sensitive)
        const sensitivityLevel = Number(dom.micSensitivity.value) || 3;
        const thresholdMap = {
          1: 0.145,
          2: 0.11,
          3: 0.082,
          4: 0.058,
          5: 0.038
        };
        const effectiveThreshold = Math.max(
          state.noiseBaseline,
          thresholdMap[sensitivityLevel] || 0.082
        );

        // Wind/blowing has strong low-frequency turbulence + elevated RMS
        const lowEndBias = lowBandNorm > highBandNorm * 0.85 ? 1.15 : 0.7;
        const blowStrength = (rms * 0.65 + lowBandNorm * 0.35) * lowEndBias;

        // Visual feedback bar
        const meterPercent = Math.min(100, Math.round((blowStrength / (effectiveThreshold * 1.6)) * 100));
        dom.micMeterFill.style.width = `${meterPercent}%`;

        // Require sustained airflow across multiple frames (~160ms) so sudden clicks/taps don't trigger
        if (blowStrength >= effectiveThreshold) {
          state.blowHoldFrames += 1;
          if (state.blowHoldFrames >= 10) {
            extinguishNextCandle();
            state.blowHoldFrames = 4; // Keep partial momentum if user continues blowing
          }
        } else {
          state.blowHoldFrames = Math.max(0, state.blowHoldFrames - 1);
        }

        state.blowRafId = requestAnimationFrame(detectLoop);
      };

      state.blowRafId = requestAnimationFrame(detectLoop);
    } catch (_) {
      dom.micHintText.textContent = "Timer mode active — candles will blow out automatically ✨";
    }
  }

  function extinguishNextCandle() {
    if (state.candlesCompleted || state.candlesOutCount >= dom.candles.length) return;

    const candleEl = dom.candles[state.candlesOutCount];
    if (candleEl) {
      candleEl.classList.add("out");
    }

    state.candlesOutCount += 1;
    const remaining = dom.candles.length - state.candlesOutCount;

    if (remaining > 0) {
      dom.candlesRemaining.textContent =
        remaining === 1 ? "1 candle left! Keep blowing 💨" : `${remaining} candles glowing ✨`;
    } else {
      completeCandleGame();
    }
  }

  function extinguishAllRemainingCandles() {
    if (state.candlesCompleted) return;

    dom.candles.forEach((candleEl, idx) => {
      if (!candleEl.classList.contains("out")) {
        setTimeout(() => {
          candleEl.classList.add("out");
        }, idx * 90);
      }
    });

    state.candlesOutCount = dom.candles.length;
    setTimeout(() => completeCandleGame(), 550);
  }

  function cleanupMicrophoneAndAudioProcessing() {
    if (state.blowRafId) {
      cancelAnimationFrame(state.blowRafId);
      state.blowRafId = null;
    }

    if (state.candleTimerId) {
      clearInterval(state.candleTimerId);
      state.candleTimerId = null;
    }

    if (state.micStream) {
      state.micStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (_) {}
      });
      state.micStream = null;
    }

    if (state.audioCtx) {
      try {
        state.audioCtx.close();
      } catch (_) {}
      state.audioCtx = null;
      state.analyser = null;
    }
  }

  function completeCandleGame() {
    if (state.candlesCompleted) return;
    state.candlesCompleted = true;

    cleanupMicrophoneAndAudioProcessing();

    dom.candlesRemaining.textContent = "All candles blown out! 🎉";
    dom.micMeterFill.style.width = "100%";
    dom.celebrationOverlay.classList.remove("hidden");

    setTimeout(() => {
      enterRomanticGreeting();
    }, 1500);
  }

  /* ========================================================================
     10. STEP 3: ROMANTIC BIRTHDAY GREETING
     ======================================================================== */
  function enterRomanticGreeting() {
    showScreen("greeting");
    playAudioTrack("romantic");
  }

  /* ========================================================================
     11. STEP 4: SIX PHOTO SLIDESHOW
     ======================================================================== */
  function enterSlideshow() {
    showScreen("slideshow");
    state.currentSlideIndex = 0;
    renderSlide(0, false);
    resetSlideshowTimer();
  }

  function renderSlide(index, animateTransition = true) {
    const slide = SLIDES[index];
    if (!slide) return;

    state.currentSlideIndex = index;

    if (animateTransition) {
      dom.slideImage.classList.add("is-fading");
      dom.slideCaption.style.opacity = "0";
    }

    setTimeout(
      () => {
        dom.slideImage.dataset.fallbackApplied = "false";
        dom.slideImage.src = slide.src;
        dom.slideImage.alt = slide.alt;
        dom.slideBgBlur.style.backgroundImage = `url("${slide.src}")`;
        dom.slideCaption.textContent = `"${slide.caption}"`;
        dom.slideCounter.textContent = `${index + 1} / ${SLIDES.length}`;

        dom.slideImage.classList.remove("is-fading");
        dom.slideCaption.style.opacity = "1";
      },
      animateTransition ? 180 : 0
    );

    // Update dot indicators
    dom.slideDots.forEach((dot, dotIdx) => {
      const isActive = dotIdx === index;
      dot.classList.toggle("active", isActive);
      dot.setAttribute("aria-selected", String(isActive));
    });

    // Show manual Final Note button when reaching the 6th photo
    if (index === SLIDES.length - 1) {
      dom.btnToClosing.classList.remove("hidden");
    } else {
      dom.btnToClosing.classList.add("hidden");
    }
  }

  function restartProgressBar() {
    if (!dom.slideProgressFill) return;
    dom.slideProgressFill.style.transition = "none";
    dom.slideProgressFill.style.width = "0%";

    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        dom.slideProgressFill.style.transition = `width ${SLIDESHOW_INTERVAL_MS}ms linear`;
        dom.slideProgressFill.style.width = "100%";
      });
    });
  }

  function stopSlideshowTimer() {
    if (state.slideshowTimerId) {
      clearInterval(state.slideshowTimerId);
      state.slideshowTimerId = null;
    }
  }

  function resetSlideshowTimer() {
    stopSlideshowTimer();
    restartProgressBar();

    state.slideshowTimerId = setInterval(() => {
      if (state.currentSlideIndex < SLIDES.length - 1) {
        renderSlide(state.currentSlideIndex + 1, true);
        restartProgressBar();
      } else {
        // Reached the end of the 6th photo: smoothly transition to Final Closing
        stopSlideshowTimer();
        enterFinalClosing();
      }
    }, SLIDESHOW_INTERVAL_MS);
  }

  function goToPrevSlide() {
    const prevIndex =
      state.currentSlideIndex > 0 ? state.currentSlideIndex - 1 : SLIDES.length - 1;
    renderSlide(prevIndex, true);
    resetSlideshowTimer();
  }

  function goToNextSlide() {
    if (state.currentSlideIndex < SLIDES.length - 1) {
      renderSlide(state.currentSlideIndex + 1, true);
      resetSlideshowTimer();
    } else {
      stopSlideshowTimer();
      enterFinalClosing();
    }
  }

  function bindSlideshowEvents() {
    dom.btnPrevSlide.addEventListener("click", goToPrevSlide);
    dom.btnNextSlide.addEventListener("click", goToNextSlide);

    dom.slideDots.forEach((dot) => {
      dot.addEventListener("click", () => {
        const targetIdx = Number(dot.dataset.slide);
        if (!Number.isNaN(targetIdx) && targetIdx !== state.currentSlideIndex) {
          renderSlide(targetIdx, true);
          resetSlideshowTimer();
        }
      });
    });

    // Touch swipe support for mobile devices
    dom.slideStage.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches && e.touches.length > 0) {
          state.touchStartX = e.touches[0].clientX;
        }
      },
      { passive: true }
    );

    dom.slideStage.addEventListener(
      "touchend",
      (e) => {
        if (!e.changedTouches || e.changedTouches.length === 0) return;
        const deltaX = e.changedTouches[0].clientX - state.touchStartX;
        if (Math.abs(deltaX) > 42) {
          if (deltaX < 0) {
            goToNextSlide();
          } else {
            goToPrevSlide();
          }
        }
      },
      { passive: true }
    );

    dom.btnToClosing.addEventListener("click", () => {
      stopSlideshowTimer();
      enterFinalClosing();
    });
  }

  /* ========================================================================
     12. STEP 5: FINAL CLOSING
     ======================================================================== */
  function enterFinalClosing() {
    stopSlideshowTimer();
    showScreen("closing");
    // Romantic music (lagu2.mp3) continues playing smoothly
  }

  /* ========================================================================
     13. INITIALIZATION
     ======================================================================== */
  function init() {
    initImageErrorHandlers();
    bindAudioControls();
    bindSlideshowEvents();

    dom.btnAllowMic.addEventListener("click", handleAllowMicrophone);
    dom.btnSkipMic.addEventListener("click", handleSkipMicrophone);
    dom.btnNextSurprise.addEventListener("click", leaveNinjaPage);
    dom.btnToSlideshow.addEventListener("click", enterSlideshow);

    // Clean up resources if user leaves/closes page
    window.addEventListener("beforeunload", () => {
      cleanupMicrophoneAndAudioProcessing();
      stopSlideshowTimer();
      stopAllAudio();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
