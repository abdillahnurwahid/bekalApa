// =============================================================================
// BekalApa — frontend logic
// - Chat sekarang berbentuk widget mengambang (launcher pojok kanan bawah)
// - Form 3-input (bahan/waktu/budget) ada di dalam widget, transisi ke chat feed
// - Parser: ubah response markdown AI (## / **) jadi kartu "kotak bekal"
//   dengan fallback ke teks biasa kalau format AI tidak konsisten.
// - Fitur: share kartu (html2canvas), riwayat lokal (localStorage), quick
//   reaction, teaser bubble sekali per sesi, navbar sticky w/ shadow-on-scroll.
// =============================================================================

(() => {
  "use strict";

  const HISTORY_KEY = "bekalapa_history";
  const TEASER_KEY = "bekalapa_teaser_shown";
  const MAX_HISTORY = 30;

  // ---------------------------------------------------------------------
  // State
  // ---------------------------------------------------------------------
  const conversation = [];
  let isSubmittingSetup = false;

  // ---------------------------------------------------------------------
  // DOM refs
  // ---------------------------------------------------------------------
  const topbar = document.getElementById("topbar");

  const chatLauncherWrap = document.getElementById("chat-launcher-wrap");
  const chatLauncher = document.getElementById("chat-launcher");
  const launcherPulse = chatLauncher.querySelector(".launcher-pulse");
  const iconChat = chatLauncher.querySelector(".icon-chat");
  const iconClose = chatLauncher.querySelector(".icon-close");

  const teaserBubble = document.getElementById("teaser-bubble");
  const teaserClose = document.getElementById("teaser-close");

  const chatWidget = document.getElementById("chat-widget");
  const widgetClose = document.getElementById("widget-close");
  const widgetSetup = document.getElementById("widget-setup");
  const widgetChat = document.getElementById("widget-chat");

  const heroCta = document.getElementById("hero-cta");

  const setupForm = document.getElementById("setup-form");
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input");
  const chatMessages = document.getElementById("chat-messages");
  const cardTemplate = document.getElementById("bekal-card-template");

  const historyToggle = document.getElementById("history-toggle");
  const historyClose = document.getElementById("history-close");
  const historyOverlay = document.getElementById("history-overlay");
  const historyDrawer = document.getElementById("history-drawer");
  const historyList = document.getElementById("history-list");
  const historyClearBtn = document.getElementById("history-clear");

  const fields = {
    bahan: document.getElementById("bahan"),
    waktu: document.getElementById("waktu"),
    budget: document.getElementById("budget"),
  };

  // =========================================================================
  // Helpers: escaping & lightweight markdown -> safe HTML (bold + line breaks)
  // =========================================================================
  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function inlineMdToHtml(str) {
    const escaped = escapeHtml(str);
    return escaped.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  function blockMdToHtml(str) {
    return inlineMdToHtml(str).replace(/\n/g, "<br>");
  }

  // =========================================================================
  // Toast
  // =========================================================================
  let toastTimer = null;
  function showToast(message) {
    let toast = document.getElementById("toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "toast";
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  // =========================================================================
  // Navbar: shadow + background begitu discroll
  // =========================================================================
  function updateTopbarOnScroll() {
    if (window.scrollY > 8) {
      topbar.classList.add("scrolled");
    } else {
      topbar.classList.remove("scrolled");
    }
  }
  window.addEventListener("scroll", updateTopbarOnScroll, { passive: true });
  updateTopbarOnScroll();

  // =========================================================================
  // Chat widget: buka/tutup
  // =========================================================================
  let widgetOpen = false;

  function openWidget() {
    widgetOpen = true;
    chatWidget.hidden = false;
    requestAnimationFrame(() => chatWidget.classList.add("open"));
    chatWidget.setAttribute("aria-hidden", "false");
    chatLauncher.setAttribute("aria-expanded", "true");
    iconChat.hidden = true;
    iconClose.hidden = false;
    hideTeaser();

    const focusTarget = widgetSetup.hidden ? chatInput : fields.bahan;
    setTimeout(() => focusTarget && focusTarget.focus(), 260);
  }

  function closeWidget() {
    widgetOpen = false;
    chatWidget.classList.remove("open");
    chatWidget.setAttribute("aria-hidden", "true");
    chatLauncher.setAttribute("aria-expanded", "false");
    iconChat.hidden = false;
    iconClose.hidden = true;
    setTimeout(() => {
      if (!widgetOpen) chatWidget.hidden = true;
    }, 220);
  }

  function toggleWidget() {
    if (widgetOpen) {
      closeWidget();
    } else {
      openWidget();
    }
  }

  chatLauncher.addEventListener("click", toggleWidget);
  widgetClose.addEventListener("click", closeWidget);
  heroCta.addEventListener("click", openWidget);

  // Klik di luar widget & launcher -> tutup widget (biar berasa "dismissible")
  document.addEventListener("click", (e) => {
    if (!widgetOpen) return;
    const clickedInsideWidget = chatWidget.contains(e.target);
    const clickedLauncher = chatLauncherWrap.contains(e.target);
    if (!clickedInsideWidget && !clickedLauncher) {
      closeWidget();
    }
  });

  // =========================================================================
  // Teaser bubble — muncul sekali per sesi, ngundang orang buat chat
  // =========================================================================
  function showTeaser() {
    if (widgetOpen) return;
    if (sessionStorage.getItem(TEASER_KEY)) return;
    sessionStorage.setItem(TEASER_KEY, "1");
    teaserBubble.hidden = false;
    launcherPulse.classList.add("pulsing");
  }

  function hideTeaser() {
    teaserBubble.hidden = true;
    launcherPulse.classList.remove("pulsing");
  }

  if (!sessionStorage.getItem(TEASER_KEY)) {
    const teaserTimer = setTimeout(showTeaser, 4000);
    const onFirstScroll = () => {
      clearTimeout(teaserTimer);
      showTeaser();
      window.removeEventListener("scroll", onFirstScroll);
    };
    window.addEventListener("scroll", onFirstScroll, { passive: true, once: true });
  }

  teaserClose.addEventListener("click", (e) => {
    e.stopPropagation();
    hideTeaser();
  });

  teaserBubble.querySelector("p").addEventListener("click", () => {
    openWidget();
  });

  // =========================================================================
  // Normalisasi input singkat (10rb -> Rp10.000, "20" -> "20 menit") biar
  // pesan yang dikirim ke AI lebih jelas formatnya, minim salah tafsir.
  // =========================================================================
  function normalizeBudget(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return trimmed;
    if (/rp/i.test(trimmed)) return trimmed; // udah ada "Rp", biarin apa adanya

    const shorthand = trimmed.match(/^(\d+(?:[.,]\d+)?)\s*(rb|ribu|rebu|k)\b/i);
    if (shorthand) {
      const num = parseFloat(shorthand[1].replace(",", "."));
      const rupiah = Math.round(num * 1000);
      return `Rp${rupiah.toLocaleString("id-ID")}`;
    }

    const plainNumber = trimmed.match(/^\d{3,}$/);
    if (plainNumber) {
      return `Rp${parseInt(trimmed, 10).toLocaleString("id-ID")}`;
    }

    return trimmed; // mis. "pas-pasan", "gratis" -> biarin apa adanya
  }

  function normalizeWaktu(raw) {
    const trimmed = raw.trim();
    if (!trimmed) return trimmed;
    if (/menit|jam|detik|\bmin\b/i.test(trimmed)) return trimmed;

    const plainNumber = trimmed.match(/^\d+$/);
    if (plainNumber) return `${trimmed} menit`;

    return trimmed;
  }

  // =========================================================================
  // Parser: markdown response AI -> struktur ide bekal
  // =========================================================================
  function splitIntoBlocks(text) {
    const firstHeadingIdx = text.indexOf("## ");
    if (firstHeadingIdx === -1) {
      return { intro: text.trim(), blocks: [] };
    }
    const intro = text.slice(0, firstHeadingIdx).trim();
    const rest = text.slice(firstHeadingIdx);
    const blocks = rest.split(/\n(?=##\s)/g);
    return { intro, blocks };
  }

  function extractListItems(raw, mode) {
    const lines = raw
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const items = [];
    for (const line of lines) {
      const match =
        mode === "bullet" ? line.match(/^-\s*(.+)/) : line.match(/^\d+\.\s*(.+)/);
      if (match) items.push(match[1].trim());
    }
    return items;
  }

  function parseBlock(block) {
    const titleMatch = block.match(/^##\s+(.+)/);
    const waktuMatch = block.match(/\*\*Waktu buat:\*\*\s*(.+)/i);
    const budgetMatch = block.match(/\*\*Estimasi budget:\*\*\s*(.+)/i);
    const bahanMatch = block.match(
      /\*\*Bahan:\*\*([\s\S]*?)(?=\*\*Cara buat:\*\*|\*\*Tips:\*\*|$)/i
    );
    const caraMatch = block.match(/\*\*Cara buat:\*\*([\s\S]*?)(?=\*\*Tips:\*\*|$)/i);
    const tipsMatch = block.match(/\*\*Tips:\*\*([\s\S]*)$/i);

    const title = titleMatch ? titleMatch[1].trim() : "";
    const bahan = bahanMatch ? extractListItems(bahanMatch[1], "bullet") : [];
    const cara = caraMatch ? extractListItems(caraMatch[1], "numbered") : [];
    const tips = tipsMatch ? tipsMatch[1].trim() : "";

    if (!title || bahan.length === 0 || cara.length === 0) return null;

    return {
      title,
      waktu: waktuMatch ? waktuMatch[1].trim() : "",
      budget: budgetMatch ? budgetMatch[1].trim() : "",
      bahan,
      cara,
      tips,
    };
  }

  // =========================================================================
  // Riwayat lokal (localStorage)
  // =========================================================================
  function loadHistory() {
    try {
      const raw = localStorage.getItem(HISTORY_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  function saveHistoryList(list) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
    } catch {
      // localStorage penuh / tidak tersedia -> diamkan, jangan bikin app crash.
    }
  }

  function addToHistory(idea) {
    const list = loadHistory();
    list.unshift({ ...idea, savedAt: Date.now() });
    saveHistoryList(list.slice(0, MAX_HISTORY));
  }

  function removeHistoryAt(index) {
    const list = loadHistory();
    list.splice(index, 1);
    saveHistoryList(list);
  }

  function clearAllHistory() {
    saveHistoryList([]);
  }

  function formatRelativeDate(ts) {
    const diffMin = Math.floor((Date.now() - ts) / 60000);
    if (diffMin < 1) return "Baru aja";
    if (diffMin < 60) return `${diffMin} menit lalu`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr} jam lalu`;
    const diffDay = Math.floor(diffHr / 24);
    return `${diffDay} hari lalu`;
  }

  function renderHistoryList() {
    const list = loadHistory();
    historyList.innerHTML = "";

    if (list.length === 0) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "Belum ada resep di riwayat kamu. Coba cari ide bekal dulu, ya.";
      historyList.appendChild(empty);
      return;
    }

    list.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = "history-item";

      const mainBtn = document.createElement("button");
      mainBtn.type = "button";
      mainBtn.className = "history-item-main";

      const titleEl = document.createElement("span");
      titleEl.className = "history-item-title";
      titleEl.textContent = item.title;

      const metaEl = document.createElement("span");
      metaEl.className = "history-item-meta";
      metaEl.textContent = [item.waktu, item.budget, formatRelativeDate(item.savedAt)]
        .filter(Boolean)
        .join(" · ");

      mainBtn.appendChild(titleEl);
      mainBtn.appendChild(metaEl);
      mainBtn.addEventListener("click", () => showHistoryDetail(item));

      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "history-item-delete";
      deleteBtn.setAttribute("aria-label", "Hapus dari riwayat");
      deleteBtn.textContent = "\u00d7";
      deleteBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        removeHistoryAt(index);
        renderHistoryList();
      });

      row.appendChild(mainBtn);
      row.appendChild(deleteBtn);
      historyList.appendChild(row);
    });
  }

  function showHistoryDetail(idea) {
    historyList.innerHTML = "";

    const backBtn = document.createElement("button");
    backBtn.type = "button";
    backBtn.className = "history-back";
    backBtn.textContent = "\u2190 Kembali ke daftar";
    backBtn.addEventListener("click", renderHistoryList);

    historyList.appendChild(backBtn);
    historyList.appendChild(buildBekalCard(idea));
  }

  function openHistoryDrawer() {
    renderHistoryList();
    historyDrawer.hidden = false;
    historyOverlay.hidden = false;
    requestAnimationFrame(() => {
      historyDrawer.classList.add("open");
      historyOverlay.classList.add("open");
    });
    historyToggle.setAttribute("aria-expanded", "true");
  }

  function closeHistoryDrawer() {
    historyDrawer.classList.remove("open");
    historyOverlay.classList.remove("open");
    historyToggle.setAttribute("aria-expanded", "false");
    setTimeout(() => {
      historyDrawer.hidden = true;
      historyOverlay.hidden = true;
    }, 260);
  }

  historyToggle.addEventListener("click", (e) => {
    e.stopPropagation();
    openHistoryDrawer();
  });
  historyClose.addEventListener("click", closeHistoryDrawer);
  historyOverlay.addEventListener("click", closeHistoryDrawer);

  let clearArmed = false;
  historyClearBtn.addEventListener("click", () => {
    if (!clearArmed) {
      clearArmed = true;
      historyClearBtn.textContent = "Yakin? Klik sekali lagi";
      setTimeout(() => {
        clearArmed = false;
        historyClearBtn.textContent = "Hapus semua riwayat";
      }, 3000);
      return;
    }
    clearAllHistory();
    renderHistoryList();
    clearArmed = false;
    historyClearBtn.textContent = "Hapus semua riwayat";
    showToast("Riwayat resep sudah dihapus.");
  });

  // =========================================================================
  // Share kartu bekal (html2canvas -> download / native share sheet)
  // =========================================================================
  function slugify(text) {
    return (
      text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "")
        .slice(0, 40) || "resep"
    );
  }

  function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function handleShareCard(articleEl, shareBtn, title) {
    if (typeof html2canvas !== "function") {
      showToast("Fitur share lagi gak bisa dipakai, coba lagi nanti ya.");
      return;
    }

    const hideWhileCapture = articleEl.querySelectorAll(".share-btn, .bekal-reactions");
    hideWhileCapture.forEach((el) => (el.style.visibility = "hidden"));
    shareBtn.disabled = true;

    try {
      const canvas = await html2canvas(articleEl, {
        backgroundColor: "#ffffff",
        scale: 2,
      });

      canvas.toBlob(async (blob) => {
        hideWhileCapture.forEach((el) => (el.style.visibility = ""));
        shareBtn.disabled = false;

        if (!blob) {
          showToast("Gagal bikin gambar kartu. Coba lagi ya.");
          return;
        }

        const fileName = `bekalapa-${slugify(title)}.png`;

        if (navigator.canShare) {
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            try {
              await navigator.share({
                files: [file],
                title: title,
                text: "Ide bekal dari BekalApa",
              });
              return;
            } catch (shareErr) {
              if (shareErr && shareErr.name === "AbortError") return;
            }
          }
        }

        downloadBlob(blob, fileName);
        showToast("Gambar kartu bekal sudah kedownload!");
      }, "image/png");
    } catch (err) {
      hideWhileCapture.forEach((el) => (el.style.visibility = ""));
      shareBtn.disabled = false;
      showToast("Gagal bikin gambar kartu. Coba lagi ya.");
    }
  }

  // =========================================================================
  // Render: kartu bekal box
  // =========================================================================
  function buildBekalCard(idea) {
    const fragment = cardTemplate.content.cloneNode(true);
    const article = fragment.querySelector(".bekal-box");

    article.querySelector(".bekal-title").textContent = idea.title;

    const timeBadge = article.querySelector(".badge-time");
    const budgetBadge = article.querySelector(".badge-budget");

    if (idea.waktu) {
      article.querySelector(".badge-time-text").textContent = idea.waktu;
    } else {
      timeBadge.remove();
    }

    if (idea.budget) {
      article.querySelector(".badge-budget-text").textContent = idea.budget;
    } else {
      budgetBadge.remove();
    }

    const bahanList = article.querySelector(".bahan-list");
    idea.bahan.forEach((item) => {
      const li = document.createElement("li");
      li.innerHTML = inlineMdToHtml(item);
      bahanList.appendChild(li);
    });

    const caraList = article.querySelector(".cara-list");
    idea.cara.forEach((item) => {
      const li = document.createElement("li");
      li.innerHTML = inlineMdToHtml(item);
      caraList.appendChild(li);
    });

    const tipsEl = article.querySelector(".bekal-tips");
    if (idea.tips) {
      article.querySelector(".tips-text").innerHTML = inlineMdToHtml(idea.tips);
      tipsEl.hidden = false;
    } else {
      tipsEl.remove();
    }

    const reactionBtns = article.querySelectorAll(".reaction-btn");
    reactionBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const alreadyActive = btn.classList.contains("active");
        reactionBtns.forEach((b) => b.classList.remove("active"));
        if (!alreadyActive) btn.classList.add("active");
      });
    });

    const shareBtn = article.querySelector(".share-btn");
    shareBtn.addEventListener("click", () => handleShareCard(article, shareBtn, idea.title));

    return article;
  }

  // =========================================================================
  // Render: message rows
  // =========================================================================
  function scrollChatToBottom() {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }

  function appendUserMessage(text) {
    const row = document.createElement("div");
    row.className = "msg-row user";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";
    bubble.innerHTML = blockMdToHtml(text);

    row.appendChild(bubble);
    chatMessages.appendChild(row);
    scrollChatToBottom();
  }

  function appendPlainModelMessage(text, isError = false) {
    const row = document.createElement("div");
    row.className = "msg-row model" + (isError ? " is-error" : "");

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble plain";
    bubble.innerHTML = blockMdToHtml(text);

    row.appendChild(bubble);
    chatMessages.appendChild(row);
    scrollChatToBottom();
  }

  function appendModelResponse(rawText) {
    const { intro, blocks } = splitIntoBlocks(rawText);
    const ideas = blocks.map(parseBlock).filter(Boolean);

    if (ideas.length === 0) {
      appendPlainModelMessage(rawText.trim());
      return;
    }

    if (intro) {
      appendPlainModelMessage(intro);
    }

    const row = document.createElement("div");
    row.className = "msg-row model is-card";

    const bubble = document.createElement("div");
    bubble.className = "msg-bubble";

    const group = document.createElement("div");
    group.className = "msg-group";

    ideas.forEach((idea) => {
      group.appendChild(buildBekalCard(idea));
      addToHistory(idea);
    });

    bubble.appendChild(group);
    row.appendChild(bubble);
    chatMessages.appendChild(row);
    scrollChatToBottom();
  }

  function appendLoadingRow() {
    const row = document.createElement("div");
    row.className = "msg-row model loading";
    row.innerHTML = `
      <div class="msg-bubble">
        <span>Lagi nyari ide bekal yang pas...</span>
        <span class="loading-dots"><span></span><span></span><span></span></span>
      </div>
    `;
    chatMessages.appendChild(row);
    scrollChatToBottom();
    return row;
  }

  // =========================================================================
  // API call
  // =========================================================================
  async function sendConversationToAPI() {
    const loadingRow = appendLoadingRow();
    setChatInputsDisabled(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ conversation }),
      });

      const data = await res.json().catch(() => null);

      loadingRow.remove();

      if (!res.ok || !data || !data.result) {
        const message =
          (data && data.error) ||
          "Waduh, ada gangguan pas ngambil ide bekal. Coba kirim ulang pesan kamu ya.";
        appendPlainModelMessage(message, true);
        return;
      }

      conversation.push({ role: "model", text: data.result });
      appendModelResponse(data.result);
    } catch (err) {
      loadingRow.remove();
      appendPlainModelMessage(
        "Koneksi ke server lagi bermasalah. Cek internet kamu, terus coba lagi ya.",
        true
      );
    } finally {
      setChatInputsDisabled(false);
      chatInput.focus();
    }
  }

  function setChatInputsDisabled(disabled) {
    chatInput.disabled = disabled;
    chatForm.querySelector(".btn-send").disabled = disabled;
  }

  // =========================================================================
  // Setup form (di dalam widget) -> transisi ke chat feed
  // Dilindungi dari double-submit: tombol langsung disable + guard flag.
  // =========================================================================
  function validateSetupForm() {
    let isValid = true;
    Object.entries(fields).forEach(([key, input]) => {
      const fieldWrapper = input.closest(".field");
      if (!input.value.trim()) {
        fieldWrapper.classList.add("has-error");
        isValid = false;
      } else {
        fieldWrapper.classList.remove("has-error");
      }
    });
    return isValid;
  }

  setupForm.addEventListener("submit", (e) => {
    e.preventDefault();

    if (isSubmittingSetup) return; // cegah double-submit
    if (!validateSetupForm()) {
      const firstInvalid = setupForm.querySelector(".field.has-error input");
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    isSubmittingSetup = true;
    const submitBtn = setupForm.querySelector(".btn-primary");
    submitBtn.disabled = true;
    submitBtn.querySelector("span").textContent = "Lagi diproses...";

    const bahan = fields.bahan.value.trim();
    const waktu = normalizeWaktu(fields.waktu.value);
    const budget = normalizeBudget(fields.budget.value);

    const initialMessage =
      `Bahan yang ada: ${bahan}. ` +
      `Waktu yang tersedia: ${waktu}. ` +
      `Budget: ${budget}.`;

    widgetSetup.hidden = true;
    widgetChat.hidden = false;

    conversation.push({ role: "user", text: initialMessage });
    appendUserMessage(initialMessage);
    sendConversationToAPI();
  });

  Object.values(fields).forEach((input) => {
    input.addEventListener("input", () => {
      input.closest(".field").classList.remove("has-error");
    });
  });

  // =========================================================================
  // Chat follow-up form
  // =========================================================================
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const text = chatInput.value.trim();
    if (!text) return;

    conversation.push({ role: "user", text });
    appendUserMessage(text);
    chatInput.value = "";

    sendConversationToAPI();
  });
})();