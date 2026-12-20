"use strict";

/* =========================================================
   ISAII INTELLIGENCE - COMPLETE FRONTEND
========================================================= */

const API_BASE_URL = "http://127.0.0.1:8000";
const MAX_MESSAGE_LENGTH = 1000;
const MAX_DOCUMENT_SIZE = 20 * 1024 * 1024;
const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt"];

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

/* CHAT */

const chatInput = $("#chatInput");
const sendBtn = $("#sendBtn");
const charCount = $("#charCount");
const welcomeScreen = $("#welcomeScreen");
const messagesContainer = $("#messagesContainer");
const messagesList = $("#messagesList");
const historyList = $("#historyList");
const newChatBtn = $("#newChat");

/* NAVIGATION */

const sidebar = $("#sidebar");
const menuToggle = $("#menuToggle");
const closeSidebar = $("#closeSidebar");
const mobileOverlay = $("#mobileOverlay");
const navItems = $$(".nav-item");

const chatPage = $("#chatPage");
const knowledgePage = $("#knowledgePage");
const sourcesPage = $("#sourcesPage");

/* CRAWLER */

const crawlForm = $("#crawlForm");
const websiteUrl = $("#websiteUrl");
const maxPages = $("#maxPages");
const crawlBtn = $("#crawlBtn");
const crawlStatus = $("#crawlStatus");
const totalWebsites = $("#totalWebsites");
const totalPages = $("#totalPages");
const totalChunks = $("#totalChunks");
const crawledPages = $("#crawledPages");

/* REINDEX */

const reindexBtn = $("#reindexBtn");
const reindexStatus = $("#reindexStatus");

/* DOCUMENT UPLOAD */

const documentFileInput = $("#documentFileInput");
const documentDropzone = $("#documentDropzone");
const selectedDocument = $("#selectedDocument");
const uploadDocumentBtn = $("#uploadDocumentBtn");
const documentUploadStatus = $("#documentUploadStatus");
const uploadedDocumentsList = $("#uploadedDocumentsList");
const recentUploadCount = $("#recentUploadCount");

/* CHUNK EXPLORER */

const chunkFileInput = $("#chunkFileInput");
const chunkDropzone = $("#chunkDropzone");
const chunkSelectedFile = $("#chunkSelectedFile");
const chunkFileName = $("#chunkFileName");
const chunkFileSize = $("#chunkFileSize");
const removeChunkFileBtn = $("#removeChunkFile");
const generateChunksBtn = $("#generateChunksBtn");
const chunkPreviewStatus = $("#chunkPreviewStatus");
const chunkResults = $("#chunkResults");
const chunkResultDocument = $("#chunkResultDocument");

const chunkTotalCount = $("#chunkTotalCount");
const chunkTotalTokens = $("#chunkTotalTokens");
const chunkAverageTokens = $("#chunkAverageTokens");

const chunkDetailFileName = $("#chunkDetailFileName");
const chunkDetailFileType = $("#chunkDetailFileType");
const chunkDetailFileSize = $("#chunkDetailFileSize");
const chunkDetailFileId = $("#chunkDetailFileId");

const chunkCountLabel = $("#chunkCountLabel");
const chunkCardsContainer = $("#chunkCardsContainer");
const chunkInspector = $("#chunkInspector");

const inspectorChunkIndex = $("#inspectorChunkIndex");
const inspectorTokenCount = $("#inspectorTokenCount");
const inspectorPageNumber = $("#inspectorPageNumber");
const inspectorChunkContent = $("#inspectorChunkContent");
const copyChunkContentBtn = $("#copyChunkContent");

/* APPLICATION STATE */

let isLoading = false;
let isCrawling = false;
let isReindexing = false;
let isUploadingDocument = false;
let isGeneratingChunks = false;

let conversations = [];
let currentConversationId = null;

let selectedUploadFile = null;
let selectedChunkFile = null;

let recentDocumentUploads = [];
let currentChunks = [];
let selectedChunkIndex = null;

let crawlStats = {
  websites: 0,
  pages: 0,
  chunks: 0,
};

let crawledPageHistory = [];

/* =========================================================
   API AND UTILITIES
========================================================= */

async function apiRequest(endpoint, options = {}) {
  const headers = { ...(options.headers || {}) };

  // Do not set Content-Type for FormData.
  // Browser must generate the multipart boundary.
  if (
    options.body &&
    !(options.body instanceof FormData) &&
    !headers["Content-Type"]
  ) {
    headers["Content-Type"] = "application/json";
  }

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  const contentType = response.headers.get("content-type") || "";

  const data = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    const message =
      typeof data === "object" && data !== null
        ? data.detail || data.message
        : data;

    throw new Error(message || `HTTP ${response.status}`);
  }

  return data;
}

function createId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function getTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function errorText(error) {
  return error?.message || "Something went wrong.";
}

function refreshIcons() {
  window.lucide?.createIcons?.();
}

function formatFileSize(bytes) {
  const size = Number(bytes) || 0;

  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;

  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(file) {
  return file.name.slice(file.name.lastIndexOf(".")).toLowerCase();
}

function validateDocument(file) {
  if (!file) throw new Error("Please select a document.");

  if (!ALLOWED_EXTENSIONS.includes(getFileExtension(file))) {
    throw new Error("Only PDF, DOCX and TXT files are supported.");
  }

  if (file.size === 0) throw new Error("The selected file is empty.");

  if (file.size > MAX_DOCUMENT_SIZE) {
    throw new Error("Maximum file size is 20 MB.");
  }

  return true;
}

function showStatus(element, message, type = "") {
  if (!element) return;

  element.textContent = message;
  element.className = "crawl-status";
  element.classList.remove("hidden");

  if (type) element.classList.add(type);
}

function hideStatus(element) {
  element?.classList.add("hidden");
}

/* =========================================================
   CONVERSATIONS
========================================================= */

function createConversation() {
  const conversation = {
    id: createId(),
    title: "New conversation",
    messages: [],
    createdAt: new Date(),
  };

  conversations.unshift(conversation);
  currentConversationId = conversation.id;

  renderHistory();

  return conversation;
}

function currentConversation() {
  return conversations.find((item) => item.id === currentConversationId);
}

function renderHistory() {
  if (!historyList) return;

  historyList.replaceChildren();

  if (!conversations.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "Your conversations will appear here.";
    historyList.appendChild(empty);
    return;
  }

  conversations.forEach((conversation) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "history-item";
    button.textContent = conversation.title;

    button.addEventListener("click", () => {
      if (!isLoading) openConversation(conversation.id);
    });

    historyList.appendChild(button);
  });
}

function openConversation(id) {
  const conversation = conversations.find((item) => item.id === id);
  if (!conversation) return;

  currentConversationId = id;
  messagesList?.replaceChildren();

  welcomeScreen?.classList.add("hidden");
  messagesContainer?.classList.remove("hidden");

  conversation.messages.forEach((message) => {
    addMessage(
      message.role,
      message.content,
      message.sources || [],
      false,
      message.time,
      message.trace || null,
    );
  });

  renderHistory();
  showPage("chat");
}

function startNewConversation() {
  if (isLoading) return;

  messagesList?.replaceChildren();
  messagesContainer?.classList.add("hidden");
  welcomeScreen?.classList.remove("hidden");

  currentConversationId = null;
  createConversation();

  if (chatInput) {
    chatInput.value = "";
    updateCharacterCount();
    chatInput.focus();
  }

  showPage("chat");
}

/* =========================================================
   MARKDOWN AND SOURCE LINKS
========================================================= */

function getSourceUrl(source) {
  const raw =
    typeof source === "string"
      ? source
      : source?.url || source?.source_url || source?.source || "";

  try {
    const url = new URL(raw);
    return ["http:", "https:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function appendInlineMarkdown(parent, text, sources = []) {
  const pattern =
    /(\[Source\s+(\d+)\]|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*(.+?)\*\*|__(.+?)__|`([^`]+)`|\*(.+?)\*|_(.+?)_)/g;

  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parent.appendChild(
        document.createTextNode(text.slice(lastIndex, match.index)),
      );
    }

    if (match[2]) {
      const index = Number(match[2]) - 1;
      const url = sources[index] ? getSourceUrl(sources[index]) : "";

      if (url) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = `[Source ${index + 1}]`;
        parent.appendChild(link);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
    } else if (match[3] && match[4]) {
      const url = getSourceUrl(match[4]);

      if (url) {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.textContent = match[3];
        parent.appendChild(link);
      } else {
        parent.appendChild(document.createTextNode(match[0]));
      }
    } else if (match[5] || match[6]) {
      const strong = document.createElement("strong");
      strong.textContent = match[5] || match[6];
      parent.appendChild(strong);
    } else if (match[7]) {
      const code = document.createElement("code");
      code.textContent = match[7];
      parent.appendChild(code);
    } else if (match[8] || match[9]) {
      const italic = document.createElement("em");
      italic.textContent = match[8] || match[9];
      parent.appendChild(italic);
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parent.appendChild(document.createTextNode(text.slice(lastIndex)));
  }
}

function renderMarkdown(target, markdown, sources = []) {
  target.replaceChildren();

  const lines = String(markdown ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n");

  let paragraph = [];
  let list = null;
  let listType = null;
  let inCode = false;
  let codeLines = [];

  function flushParagraph() {
    if (!paragraph.length) return;

    const p = document.createElement("p");
    appendInlineMarkdown(p, paragraph.join(" "), sources);
    target.appendChild(p);
    paragraph = [];
  }

  function flushCode() {
    const pre = document.createElement("pre");
    const code = document.createElement("code");

    code.textContent = codeLines.join("\n");
    pre.appendChild(code);
    target.appendChild(pre);
    codeLines = [];
  }

  function closeList() {
    list = null;
    listType = null;
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (line.startsWith("```")) {
      flushParagraph();
      closeList();

      if (inCode) {
        flushCode();
        inCode = false;
      } else {
        inCode = true;
      }

      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    if (!line) {
      flushParagraph();
      closeList();
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);

    if (heading) {
      flushParagraph();
      closeList();

      const element = document.createElement(
        `h${Math.min(heading[1].length, 4)}`,
      );

      appendInlineMarkdown(element, heading[2], sources);
      target.appendChild(element);
      continue;
    }

    const unordered = line.match(/^[-*+]\s+(.+)$/);
    const ordered = line.match(/^\d+[.)]\s+(.+)$/);

    if (unordered || ordered) {
      flushParagraph();

      const type = unordered ? "ul" : "ol";

      if (!list || listType !== type) {
        closeList();
        list = document.createElement(type);
        listType = type;
        target.appendChild(list);
      }

      const li = document.createElement("li");

      appendInlineMarkdown(li, unordered ? unordered[1] : ordered[1], sources);

      list.appendChild(li);
      continue;
    }

    closeList();
    paragraph.push(line);
  }

  flushParagraph();

  if (inCode && codeLines.length) flushCode();

  if (!target.childNodes.length) {
    target.textContent = String(markdown ?? "");
  }
}
/* =========================================================
   RAG TRACE DISPLAY
========================================================= */

function addTraceStyles() {
  if ($("#ragTraceStyles")) return;

  const style = document.createElement("style");
  style.id = "ragTraceStyles";

  style.textContent = `
    .rag-trace{margin-top:12px;border:1px solid var(--border-color,#30343b);border-radius:10px;padding:10px 12px;font-size:12px}
    .rag-trace summary{cursor:pointer;font-weight:600}
    .rag-trace-content{display:grid;gap:7px;margin-top:10px}
    .rag-trace-stage{display:flex;justify-content:space-between;gap:12px;padding:8px;border:1px solid var(--border-color,#30343b);border-radius:7px}
    .rag-trace-stage span{opacity:.7;text-align:right}
    .rag-trace-content p{margin:4px 0;opacity:.75}
  `;

  document.head.appendChild(style);
}

function renderPipelineTrace(trace) {
  if (!trace || typeof trace !== "object") return null;

  addTraceStyles();

  const panel = document.createElement("details");
  panel.className = "rag-trace";

  const summary = document.createElement("summary");
  summary.textContent =
    `RAG Pipeline Trace · ${trace.total_duration_ms ?? "—"} ms`;

  panel.appendChild(summary);

  const content = document.createElement("div");
  content.className = "rag-trace-content";

  const stages = Array.isArray(trace.stages) ? trace.stages : [];

  if (!stages.length) {
    const note = document.createElement("p");
    note.textContent = "No stage details returned by backend.";
    content.appendChild(note);
  }

  stages.forEach((stage) => {
    const row = document.createElement("div");
    row.className = "rag-trace-stage";

    const name = document.createElement("strong");
    name.textContent = String(stage.name || "Stage").replaceAll("_", " ");

    const status = document.createElement("span");
    status.textContent =
      `${stage.status || "unknown"} · ${stage.duration_ms ?? "—"} ms`;

    row.append(name, status);
    content.appendChild(row);
  });

  const retrieval = trace.retrieval || {};
  const metrics = document.createElement("p");

  metrics.textContent =
    `Candidates: ${retrieval.candidate_count ?? "—"} | ` +
    `Accepted: ${retrieval.accepted_count ?? "—"}`;

  content.appendChild(metrics);
  panel.appendChild(content);

  return panel;
}

/* =========================================================
   MESSAGE RENDERING
========================================================= */

function addMessage(
  role,
  content,
  sources = [],
  save = true,
  timestamp = null,
  trace = null,
) {
  if (!messagesList) return;

  welcomeScreen?.classList.add("hidden");
  messagesContainer?.classList.remove("hidden");

  const message = document.createElement("div");
  message.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "U" : "AI";

  const body = document.createElement("div");
  body.className = "message-body";

  const bubble = document.createElement("div");
  bubble.className = "message-content";

  if (role === "assistant") {
    renderMarkdown(bubble, content, sources);
  } else {
    bubble.textContent = String(content ?? "");
  }

  body.appendChild(bubble);

  if (role === "assistant" && trace) {
    const tracePanel = renderPipelineTrace(trace);
    if (tracePanel) body.appendChild(tracePanel);
  }

  if (role === "assistant" && Array.isArray(sources)) {
    const sourceBox = document.createElement("div");
    sourceBox.className = "message-sources";

    sources.forEach((source, index) => {
      const url = getSourceUrl(source);
      if (!url) return;

      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.className = "source-link";

      const title =
        typeof source === "object"
          ? source.title || source.page_title || new URL(url).hostname
          : new URL(url).hostname;

      link.textContent = `${index + 1}. ${title}`;
      sourceBox.appendChild(link);
    });

    if (sourceBox.children.length) {
      const heading = document.createElement("h4");
      heading.textContent = "Sources";
      sourceBox.prepend(heading);
      body.appendChild(sourceBox);
    }
  }

  const time = document.createElement("div");
  time.className = "message-time";
  time.textContent = timestamp || getTime();

  body.appendChild(time);
  message.append(avatar, body);
  messagesList.appendChild(message);

  if (save) {
    const conversation = currentConversation();

    if (conversation) {
      conversation.messages.push({
        role,
        content: String(content ?? ""),
        sources,
        trace: role === "assistant" ? trace : null,
        time: time.textContent,
      });

      if (
        role === "user" &&
        conversation.title === "New conversation"
      ) {
        conversation.title =
          content.length > 35
            ? content.slice(0, 35) + "..."
            : content;

        renderHistory();
      }
    }
  }

  if (messagesContainer) {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }

  return message;
}

/* =========================================================
   TYPING INDICATOR
========================================================= */

function showTyping() {
  removeTyping();

  if (!messagesList) return;

  const wrapper = document.createElement("div");
  wrapper.id = "typingIndicator";
  wrapper.className = "message assistant";

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "AI";

  const bubble = document.createElement("div");
  bubble.className = "message-content";
  bubble.textContent = "Thinking...";

  wrapper.append(avatar, bubble);
  messagesList.appendChild(wrapper);

  if (messagesContainer) {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
  }
}

function removeTyping() {
  $("#typingIndicator")?.remove();
}

/* =========================================================
   CHAT INPUT AND SEND
========================================================= */

function updateCharacterCount() {
  if (!chatInput) return;

  if (charCount) {
    charCount.textContent =
      `${chatInput.value.length} / ${MAX_MESSAGE_LENGTH}`;
  }

  updateSendButton();
}

function updateSendButton() {
  if (!sendBtn || !chatInput) return;

  sendBtn.disabled =
    isLoading || chatInput.value.trim().length === 0;
}

async function sendMessage() {
  if (!chatInput || isLoading) return;

  const question = chatInput.value.trim();

  if (!question) return;

  if (question.length > MAX_MESSAGE_LENGTH) {
    alert("Maximum 1000 characters allowed.");
    return;
  }

  if (!currentConversationId) createConversation();

  isLoading = true;

  chatInput.value = "";
  updateCharacterCount();

  addMessage("user", question);
  showTyping();
  updateSendButton();

  try {
    const data = await apiRequest("/chat", {
      method: "POST",
      body: JSON.stringify({ question }),
    });

    removeTyping();

    const answer =
      typeof data === "string"
        ? data
        : data.answer || data.response || "No response received from AI.";

    const sources = Array.isArray(data.sources) ? data.sources : [];
    const trace =
      data && typeof data.trace === "object" ? data.trace : null;

    addMessage("assistant", answer, sources, true, null, trace);
  } catch (error) {
    removeTyping();

    addMessage(
      "assistant",
      `Unable to connect to AI backend.\n\n${errorText(error)}`,
    );

    console.error("Chat API error:", error);
  } finally {
    isLoading = false;
    updateSendButton();
    chatInput.focus();
  }
}

/* CHAT EVENTS */

chatInput?.addEventListener("input", () => {
  if (chatInput.value.length > MAX_MESSAGE_LENGTH) {
    chatInput.value = chatInput.value.slice(0, MAX_MESSAGE_LENGTH);
  }

  updateCharacterCount();

  chatInput.style.height = "auto";
  chatInput.style.height =
    Math.min(chatInput.scrollHeight, 140) + "px";
});

chatInput?.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    sendMessage();
  }
});

sendBtn?.addEventListener("click", sendMessage);
newChatBtn?.addEventListener("click", startNewConversation);

$$(".suggestion-card").forEach((card) => {
  card.addEventListener("click", () => {
    if (!chatInput || isLoading) return;

    chatInput.value = card.dataset.question || "";
    updateCharacterCount();
    sendMessage();
  });
});

/* =========================================================
   NAVIGATION
========================================================= */

const pageTitles = {
  chat: "AI Assistant",
  knowledge: "Knowledge Base",
  sources: "Website Sources",
};

function showPage(pageName) {
  const pages = {
    chat: chatPage,
    knowledge: knowledgePage,
    sources: sourcesPage,
  };

  if (!pages[pageName]) return;

  Object.entries(pages).forEach(([name, element]) => {
    element?.classList.toggle("hidden", name !== pageName);
  });

  navItems.forEach((item) => {
    item.classList.toggle("active", item.dataset.page === pageName);
  });

  const breadcrumb = $(".breadcrumb strong");

  if (breadcrumb) {
    breadcrumb.textContent = pageTitles[pageName];
  }

  closeMobileSidebar();
  refreshIcons();
}

navItems.forEach((item) => {
  item.addEventListener("click", () => {
    showPage(item.dataset.page);
  });
});

/* MOBILE SIDEBAR */

function openMobileSidebar() {
  sidebar?.classList.add("open");
  mobileOverlay?.classList.add("show");
}

function closeMobileSidebar() {
  sidebar?.classList.remove("open");
  mobileOverlay?.classList.remove("show");
}

menuToggle?.addEventListener("click", openMobileSidebar);
closeSidebar?.addEventListener("click", closeMobileSidebar);
mobileOverlay?.addEventListener("click", closeMobileSidebar);

/* =========================================================
   WEBSITE CRAWLER
========================================================= */

function setCrawlStatus(message, type = "") {
  showStatus(crawlStatus, message, type);
}

function updateCrawlStats() {
  if (totalWebsites) totalWebsites.textContent = crawlStats.websites;
  if (totalPages) totalPages.textContent = crawlStats.pages;
  if (totalChunks) totalChunks.textContent = crawlStats.chunks;
}

function renderCrawledPages() {
  if (!crawledPages) return;

  crawledPages.replaceChildren();

  if (!crawledPageHistory.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "No website pages indexed yet.";
    crawledPages.appendChild(empty);
    return;
  }

  crawledPageHistory.forEach((page) => {
    const item = document.createElement("div");
    item.className = "crawled-page-item";

    const info = document.createElement("div");
    info.className = "crawled-page-info";

    const title = document.createElement("h4");
    title.textContent = page.title || "Website page";

    const url = document.createElement("p");
    url.textContent = page.url || "";

    const status = document.createElement("span");
    status.textContent = "INDEXED";

    info.append(title, url);
    item.append(info, status);
    crawledPages.appendChild(item);
  });
}

async function crawlWebsite(event) {
  event?.preventDefault();

  if (isCrawling || !websiteUrl || !crawlBtn) return;

  const url = websiteUrl.value.trim();
  const limit = Number(maxPages?.value || 30);

  let parsed;

  try {
    parsed = new URL(url);
  } catch {
    setCrawlStatus("Enter a valid website URL.", "error");
    return;
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    setCrawlStatus("Only HTTP and HTTPS URLs are supported.", "error");
    return;
  }

  if (!Number.isInteger(limit) || limit < 1 || limit > 30) {
    setCrawlStatus("Maximum pages must be between 1 and 30.", "error");
    return;
  }

  isCrawling = true;
  crawlBtn.disabled = true;

  const label = crawlBtn.querySelector("span");
  const originalText = label?.textContent || "Start Crawling";

  if (label) label.textContent = "Crawling...";

  setCrawlStatus("Connecting to website and indexing pages...", "loading");

  try {
    const data = await apiRequest("/crawl", {
      method: "POST",
      body: JSON.stringify({
        url,
        max_pages: limit,
      }),
    });

    const pages = Array.isArray(data.pages) ? data.pages : [];

    const pageCount =
      Number(data.pages_crawled ?? pages.length ?? 0) || 0;

    const chunkCount =
      Number(data.chunks_indexed ?? data.total_chunks ?? 0) || 0;

    crawlStats.websites += 1;
    crawlStats.pages += pageCount;
    crawlStats.chunks += chunkCount;

    updateCrawlStats();

    pages.forEach((page) => {
      const normalized =
        typeof page === "string"
          ? { title: page, url: page }
          : {
              title: page.title || "Website page",
              url: page.url || page.source || "",
            };

      if (
        !crawledPageHistory.some(
          (item) => item.url === normalized.url && normalized.url,
        )
      ) {
        crawledPageHistory.push(normalized);
      }
    });

    renderCrawledPages();

    setCrawlStatus(
      data.message ||
        `Crawling completed. Pages: ${pageCount}. Chunks: ${chunkCount}.`,
      "success",
    );

    console.log("Crawl result:", data);
  } catch (error) {
    setCrawlStatus(`Crawling failed: ${errorText(error)}`, "error");
    console.error("Crawl error:", error);
  } finally {
    isCrawling = false;
    crawlBtn.disabled = false;

    if (label) label.textContent = originalText;

    refreshIcons();
  }
}

crawlForm?.addEventListener("submit", crawlWebsite);

/* =========================================================
   KNOWLEDGE BASE REINDEX
========================================================= */

function setReindexStatus(message, type = "") {
  showStatus(reindexStatus, message, type);
}

async function reindexKnowledge() {
  if (!reindexBtn || isReindexing) return;

  isReindexing = true;
  reindexBtn.disabled = true;

  const label = reindexBtn.querySelector("span");
  const originalText = label?.textContent || "Reindex Knowledge";

  if (label) label.textContent = "Processing...";

  setReindexStatus("Ingesting company knowledge into ChromaDB...", "loading");

  try {
    const data = await apiRequest("/ingest", {
      method: "POST",
    });

    setReindexStatus(
      data.message || `Indexing completed. Chunks: ${data.chunks ?? "N/A"}`,
      "success",
    );

    console.log("Ingestion result:", data);
  } catch (error) {
    setReindexStatus(`Ingestion failed: ${errorText(error)}`, "error");
    console.error("Reindex error:", error);
  } finally {
    isReindexing = false;
    reindexBtn.disabled = false;

    if (label) label.textContent = originalText;
  }
}

reindexBtn?.addEventListener("click", reindexKnowledge);/* =========================================================
   DOCUMENT UPLOAD
========================================================= */

function setDocumentStatus(message, type = "") {
  showStatus(documentUploadStatus, message, type);
}

function chooseDocument(file) {
  try {
    validateDocument(file);

    selectedUploadFile = file;

    if (selectedDocument) {
      selectedDocument.classList.remove("hidden");
      selectedDocument.textContent =
        `${file.name} · ${formatFileSize(file.size)}`;
    }

    if (uploadDocumentBtn) uploadDocumentBtn.disabled = false;

    hideStatus(documentUploadStatus);
  } catch (error) {
    selectedUploadFile = null;
    if (uploadDocumentBtn) uploadDocumentBtn.disabled = true;
    setDocumentStatus(errorText(error), "error");
  }
}

documentFileInput?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) chooseDocument(file);
});

/* Document drag and drop */

if (documentDropzone) {
  documentDropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    documentDropzone.classList.add("dragover");
  });

  documentDropzone.addEventListener("dragleave", () => {
    documentDropzone.classList.remove("dragover");
  });

  documentDropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    documentDropzone.classList.remove("dragover");

    const file = event.dataTransfer.files?.[0];
    if (file) chooseDocument(file);
  });
}

/* Upload history */

function renderUploadedDocuments() {
  if (!uploadedDocumentsList) return;

  uploadedDocumentsList.replaceChildren();

  if (recentUploadCount) {
    recentUploadCount.textContent = recentDocumentUploads.length;
  }

  if (!recentDocumentUploads.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "No documents uploaded yet.";
    uploadedDocumentsList.appendChild(empty);
    return;
  }

  recentDocumentUploads.forEach((documentInfo) => {
    const item = document.createElement("div");
    item.className = "uploaded-document-item";

    const icon = document.createElement("span");
    icon.textContent = "📄";

    const info = document.createElement("div");

    const name = document.createElement("strong");
    name.textContent = documentInfo.file_name || "Uploaded document";

    const details = document.createElement("small");
    details.textContent =
      `${documentInfo.total_chunks ?? 0} chunks · ` +
      `${documentInfo.total_tokens ?? 0} tokens`;

    info.append(name, details);
    item.append(icon, info);
    uploadedDocumentsList.appendChild(item);
  });
}

/* Upload to FastAPI */

async function uploadSelectedDocument() {
  if (!selectedUploadFile || isUploadingDocument) return;

  try {
    validateDocument(selectedUploadFile);
  } catch (error) {
    setDocumentStatus(errorText(error), "error");
    return;
  }

  isUploadingDocument = true;
  uploadDocumentBtn.disabled = true;

  const label = uploadDocumentBtn.querySelector("span");
  const originalText = label?.textContent || "Upload and Index";

  if (label) label.textContent = "Uploading...";

  setDocumentStatus(
    "Uploading document and generating embeddings...",
    "loading",
  );

  try {
    const formData = new FormData();
    formData.append("file", selectedUploadFile);

    const data = await apiRequest("/upload", {
      method: "POST",
      body: formData,
    });

    // API response may contain the document result inside data.result.
    const result = data.result || data;

    const record = {
      ...result,
      file_name:
        data.file_name ||
        result.file_name ||
        selectedUploadFile.name,
      total_chunks:
        result.total_chunks ??
        result.chunks_indexed ??
        result.chunks ??
        0,
      total_tokens: result.total_tokens ?? 0,
    };

    recentDocumentUploads.unshift(record);
    renderUploadedDocuments();

    setDocumentStatus(
      `Successfully uploaded ${record.file_name}. ` +
      `${record.total_chunks} chunks indexed.`,
      "success",
    );

    selectedUploadFile = null;

    if (documentFileInput) documentFileInput.value = "";

    selectedDocument?.classList.add("hidden");

    console.log("Document upload result:", data);
  } catch (error) {
    setDocumentStatus(`Upload failed: ${errorText(error)}`, "error");
    console.error("Upload error:", error);
  } finally {
    isUploadingDocument = false;
    uploadDocumentBtn.disabled = !selectedUploadFile;

    if (label) label.textContent = originalText;

    refreshIcons();
  }
}

uploadDocumentBtn?.addEventListener("click", uploadSelectedDocument);

/* =========================================================
   CHUNK EXPLORER
========================================================= */

function setChunkStatus(message, type = "") {
  showStatus(chunkPreviewStatus, message, type);
}

function chooseChunkFile(file) {
  try {
    validateDocument(file);

    selectedChunkFile = file;

    chunkSelectedFile?.classList.remove("hidden");

    if (chunkFileName) chunkFileName.textContent = file.name;
    if (chunkFileSize) chunkFileSize.textContent = formatFileSize(file.size);

    if (generateChunksBtn) generateChunksBtn.disabled = false;

    hideStatus(chunkPreviewStatus);
    chunkResults?.classList.add("hidden");
    chunkInspector?.classList.add("hidden");
  } catch (error) {
    selectedChunkFile = null;

    if (generateChunksBtn) generateChunksBtn.disabled = true;

    setChunkStatus(errorText(error), "error");
  }
}

chunkFileInput?.addEventListener("change", (event) => {
  const file = event.target.files?.[0];
  if (file) chooseChunkFile(file);
});

/* Chunk drag and drop */

if (chunkDropzone) {
  chunkDropzone.addEventListener("dragover", (event) => {
    event.preventDefault();
    chunkDropzone.classList.add("dragover");
  });

  chunkDropzone.addEventListener("dragleave", () => {
    chunkDropzone.classList.remove("dragover");
  });

  chunkDropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    chunkDropzone.classList.remove("dragover");

    const file = event.dataTransfer.files?.[0];
    if (file) chooseChunkFile(file);
  });
}

/* Remove selected chunk file */

function removeSelectedChunkFile() {
  selectedChunkFile = null;
  currentChunks = [];
  selectedChunkIndex = null;

  if (chunkFileInput) chunkFileInput.value = "";

  chunkSelectedFile?.classList.add("hidden");
  chunkResults?.classList.add("hidden");
  chunkInspector?.classList.add("hidden");

  if (generateChunksBtn) generateChunksBtn.disabled = true;

  hideStatus(chunkPreviewStatus);
}

removeChunkFileBtn?.addEventListener("click", removeSelectedChunkFile);

/* Normalize chunk API response */

function normalizeChunkResponse(data, file) {
  const summary = data.summary || data;
  const rawChunks = Array.isArray(data.chunks)
    ? data.chunks
    : Array.isArray(data.documents)
      ? data.documents
      : Array.isArray(data.results)
        ? data.results
        : [];

  const chunks = rawChunks.map((item, index) => {
    const metadata = item.metadata || {};

    return {
      chunk_index: metadata.chunk_index ?? item.chunk_index ?? index,
      token_count: metadata.token_count ?? item.token_count ?? 0,
      page_number: metadata.page_number ?? item.page_number ?? null,
      content: item.page_content ?? item.content ?? item.text ?? "",
      metadata,
    };
  });

  const totalTokens = chunks.reduce(
    (sum, chunk) => sum + Number(chunk.token_count || 0),
    0,
  );

  return {
    file_name: data.file_name || summary.file_name || file.name,
    file_id: data.file_id || summary.file_id || "",
    file_size: file.size,
    file_extension: getFileExtension(file),
    total_chunks:
      data.total_chunks ??
      summary.total_chunks ??
      chunks.length,
    total_tokens:
      data.total_tokens ??
      summary.total_tokens ??
      totalTokens,
    average_tokens:
      data.average_tokens ??
      summary.average_tokens ??
      (chunks.length ? totalTokens / chunks.length : 0),
    chunks,
  };
}

/* Generate chunk preview */

async function generateChunkPreview() {
  if (!selectedChunkFile || isGeneratingChunks) return;

  try {
    validateDocument(selectedChunkFile);
  } catch (error) {
    setChunkStatus(errorText(error), "error");
    return;
  }

  isGeneratingChunks = true;
  generateChunksBtn.disabled = true;

  const label = generateChunksBtn.querySelector("span");
  const originalText =
    label?.textContent || "Generate Chunk Preview";

  if (label) label.textContent = "Processing document...";

  setChunkStatus(
    "Extracting text and generating chunks...",
    "loading",
  );

  chunkResults?.classList.add("hidden");

  try {
    const formData = new FormData();
    formData.append("file", selectedChunkFile);

    const data = await apiRequest("/debug/chunks", {
      method: "POST",
      body: formData,
    });

    const result = normalizeChunkResponse(data, selectedChunkFile);

    currentChunks = result.chunks;
    selectedChunkIndex = null;

    renderChunkResults(result);

    setChunkStatus(
      "Document processing completed successfully. Preview only; not indexed.",
      "success",
    );

    console.log("Chunk Explorer result:", result);
  } catch (error) {
    setChunkStatus(
      `Chunk preview failed: ${errorText(error)}`,
      "error",
    );

    console.error("Chunk Explorer error:", error);
  } finally {
    isGeneratingChunks = false;
    generateChunksBtn.disabled = !selectedChunkFile;

    if (label) label.textContent = originalText;

    refreshIcons();
  }
}

generateChunksBtn?.addEventListener("click", generateChunkPreview);

/* Render chunk results */

function renderChunkResults(result) {
  if (!chunkResults) return;

  chunkResults.classList.remove("hidden");

  if (chunkResultDocument) {
    chunkResultDocument.textContent = result.file_name;
  }

  if (chunkTotalCount) {
    chunkTotalCount.textContent = result.total_chunks;
  }

  if (chunkTotalTokens) {
    chunkTotalTokens.textContent = result.total_tokens;
  }

  if (chunkAverageTokens) {
    chunkAverageTokens.textContent =
      Number(result.average_tokens).toFixed(2);
  }

  if (chunkDetailFileName) {
    chunkDetailFileName.textContent = result.file_name;
  }

  if (chunkDetailFileType) {
    chunkDetailFileType.textContent =
      result.file_extension.toUpperCase();
  }

  if (chunkDetailFileSize) {
    chunkDetailFileSize.textContent =
      formatFileSize(result.file_size);
  }

  if (chunkDetailFileId) {
    chunkDetailFileId.textContent = result.file_id || "Preview only";
  }

  if (chunkCountLabel) {
    chunkCountLabel.textContent = `${result.chunks.length} chunks`;
  }

  renderChunkCards(result.chunks);

  chunkResults.scrollIntoView({
    behavior: "smooth",
    block: "start",
  });

  refreshIcons();
}

/* Chunk cards */

function renderChunkCards(chunks) {
  if (!chunkCardsContainer) return;

  chunkCardsContainer.replaceChildren();

  if (!chunks.length) {
    const empty = document.createElement("div");
    empty.className = "empty-history";
    empty.textContent = "No chunks were generated.";
    chunkCardsContainer.appendChild(empty);
    return;
  }

  chunks.forEach((chunk, index) => {
    const card = document.createElement("article");
    card.className = "chunk-card";
    card.dataset.index = index;

    const header = document.createElement("div");
    header.className = "chunk-card-header";

    const title = document.createElement("div");
    title.className = "chunk-card-title";

    const number = document.createElement("span");
    number.className = "chunk-card-number";
    number.textContent = String(Number(chunk.chunk_index) + 1);

    const heading = document.createElement("strong");
    heading.textContent = `Chunk ${Number(chunk.chunk_index) + 1}`;

    title.append(number, heading);

    const meta = document.createElement("div");
    meta.className = "chunk-card-meta";

    const tokens = document.createElement("span");
    tokens.textContent = `${chunk.token_count} tokens`;

    const page = document.createElement("span");
    page.textContent =
      chunk.page_number == null
        ? "Page N/A"
        : `Page ${chunk.page_number}`;

    meta.append(tokens, page);
    header.append(title, meta);

    const preview = document.createElement("p");
    preview.className = "chunk-card-preview";
    preview.textContent = chunk.content;

    const footer = document.createElement("div");
    footer.className = "chunk-card-footer";

    const button = document.createElement("button");
    button.type = "button";
    button.className = "chunk-view-btn";
    button.innerHTML =
      '<i data-lucide="scan-eye"></i> Inspect Chunk';

    button.addEventListener("click", () => selectChunk(index));

    footer.appendChild(button);
    card.append(header, preview, footer);
    chunkCardsContainer.appendChild(card);
  });

  refreshIcons();
}

/* Select chunk */

function selectChunk(index) {
  const chunk = currentChunks[index];
  if (!chunk) return;

  selectedChunkIndex = index;

  $$(".chunk-card").forEach((card) => {
    card.classList.toggle(
      "selected",
      Number(card.dataset.index) === index,
    );
  });

  chunkInspector?.classList.remove("hidden");

  if (inspectorChunkIndex) {
    inspectorChunkIndex.textContent =
      `Chunk ${Number(chunk.chunk_index) + 1}`;
  }

  if (inspectorTokenCount) {
    inspectorTokenCount.textContent = `${chunk.token_count} tokens`;
  }

  if (inspectorPageNumber) {
    inspectorPageNumber.textContent =
      chunk.page_number == null
        ? "Page N/A"
        : `Page ${chunk.page_number}`;
  }

  if (inspectorChunkContent) {
    inspectorChunkContent.textContent = chunk.content;
  }

  chunkInspector?.scrollIntoView({
    behavior: "smooth",
    block: "nearest",
  });
}

/* Copy chunk content */

copyChunkContentBtn?.addEventListener("click", async () => {
  if (selectedChunkIndex === null) return;

  const chunk = currentChunks[selectedChunkIndex];
  if (!chunk) return;

  try {
    await navigator.clipboard.writeText(chunk.content);

    const originalText = copyChunkContentBtn.textContent;
    copyChunkContentBtn.textContent = "Copied!";

    setTimeout(() => {
      copyChunkContentBtn.textContent = originalText;
    }, 1500);
  } catch (error) {
    console.error("Clipboard error:", error);
    alert("Unable to copy. Select and copy the text manually.");
  }
});

/* =========================================================
   BACKEND HEALTH
========================================================= */

async function checkBackendHealth() {
  const statusLabel = $(".system-status .status-label");
  const statusDot = $(".system-status .status-dot");

  try {
    const data = await apiRequest("/health");

    if (statusLabel) statusLabel.textContent = "LOCAL";

    statusDot?.classList.remove("offline");
    statusDot?.classList.add("online");

    console.log("Backend health:", data);
  } catch (error) {
    if (statusLabel) statusLabel.textContent = "OFFLINE";

    statusDot?.classList.remove("online");
    statusDot?.classList.add("offline");

    console.error("Backend health check failed:", error);
  }
}

/* =========================================================
   KEYBOARD SHORTCUTS
========================================================= */

document.addEventListener("keydown", (event) => {
  if (
    (event.ctrlKey || event.metaKey) &&
    event.key.toLowerCase() === "k"
  ) {
    event.preventDefault();
    startNewConversation();
  }

  if (event.key === "Escape") {
    closeMobileSidebar();
  }
});

/* =========================================================
   INITIALIZE
========================================================= */

function initializeApplication() {
  console.log("Isaii Intelligence frontend initialized.");

  createConversation();
  renderHistory();
  renderUploadedDocuments();
  renderCrawledPages();
  updateCrawlStats();
  updateCharacterCount();
  refreshIcons();
  checkBackendHealth();

  console.log(
    "Chat, navigation, crawler, upload and Chunk Explorer initialized.",
  );
}

if (document.readyState === "loading") {
  document.addEventListener(
    "DOMContentLoaded",
    initializeApplication,
    { once: true },
  );
} else {
  initializeApplication();
}