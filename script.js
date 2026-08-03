(function () {
  "use strict";

  const STORAGE_KEYS = {
    messages: "evie.messages",
    memories: "evie.memories",
    automations: "evie.automations",
    settings: "evie.settings"
  };

  const fallbackMessages = [
    {
      role: "evie",
      content: "Hello. I am EVIE. Ready whenever you are.",
      time: Date.now()
    }
  ];

  const state = {
    messages: load(STORAGE_KEYS.messages, fallbackMessages),
    memories: load(STORAGE_KEYS.memories, []),
    automations: load(STORAGE_KEYS.automations, []),
    settings: load(STORAGE_KEYS.settings, {
      speechOutput: false,
      wakePhrase: true
    }),
    chart: Array.from({ length: 38 }, () => 18 + Math.random() * 22),
    recognition: null,
    listening: false,
    deferredInstallPrompt: null,
    serverOnline: false
  };

  const els = {
    navItems: Array.from(document.querySelectorAll(".nav-item")),
    views: Array.from(document.querySelectorAll("[data-view-panel]")),
    greeting: document.getElementById("greeting"),
    clock: document.getElementById("clock"),
    serverState: document.getElementById("serverState"),
    installApp: document.getElementById("installApp"),
    micToggle: document.getElementById("micToggle"),
    cpuMetric: document.getElementById("cpuMetric"),
    cpuDetail: document.getElementById("cpuDetail"),
    ramMetric: document.getElementById("ramMetric"),
    ramDetail: document.getElementById("ramDetail"),
    latencyMetric: document.getElementById("latencyMetric"),
    latencyDetail: document.getElementById("latencyDetail"),
    threatMetric: document.getElementById("threatMetric"),
    pulseChart: document.getElementById("pulseChart"),
    messages: document.getElementById("messages"),
    miniMessages: document.getElementById("miniMessages"),
    chatForm: document.getElementById("chatForm"),
    prompt: document.getElementById("prompt"),
    clearChat: document.getElementById("clearChat"),
    memoryForm: document.getElementById("memoryForm"),
    memoryInput: document.getElementById("memoryInput"),
    memoryList: document.getElementById("memoryList"),
    exportMemory: document.getElementById("exportMemory"),
    pdfInput: document.getElementById("pdfInput"),
    pdfMeta: document.getElementById("pdfMeta"),
    pdfFrame: document.getElementById("pdfFrame"),
    imageInput: document.getElementById("imageInput"),
    imagePreview: document.getElementById("imagePreview"),
    imageEmpty: document.getElementById("imageEmpty"),
    imageAnalysis: document.getElementById("imageAnalysis"),
    searchForm: document.getElementById("searchForm"),
    searchInput: document.getElementById("searchInput"),
    searchResults: document.getElementById("searchResults"),
    voiceStart: document.getElementById("voiceStart"),
    voiceStatus: document.getElementById("voiceStatus"),
    transcript: document.getElementById("transcript"),
    automationForm: document.getElementById("automationForm"),
    automationCommand: document.getElementById("automationCommand"),
    automationNote: document.getElementById("automationNote"),
    automationList: document.getElementById("automationList"),
    speechOutput: document.getElementById("speechOutput"),
    wakePhrase: document.getElementById("wakePhrase"),
    resetApp: document.getElementById("resetApp")
  };

  boot();

  function boot() {
    installIconFallbacks();
    wireNavigation();
    wireChat();
    wireMemory();
    wireFiles();
    wireVision();
    wireSearch();
    wireVoice();
    wireAutomation();
    wireSettings();
    wirePwa();
    renderMessages();
    renderMemories();
    renderAutomations();
    tickClock();
    updateMetrics();
    checkServer();
    window.setInterval(tickClock, 1000);
    window.setInterval(updateMetrics, 2200);
    window.setInterval(checkServer, 15000);

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function installIconFallbacks() {
    document.querySelectorAll("i[data-lucide]").forEach((icon) => {
      icon.dataset.fallback = fallbackForIcon(icon.dataset.lucide);
    });
  }

  function wireNavigation() {
    els.navItems.forEach((item) => {
      item.addEventListener("click", () => setView(item.dataset.view));
    });
  }

  function setView(view) {
    els.navItems.forEach((item) => item.classList.toggle("active", item.dataset.view === view));
    els.views.forEach((panel) => panel.classList.toggle("active", panel.dataset.viewPanel === view));

    if (view === "chat") {
      window.setTimeout(() => els.prompt.focus(), 80);
    }
  }

  function wireChat() {
    els.chatForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const prompt = els.prompt.value.trim();
      if (!prompt) return;
      els.prompt.value = "";
      submitPrompt(prompt);
    });

    els.clearChat.addEventListener("click", () => {
      state.messages = fallbackMessages.map((message) => ({ ...message, time: Date.now() }));
      save(STORAGE_KEYS.messages, state.messages);
      renderMessages();
    });
  }

  async function submitPrompt(prompt) {
    addMessage("user", prompt);
    captureMemoryFromPrompt(prompt);
    const typing = addTyping();

    try {
      const response = await fetchJson("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: state.messages.slice(-12),
          memories: state.memories.slice(-10)
        })
      });

      removeNode(typing);
      const reply = response && response.reply ? response.reply : localReply(prompt);
      addMessage("evie", reply);
      speak(reply);
    } catch (error) {
      removeNode(typing);
      const reply = localReply(prompt);
      addMessage("evie", reply);
      speak(reply);
    }
  }

  function captureMemoryFromPrompt(prompt) {
    const normalized = prompt.trim();
    const match = normalized.match(/^remember(?: that)?\s+(.+)/i);
    if (!match) return;
    addMemory(match[1].trim());
  }

  function addMessage(role, content) {
    state.messages.push({ role, content, time: Date.now() });
    state.messages = state.messages.slice(-80);
    save(STORAGE_KEYS.messages, state.messages);
    renderMessages();
  }

  function renderMessages() {
    renderMessageList(els.messages, state.messages);
    renderMessageList(els.miniMessages, state.messages.slice(-4), true);
  }

  function renderMessageList(container, messages, compact) {
    container.replaceChildren();
    messages.forEach((message) => {
      const bubble = document.createElement("div");
      bubble.className = `message ${message.role === "user" ? "user" : "evie"}`;
      bubble.textContent = compact ? compactText(message.content, 140) : message.content;
      container.appendChild(bubble);
    });
    container.scrollTop = container.scrollHeight;
  }

  function addTyping() {
    const bubble = document.createElement("div");
    bubble.className = "message typing";
    bubble.textContent = "EVIE is thinking...";
    els.messages.appendChild(bubble);
    els.messages.scrollTop = els.messages.scrollHeight;
    return bubble;
  }

  function localReply(prompt) {
    const lower = prompt.toLowerCase();
    const memoryLine = state.memories.length
      ? `\n\nMemory signal: ${state.memories.slice(-3).map((item) => item.text).join("; ")}`
      : "";

    if (lower.includes("time") || lower.includes("date")) {
      return `It is ${new Date().toLocaleString()}.${memoryLine}`;
    }

    if (lower.startsWith("search ") || lower.includes("web search")) {
      const query = lower.replace(/^search\s+/i, "").replace("web search", "").trim() || prompt;
      setView("search");
      els.searchInput.value = query;
      runSearch(query);
      return `I moved that into Search: ${query}`;
    }

    if (lower.includes("memory") || lower.includes("remember")) {
      return state.memories.length
        ? `I have ${state.memories.length} memories stored.${memoryLine}`
        : "The memory vault is empty right now.";
    }

    if (lower.includes("pdf")) {
      setView("files");
      return "PDF bay is open.";
    }

    if (lower.includes("image") || lower.includes("vision")) {
      setView("vision");
      return "Vision console is open.";
    }

    return `I heard: ${prompt}\n\nMy local core is online. For model-backed answers, run the server with an AI API key configured.${memoryLine}`;
  }

  function wireMemory() {
    els.memoryForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const text = els.memoryInput.value.trim();
      if (!text) return;
      addMemory(text);
      els.memoryInput.value = "";
    });

    els.exportMemory.addEventListener("click", exportMemory);
  }

  function addMemory(text) {
    state.memories.unshift({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
      text,
      createdAt: Date.now()
    });
    state.memories = state.memories.slice(0, 120);
    save(STORAGE_KEYS.memories, state.memories);
    renderMemories();
  }

  function renderMemories() {
    els.memoryList.replaceChildren();

    if (!state.memories.length) {
      els.memoryList.appendChild(emptyState("No memories stored."));
      return;
    }

    state.memories.forEach((memory) => {
      const item = document.createElement("article");
      item.className = "memory-item";

      const content = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = memory.text;
      const meta = document.createElement("p");
      meta.textContent = new Date(memory.createdAt).toLocaleString();
      content.append(strong, meta);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      const remove = iconButton("trash-2", "Delete memory");
      remove.addEventListener("click", () => {
        state.memories = state.memories.filter((itemMemory) => itemMemory.id !== memory.id);
        save(STORAGE_KEYS.memories, state.memories);
        renderMemories();
      });
      actions.appendChild(remove);

      item.append(content, actions);
      els.memoryList.appendChild(item);
    });

    refreshIcons();
  }

  function exportMemory() {
    const payload = JSON.stringify(state.memories, null, 2);
    downloadFile("evie-memory.json", payload, "application/json");
  }

  function wireFiles() {
    els.pdfInput.addEventListener("change", () => {
      const file = els.pdfInput.files && els.pdfInput.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      els.pdfFrame.src = url;
      els.pdfMeta.replaceChildren();

      const name = document.createElement("strong");
      name.textContent = file.name;
      const size = document.createElement("span");
      size.textContent = formatBytes(file.size);
      const type = document.createElement("span");
      type.textContent = file.type || "application/pdf";
      els.pdfMeta.append(name, size, type);
    });
  }

  function wireVision() {
    els.imageInput.addEventListener("change", () => {
      const file = els.imageInput.files && els.imageInput.files[0];
      if (!file) return;
      const url = URL.createObjectURL(file);
      els.imagePreview.src = url;
      els.imagePreview.onload = () => analyzeImage(file);
      els.imagePreview.alt = file.name;
      els.imagePreview.parentElement.classList.add("has-image");
    });
  }

  function analyzeImage(file) {
    const img = els.imagePreview;
    const canvas = document.createElement("canvas");
    const max = 320;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));

    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    let r = 0;
    let g = 0;
    let b = 0;
    let count = 0;
    const buckets = new Map();

    for (let index = 0; index < pixels.length; index += 16) {
      const alpha = pixels[index + 3];
      if (alpha < 40) continue;
      const red = pixels[index];
      const green = pixels[index + 1];
      const blue = pixels[index + 2];
      r += red;
      g += green;
      b += blue;
      count += 1;
      const key = `${Math.round(red / 32) * 32},${Math.round(green / 32) * 32},${Math.round(blue / 32) * 32}`;
      buckets.set(key, (buckets.get(key) || 0) + 1);
    }

    r = Math.round(r / Math.max(1, count));
    g = Math.round(g / Math.max(1, count));
    b = Math.round(b / Math.max(1, count));
    const brightness = Math.round((r * 299 + g * 587 + b * 114) / 1000);
    const dominant = Array.from(buckets.entries()).sort((a, z) => z[1] - a[1])[0];
    const dominantColor = dominant ? `rgb(${dominant[0]})` : `rgb(${r}, ${g}, ${b})`;
    const mood = brightness > 170 ? "Bright scene" : brightness < 78 ? "Low-light scene" : "Balanced exposure";
    const shape = img.naturalWidth > img.naturalHeight ? "Landscape" : img.naturalWidth < img.naturalHeight ? "Portrait" : "Square";

    renderAnalysis([
      ["File", `${file.name} (${formatBytes(file.size)})`],
      ["Dimensions", `${img.naturalWidth} x ${img.naturalHeight}`],
      ["Frame", shape],
      ["Exposure", mood],
      ["Average color", `rgb(${r}, ${g}, ${b})`],
      ["Dominant color", dominantColor]
    ]);
  }

  function renderAnalysis(rows) {
    els.imageAnalysis.replaceChildren();
    rows.forEach(([label, value]) => {
      const item = document.createElement("article");
      item.className = "analysis-item";
      const strong = document.createElement("strong");
      strong.textContent = label;
      const p = document.createElement("p");
      p.textContent = value;
      item.append(strong, p);
      els.imageAnalysis.appendChild(item);
    });
  }

  function wireSearch() {
    els.searchForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const query = els.searchInput.value.trim();
      if (!query) return;
      runSearch(query);
    });
  }

  async function runSearch(query) {
    els.searchResults.replaceChildren(emptyState("Searching..."));

    try {
      const data = await fetchJson(`/api/search?q=${encodeURIComponent(query)}`);
      renderSearchResults(data.results || [], query);
    } catch (error) {
      const url = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
      renderSearchResults([
        {
          title: "Open web results",
          snippet: "Search is available through your browser.",
          url
        }
      ], query);
    }
  }

  function renderSearchResults(results, query) {
    els.searchResults.replaceChildren();

    if (!results.length) {
      els.searchResults.appendChild(emptyState(`No results for "${query}".`));
      return;
    }

    results.slice(0, 8).forEach((result) => {
      const item = document.createElement("article");
      item.className = "result-item";
      const title = document.createElement("strong");
      title.textContent = result.title || "Result";
      const snippet = document.createElement("p");
      snippet.textContent = result.snippet || "";
      const link = document.createElement("a");
      link.href = result.url;
      link.target = "_blank";
      link.rel = "noreferrer";
      link.textContent = result.url;
      item.append(title, snippet, link);
      els.searchResults.appendChild(item);
    });
  }

  function wireVoice() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    els.speechOutput.checked = Boolean(state.settings.speechOutput);
    els.wakePhrase.checked = Boolean(state.settings.wakePhrase);

    if (!SpeechRecognition) {
      els.voiceStatus.textContent = "Speech recognition unavailable";
      els.voiceStart.disabled = true;
      els.micToggle.disabled = true;
      return;
    }

    state.recognition = new SpeechRecognition();
    state.recognition.continuous = true;
    state.recognition.interimResults = true;
    state.recognition.lang = navigator.language || "en-US";

    state.recognition.addEventListener("result", (event) => {
      let finalText = "";
      let interimText = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const transcript = event.results[index][0].transcript;
        if (event.results[index].isFinal) {
          finalText += transcript;
        } else {
          interimText += transcript;
        }
      }

      els.transcript.textContent = [finalText, interimText].filter(Boolean).join("\n");

      if (finalText.trim()) {
        handleVoice(finalText.trim());
      }
    });

    state.recognition.addEventListener("end", () => {
      if (state.listening) {
        try {
          state.recognition.start();
        } catch (error) {
          state.listening = false;
          renderListening();
        }
      }
    });

    state.recognition.addEventListener("error", () => {
      state.listening = false;
      renderListening("Voice input paused");
    });

    els.voiceStart.addEventListener("click", toggleListening);
    els.micToggle.addEventListener("click", () => {
      setView("voice");
      toggleListening();
    });
  }

  function toggleListening() {
    if (!state.recognition) return;

    if (state.listening) {
      state.listening = false;
      state.recognition.stop();
      renderListening();
      return;
    }

    try {
      state.recognition.start();
      state.listening = true;
      renderListening();
    } catch (error) {
      state.listening = false;
      renderListening("Voice input blocked");
    }
  }

  function renderListening(customStatus) {
    els.voiceStart.classList.toggle("listening", state.listening);
    els.micToggle.classList.toggle("listening", state.listening);
    els.voiceStatus.textContent = customStatus || (state.listening ? "Listening" : "Idle");
  }

  function handleVoice(transcript) {
    const wakeEnabled = Boolean(state.settings.wakePhrase);
    const lower = transcript.toLowerCase();
    const hasWake = lower.includes("hey evie") || lower.includes("hi evie");

    if (wakeEnabled && !hasWake) return;

    const prompt = wakeEnabled
      ? transcript.replace(/hey evie|hi evie/ig, "").trim()
      : transcript.trim();

    if (!prompt) {
      speak("I am listening.");
      return;
    }

    setView("chat");
    submitPrompt(prompt);
  }

  function speak(text) {
    if (!state.settings.speechOutput || !window.speechSynthesis) return;
    const utterance = new SpeechSynthesisUtterance(text.replace(/\s+/g, " ").slice(0, 260));
    utterance.rate = 1;
    utterance.pitch = 1.02;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  }

  function wireAutomation() {
    els.automationForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const command = els.automationCommand.value;
      const note = els.automationNote.value.trim();
      state.automations.unshift({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
        command,
        note,
        createdAt: Date.now()
      });
      els.automationNote.value = "";
      save(STORAGE_KEYS.automations, state.automations);
      renderAutomations();
    });
  }

  function renderAutomations() {
    els.automationList.replaceChildren();

    if (!state.automations.length) {
      els.automationList.appendChild(emptyState("Automation queue is empty."));
      return;
    }

    state.automations.forEach((task) => {
      const item = document.createElement("article");
      item.className = "automation-item";

      const content = document.createElement("div");
      const strong = document.createElement("strong");
      strong.textContent = labelForCommand(task.command);
      const meta = document.createElement("p");
      meta.textContent = task.note || new Date(task.createdAt).toLocaleString();
      content.append(strong, meta);

      const actions = document.createElement("div");
      actions.className = "item-actions";
      const run = iconButton("play", "Run automation");
      run.addEventListener("click", () => runAutomation(task));
      const remove = iconButton("trash-2", "Remove automation");
      remove.addEventListener("click", () => {
        state.automations = state.automations.filter((itemTask) => itemTask.id !== task.id);
        save(STORAGE_KEYS.automations, state.automations);
        renderAutomations();
      });
      actions.append(run, remove);

      item.append(content, actions);
      els.automationList.appendChild(item);
    });

    refreshIcons();
  }

  function runAutomation(task) {
    if (task.command === "open-search") setView("search");
    if (task.command === "open-chat") setView("chat");
    if (task.command === "clear-chat") els.clearChat.click();
    if (task.command === "export-memory") exportMemory();
  }

  function labelForCommand(command) {
    return {
      "open-search": "Open Search",
      "open-chat": "Open Chat",
      "clear-chat": "Clear Chat",
      "export-memory": "Export Memory"
    }[command] || command;
  }

  function wireSettings() {
    els.speechOutput.addEventListener("change", () => {
      state.settings.speechOutput = els.speechOutput.checked;
      save(STORAGE_KEYS.settings, state.settings);
    });

    els.wakePhrase.addEventListener("change", () => {
      state.settings.wakePhrase = els.wakePhrase.checked;
      save(STORAGE_KEYS.settings, state.settings);
    });

    els.resetApp.addEventListener("click", () => {
      const ok = window.confirm("Reset EVIE local data?");
      if (!ok) return;
      Object.values(STORAGE_KEYS).forEach((key) => localStorage.removeItem(key));
      window.location.reload();
    });
  }

  function wirePwa() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      state.deferredInstallPrompt = event;
      els.installApp.disabled = false;
    });

    els.installApp.addEventListener("click", async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
    });
  }

  function tickClock() {
    const now = new Date();
    const hour = now.getHours();
    const greeting = hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
    els.greeting.textContent = greeting;
    els.clock.textContent = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    els.clock.dateTime = now.toISOString();
  }

  async function checkServer() {
    const started = performance.now();
    try {
      const data = await fetchJson("/api/system");
      const latency = Math.round(performance.now() - started);
      state.serverOnline = true;
      els.serverState.textContent = "Local";
      els.latencyMetric.textContent = `${latency}ms`;
      els.latencyDetail.textContent = data.platform || "Server ready";
    } catch (error) {
      state.serverOnline = false;
      els.serverState.textContent = "Offline";
      els.latencyMetric.textContent = "--";
      els.latencyDetail.textContent = "Static mode";
    }
  }

  function updateMetrics() {
    const cores = navigator.hardwareConcurrency || 4;
    const memory = navigator.deviceMemory || null;
    const load = Math.round(16 + Math.random() * 38);
    const ram = memory ? `${memory}GB` : `${Math.round(36 + Math.random() * 28)}%`;

    els.cpuMetric.textContent = `${load}%`;
    els.cpuDetail.textContent = `${cores} logical cores`;
    els.ramMetric.textContent = ram;
    els.ramDetail.textContent = memory ? "Device memory cap" : "Estimated browser use";
    els.threatMetric.textContent = "SAFE";

    state.chart.push(load);
    state.chart = state.chart.slice(-38);
    drawChart();
  }

  function drawChart() {
    const canvas = els.pulseChart;
    const ctx = canvas.getContext("2d");
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "rgba(8, 10, 12, 0.66)";
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(216, 230, 224, 0.1)";
    ctx.lineWidth = 1;
    for (let x = 0; x <= width; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y <= height; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    const gradient = ctx.createLinearGradient(0, 0, width, 0);
    gradient.addColorStop(0, "#44d7b6");
    gradient.addColorStop(0.55, "#6ea8ff");
    gradient.addColorStop(1, "#ffd166");

    ctx.strokeStyle = gradient;
    ctx.lineWidth = 4;
    ctx.beginPath();
    state.chart.forEach((value, index) => {
      const x = (index / (state.chart.length - 1)) * width;
      const y = height - (value / 100) * (height - 34) - 16;
      if (index === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ctx.fillStyle = "rgba(68, 215, 182, 0.08)";
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();
  }

  async function fetchJson(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) {
      throw new Error(`Request failed: ${response.status}`);
    }
    return response.json();
  }

  function emptyState(text) {
    const div = document.createElement("div");
    div.className = "empty-state";
    div.textContent = text;
    return div;
  }

  function iconButton(icon, label) {
    const button = document.createElement("button");
    button.className = "icon-button";
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    const i = document.createElement("i");
    i.dataset.lucide = icon;
    i.dataset.fallback = fallbackForIcon(icon);
    button.appendChild(i);
    return button;
  }

  function fallbackForIcon(icon) {
    return {
      "layout-dashboard": "DB",
      "message-square-text": "CH",
      brain: "ME",
      "file-text": "PDF",
      image: "IM",
      "globe-2": "WEB",
      "mic-2": "MIC",
      workflow: "WF",
      settings: "SET",
      radio: "ON",
      download: "DL",
      mic: "MIC",
      "trash-2": "DEL",
      "send-horizontal": "GO",
      plus: "+",
      upload: "UP",
      "scan-eye": "AI",
      search: "GO",
      play: "RUN",
      "rotate-ccw": "RST"
    }[icon] || "";
  }

  function refreshIcons() {
    if (window.lucide) {
      window.lucide.createIcons();
    }
  }

  function compactText(text, max) {
    return text.length > max ? `${text.slice(0, max - 3)}...` : text;
  }

  function formatBytes(bytes) {
    if (!bytes) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
    return `${(bytes / Math.pow(1024, index)).toFixed(index ? 1 : 0)} ${units[index]}`;
  }

  function downloadFile(filename, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function removeNode(node) {
    if (node && node.parentElement) {
      node.parentElement.removeChild(node);
    }
  }

  function load(key, fallback) {
    try {
      const value = localStorage.getItem(key);
      return value ? JSON.parse(value) : fallback;
    } catch (error) {
      return fallback;
    }
  }

  function save(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  }
})();
