(function () {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");

  if (!roomId) {
    window.location.href = "/";
    return;
  }

  const socket = io();

  // ---- DOM refs ----
  const roomNameEl = document.getElementById("room-name");
  const roomTaglineEl = document.getElementById("room-tagline");
  const terrariumPanel = document.querySelector(".terrarium-panel");
  const terrarium = document.getElementById("terrarium");
  const plantImage = document.getElementById("plant-image");
  const phaseLabel = document.getElementById("phase-label");
  const timerEl = document.getElementById("timer");
  const startButton = document.getElementById("start-button");
  const participantList = document.getElementById("participant-list");
  const eventLog = document.getElementById("event-log");
  const breakPanel = document.getElementById("break-panel");
  const chatLog = document.getElementById("chat-log");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const emoteRow = document.getElementById("emote-row");
  const wiltOverlay = document.getElementById("wilt-overlay");
  const wiltMessage = document.getElementById("wilt-message");
  const wiltDismiss = document.getElementById("wilt-dismiss");
  const milestoneToast = document.getElementById("milestone-toast");
  const milestoneText = document.getElementById("milestone-text");
  const soundToggle = document.getElementById("sound-toggle");
  const soundIcon = document.getElementById("sound-icon");

  const PHASE_WORDING = {
    idle: "waiting for company",
    focus: "focus round — stay on this tab",
    break: "break — chat's open",
  };

  const EMOTE_ICON = {
    sprout: "/assets/svg/emote-sprout.svg",
    coffee: "/assets/svg/emote-coffee.svg",
    star: "/assets/svg/emote-star.svg",
    "leaf-heart": "/assets/svg/emote-leaf-heart.svg",
    candle: "/assets/svg/emote-candle.svg",
    rain: "/assets/svg/emote-rain.svg",
  };

  let currentPhase = "idle";
  let wilted = false;

  socket.emit("join-room", roomId);

  socket.on("joined-room", ({ def }) => {
    roomNameEl.textContent = def.name;
    roomTaglineEl.textContent = def.tagline;
    terrariumPanel.style.setProperty("--room-accent", def.accent);
    document.title = `${def.name} — FokusBareng`;
  });

  socket.on("room-state", (state) => {
    currentPhase = state.phase;
    wilted = state.wilted;

    phaseLabel.textContent = PHASE_WORDING[state.phase] || state.phase;
    startButton.hidden = state.phase !== "idle";

    plantImage.src = wilted
      ? "/assets/svg/plant-wilted.svg"
      : `/assets/svg/plant-stage-${state.plantStage}.svg`;
    terrarium.classList.toggle("is-wilted", wilted);

    breakPanel.hidden = state.phase !== "break";

    renderParticipants(state.participants);

    if (state.phase === "idle") {
      timerEl.textContent = "25:00";
    }
  });

  socket.on("tick", ({ msLeft }) => {
    const total = Math.max(0, Math.round(msLeft / 1000));
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    timerEl.textContent = `${mm}:${ss}`;
  });

  socket.on("plant-wilted", ({ by }) => {
    wiltMessage.textContent = `${by} stepped away. The plant is wilting for everyone in the room.`;
    wiltOverlay.hidden = false;
  });

  wiltDismiss.addEventListener("click", () => {
    wiltOverlay.hidden = true;
  });

  socket.on("milestone", ({ message }) => {
    milestoneText.textContent = message;
    milestoneToast.hidden = false;
    clearTimeout(milestoneToast._timer);
    milestoneToast._timer = setTimeout(() => {
      milestoneToast.hidden = true;
    }, 5000);
  });

  socket.on("system", ({ message }) => {
    pushLog(message, "system-log");
  });

  socket.on("chat-message", ({ nickname, text }) => {
    pushChat(nickname, text);
  });

  socket.on("emote", ({ nickname, emoteId }) => {
    const line = document.createElement("div");
    line.className = "chat-line";
    const icon = EMOTE_ICON[emoteId] || "";
    line.innerHTML = `<span class="who">${escapeHtml(nickname)}</span> <img src="${icon}" alt="${emoteId}" style="width:20px;height:20px;vertical-align:-4px;" />`;
    chatLog.appendChild(line);
    chatLog.scrollTop = chatLog.scrollHeight;
  });

  function renderParticipants(list) {
    participantList.innerHTML = "";
    list.forEach((p) => {
      const li = document.createElement("li");
      if (p.distracted) li.classList.add("is-distracted");
      li.innerHTML = `<span class="lantern-dot"></span>${escapeHtml(p.nickname)}${p.distracted ? " (away)" : ""}`;
      participantList.appendChild(li);
    });
  }

  function pushLog(message, cls) {
    const li = document.createElement("li");
    li.textContent = message;
    eventLog.appendChild(li);
    while (eventLog.children.length > 30) eventLog.removeChild(eventLog.firstChild);
    eventLog.scrollTop = eventLog.scrollHeight;
  }

  function pushChat(nickname, text) {
    const line = document.createElement("div");
    line.className = "chat-line";
    line.innerHTML = `<span class="who">${escapeHtml(nickname)}</span>${escapeHtml(text)}`;
    chatLog.appendChild(line);
    chatLog.scrollTop = chatLog.scrollHeight;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  // ---- controls ----
  startButton.addEventListener("click", () => socket.emit("start-focus"));

  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = chatInput.value.trim();
    if (!text) return;
    socket.emit("chat-message", text);
    chatInput.value = "";
  });

  emoteRow.addEventListener("click", (e) => {
    const btn = e.target.closest(".emote-btn");
    if (!btn) return;
    socket.emit("emote", btn.dataset.emote);
  });

  // ---- tab visibility: the whole point of the app ----
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      socket.emit("tab-hidden");
    } else {
      socket.emit("tab-visible");
    }
  });

  window.addEventListener("beforeunload", () => {
    socket.emit("leave-room");
  });

  // ---- background music: a clear looping melody, no sustained hum ----
  // Each room loops a short, distinct little tune built from plain notes —
  // no sustained drone underneath it, so nothing "buzzes" in the background.
  // It's all synthesized on the fly with the Web Audio API: nothing to
  // license, nothing to host, nothing to download.
  let audioCtx = null;
  let ambienceStoppers = null; // array of () => void cleanup functions
  let soundOn = false;

  const ROOM_MUSIC = {
    // Warm, unhurried major-key loop — like a music box.
    cafe: { notes: [261.63, 329.63, 392.0, 329.63, 293.66, 349.23, 440.0, 349.23], noteMs: 780, gain: 0.1, wave: "sine" },
    // Slightly airier, minor-leaning loop, with soft rain underneath.
    forest: { notes: [246.94, 293.66, 349.23, 293.66, 220.0, 261.63, 329.63, 293.66], noteMs: 820, gain: 0.09, wave: "sine", texture: "rain" },
    // Sparse and minimal — long gaps between notes, plus an occasional page-turn.
    library: { notes: [196.0, 246.94, 293.66, 246.94], noteMs: 1500, gain: 0.08, wave: "sine", texture: "page" },
  };

  function noiseBuffer(ctx, seconds) {
    const size = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function startAmbience() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    // Some browsers create the context suspended even after a user click —
    // this is the line that actually makes sound come out.
    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    const profile = ROOM_MUSIC[roomId] || ROOM_MUSIC.cafe;
    const stoppers = [];

    // The melody: one clean note at a time, each with its own short
    // attack/decay envelope. Nothing sustains between notes, so there's no
    // hum sitting underneath — just the tune.
    let noteIndex = 0;
    function playNote() {
      if (!audioCtx) return;
      const t = audioCtx.currentTime;
      const freq = profile.notes[noteIndex % profile.notes.length];
      noteIndex++;

      const osc = audioCtx.createOscillator();
      osc.type = profile.wave;
      osc.frequency.value = freq;

      const noteFilter = audioCtx.createBiquadFilter();
      noteFilter.type = "lowpass";
      noteFilter.frequency.value = 2200;

      const noteGain = audioCtx.createGain();
      const durationSec = profile.noteMs / 1000;
      noteGain.gain.setValueAtTime(0.0001, t);
      noteGain.gain.linearRampToValueAtTime(profile.gain, t + 0.03);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, t + durationSec * 0.92);

      osc.connect(noteFilter);
      noteFilter.connect(noteGain);
      noteGain.connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + durationSec);
    }

    playNote();
    const noteInterval = setInterval(playNote, profile.noteMs);
    stoppers.push(() => clearInterval(noteInterval));

    // Optional room-flavored texture underneath the melody.
    if (profile.texture === "rain") {
      const noise = audioCtx.createBufferSource();
      noise.buffer = noiseBuffer(audioCtx, 4);
      noise.loop = true;
      const rainFilter = audioCtx.createBiquadFilter();
      rainFilter.type = "bandpass";
      rainFilter.frequency.value = 2400;
      rainFilter.Q.value = 0.6;
      const rainGain = audioCtx.createGain();
      rainGain.gain.value = 0.03;
      noise.connect(rainFilter);
      rainFilter.connect(rainGain);
      rainGain.connect(audioCtx.destination);
      noise.start();
      stoppers.push(() => {
        noise.stop();
        rainGain.disconnect();
      });
    } else if (profile.texture === "page") {
      const intervalId = setInterval(() => {
        if (!audioCtx) return;
        const t = audioCtx.currentTime;
        const page = audioCtx.createBufferSource();
        page.buffer = noiseBuffer(audioCtx, 0.3);
        const pageFilter = audioCtx.createBiquadFilter();
        pageFilter.type = "highpass";
        pageFilter.frequency.value = 1800;
        const pageGain = audioCtx.createGain();
        pageGain.gain.setValueAtTime(0.025, t);
        pageGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
        page.connect(pageFilter);
        pageFilter.connect(pageGain);
        pageGain.connect(audioCtx.destination);
        page.start(t);
      }, 16000 + Math.random() * 10000);
      stoppers.push(() => clearInterval(intervalId));
    }

    ambienceStoppers = stoppers;
  }

  function stopAmbience() {
    if (!ambienceStoppers) return;
    ambienceStoppers.forEach((stop) => {
      try {
        stop();
      } catch (err) {
        // may already be stopped — safe to ignore
      }
    });
    ambienceStoppers = null;
  }

  soundToggle.addEventListener("click", () => {
    soundOn = !soundOn;
    soundToggle.setAttribute("aria-pressed", String(soundOn));
    soundIcon.textContent = soundOn ? "♪ music on" : "♪ music off";
    if (soundOn) {
      startAmbience();
    } else {
      stopAmbience();
    }
  });
})();
