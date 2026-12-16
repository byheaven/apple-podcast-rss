import { escapeXml } from "./rss.js";
import type { FeedsCatalog } from "./types.js";

function serializeJsonForHtmlScript(value: unknown): string {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

function formatDateCn(isoOrRfc: string | undefined): string {
  if (!isoOrRfc) return "";
  const ms = Date.parse(isoOrRfc);
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function renderCatalogHtml(catalog: FeedsCatalog): string {
  const safeBaseUrl = escapeXml(catalog.baseUrl);
  const workflowUrl = `https://github.com/${catalog.repoSlug}/actions/workflows/update-feeds.yml`;
  const showsFileUrl = `https://github.com/${catalog.repoSlug}/edit/main/shows.json`;
  const safeWorkflowUrl = escapeXml(workflowUrl);
  const safeShowsFileUrl = escapeXml(showsFileUrl);
  const updatedDate = formatDateCn(catalog.generatedAt);

  const feedCards = catalog.feeds
    .map((feed) => {
      const safeTitle = escapeXml(feed.title);
      const safeArtist = escapeXml(feed.artistName);
      const safeRss = escapeXml(feed.rssUrl);
      const safeLatest = feed.latestEpisodeTitle ? escapeXml(feed.latestEpisodeTitle) : "";
      const latestDate = formatDateCn(feed.latestPubDate);
      const cover = feed.artworkUrl
        ? `<img class="show-cover" src="${escapeXml(feed.artworkUrl)}" alt="" loading="lazy" />`
        : `<div class="show-cover show-cover-fallback" aria-hidden="true"></div>`;

      const metaParts: string[] = [];
      if (feed.artistName && feed.artistName.trim() !== feed.title.trim()) {
        metaParts.push(safeArtist);
      }
      metaParts.push(`${feed.episodeCount} 集`);
      if (latestDate) metaParts.push(`更新于 ${latestDate}`);

      const staleNote =
        feed.status === "stale"
          ? `<span class="badge badge-warn">沿用上次缓存</span>`
          : "";

      const latestLine = safeLatest
        ? `<div class="show-latest" title="${safeLatest}">最新：${safeLatest}</div>`
        : "";

      return `      <article class="show-item" data-search="${escapeXml(`${feed.title} ${feed.artistName} ${feed.id}`.toLowerCase())}">
        <div class="show-content">
          <div class="show-head">
            ${cover}
            <div class="show-head-meta">
              <div class="show-title-row">
                <h3 class="show-title">${safeTitle}</h3>
                ${staleNote}
              </div>
              <div class="show-sub">${metaParts.join(" · ")}</div>
            </div>
          </div>
          <div class="show-details">
            ${latestLine}
            <div class="show-url mono" title="${safeRss}">${safeRss}</div>
          </div>
        </div>
        <div class="show-actions">
          <button type="button" class="btn-primary btn-sm" data-copy-rss="${safeRss}">复制 RSS</button>
          <a class="btn-link btn-secondary btn-sm" href="${safeRss}" target="_blank" rel="noopener noreferrer">查看 XML</a>
        </div>
      </article>`;
    })
    .join("\n");

  const catalogJson = serializeJsonForHtmlScript({
    baseUrl: catalog.baseUrl,
    repoSlug: catalog.repoSlug,
    workflowUrl,
    feeds: catalog.feeds.map((f) => ({
      id: f.id,
      title: f.title,
      artistName: f.artistName,
      originalFeedUrl: f.originalFeedUrl,
      rssUrl: f.rssUrl,
    })),
  });

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta
    http-equiv="Content-Security-Policy"
    content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src https://*.mzstatic.com; base-uri 'none'; form-action 'none'"
  />
  <title>Apple Podcasts 转 RSS</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f6f5f1;
      --surface: #ffffff;
      --surface-subtle: #f0eee8;
      --border: #e2dfd7;
      --border-strong: #cfc9bc;
      --text: #1c1b18;
      --text-muted: #5c5952;
      --accent: #1d5cff;
      --accent-hover: #1549d6;
      --focus-ring: #1d5cff;
      --accent-soft: #eaf0ff;
      --ok: #137333;
      --ok-soft: #e6f4ea;
      --warn: #9a5b00;
      --warn-soft: #fef3dc;
      --danger: #b3261e;
      --danger-soft: #fdecea;
      --radius: 14px;
      --shadow: 0 1px 2px rgba(28, 27, 24, 0.04), 0 8px 24px rgba(28, 27, 24, 0.04);
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #131312;
        --surface: #1c1c1a;
        --surface-subtle: #242421;
        --border: #2e2e2a;
        --border-strong: #42423c;
        --text: #f2f1ec;
        --text-muted: #a6a49c;
        --accent: #2563eb;
        --accent-hover: #1d4ed8;
        --focus-ring: #6c96ff;
        --accent-soft: rgba(37, 99, 235, 0.2);
        --ok: #6dd58c;
        --ok-soft: rgba(109, 213, 140, 0.14);
        --warn: #f6c25b;
        --warn-soft: rgba(246, 194, 91, 0.14);
        --danger: #f28b82;
        --danger-soft: rgba(242, 139, 130, 0.14);
        --shadow: none;
      }
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Noto Sans SC", "Segoe UI", sans-serif;
      font-size: 15px;
      line-height: 1.7;
      -webkit-font-smoothing: antialiased;
    }

    main {
      max-width: 820px;
      margin: 0 auto;
      padding: 44px 20px 64px;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 20px;
    }

    header {
      display: grid;
      gap: 6px;
    }

    h1 {
      margin: 0;
      font-size: 26px;
      line-height: 1.3;
      letter-spacing: -0.02em;
      font-weight: 650;
    }

    h2 {
      margin: 0;
      font-size: 16px;
      line-height: 1.4;
      font-weight: 650;
    }

    .lead {
      margin: 0;
      color: var(--text-muted);
      font-size: 15px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 22px;
      box-shadow: var(--shadow);
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 16px;
      min-width: 0;
    }

    .section-head {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .hint {
      margin: 0;
      font-size: 13px;
      color: var(--text-muted);
    }

    .show-list {
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
      min-width: 0;
    }

    .show-item {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
      padding: 15px 16px;
      border: 1px solid var(--border);
      border-radius: 12px;
      background: var(--surface);
      min-width: 0;
    }

    .show-content {
      flex: 1 1 auto;
      min-width: 0;
      display: grid;
      grid-template-columns: 60px minmax(0, 1fr);
      column-gap: 14px;
      row-gap: 3px;
      align-items: start;
    }

    .show-head {
      display: contents;
    }

    .show-cover {
      grid-column: 1;
      grid-row: 1 / span 2;
      width: 60px;
      height: 60px;
      border-radius: 11px;
      object-fit: cover;
      background: var(--surface-subtle);
      flex-shrink: 0;
    }

    .show-head-meta {
      grid-column: 2;
      grid-row: 1;
      min-width: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }

    .show-details {
      grid-column: 2;
      grid-row: 2;
      min-width: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 2px;
    }

    .show-title-row {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .show-title {
      margin: 0;
      font-weight: 650;
      font-size: 15.5px;
      line-height: 1.35;
    }

    .show-sub {
      font-size: 13px;
      color: var(--text-muted);
    }

    .show-latest {
      font-size: 13.5px;
      color: var(--text);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .show-url {
      color: var(--text-muted);
      font-size: 12px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .show-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
      flex-shrink: 0;
    }

    .input-row {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    input[type="text"], select {
      font: inherit;
      color: var(--text);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 10px 13px;
      outline: none;
      transition: border-color 0.15s ease, background 0.15s ease;
    }

    input[type="text"] {
      flex: 1 1 240px;
      min-width: 0;
    }

    input[type="text"]:focus, select:focus {
      border-color: var(--focus-ring);
      background: var(--surface);
    }

    button, .btn-link {
      font: inherit;
      font-weight: 550;
      border-radius: 10px;
      padding: 9px 14px;
      border: 1px solid transparent;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      text-decoration: none;
      white-space: nowrap;
      transition: background 0.15s ease, border-color 0.15s ease, opacity 0.15s ease;
    }

    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }

    .btn-primary {
      background: var(--accent);
      color: #ffffff;
    }

    .btn-primary:hover:not(:disabled) {
      background: var(--accent-hover);
    }

    .btn-secondary {
      background: var(--surface-subtle);
      color: var(--text);
      border-color: var(--border);
    }

    .btn-secondary:hover:not(:disabled) {
      border-color: var(--border-strong);
    }

    .btn-sm {
      padding: 6px 12px;
      font-size: 13px;
      border-radius: 8px;
    }

    .result-box {
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 14px 16px;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 10px;
    }

    [hidden] {
      display: none !important;
    }

    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 13px;
      word-break: break-all;
      overflow-wrap: anywhere;
      line-height: 1.5;
    }

    .actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
      align-items: center;
    }

    .status {
      margin: 0;
      font-size: 13.5px;
      color: var(--text-muted);
    }

    .status.ok { color: var(--ok); }
    .status.error { color: var(--danger); }

    .badge {
      display: inline-block;
      font-size: 12px;
      font-weight: 550;
      padding: 2px 8px;
      border-radius: 999px;
    }

    .badge-ok { background: var(--ok-soft); color: var(--ok); }
    .badge-warn { background: var(--warn-soft); color: var(--warn); }
    .badge-danger { background: var(--danger-soft); color: var(--danger); }

    details.card {
      padding: 0;
      gap: 0;
    }

    details.card > summary {
      list-style: none;
      padding: 18px 22px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      font-weight: 600;
    }

    details.card > summary::-webkit-details-marker { display: none; }

    .summary-left {
      display: inline-flex;
      align-items: center;
      gap: 8px;
    }

    .summary-chevron {
      display: inline-block;
      color: var(--text-muted);
      transition: transform 0.16s ease;
      font-size: 14px;
      line-height: 1;
    }

    details[open] .summary-chevron {
      transform: rotate(90deg);
    }

    .summary-sub {
      font-weight: 400;
      font-size: 13px;
      color: var(--text-muted);
    }

    .opml-body {
      padding: 16px 22px 22px;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 14px;
      border-top: 1px solid var(--border);
    }

    .dropzone {
      border: 1.5px dashed var(--border-strong);
      border-radius: 12px;
      padding: 18px;
      text-align: center;
      background: var(--surface-subtle);
      display: grid;
      gap: 8px;
      justify-items: center;
    }

    .dropzone.dragover {
      border-color: var(--focus-ring);
      background: var(--accent-soft);
    }

    .opml-row {
      border: 1px solid var(--border);
      border-radius: 11px;
      padding: 12px 14px;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      gap: 8px;
      min-width: 0;
    }

    .opml-row-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .opml-map-controls {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }

    .opml-select {
      flex: 1 1 220px;
      min-width: 0;
      font-size: 13.5px;
      padding: 7px 10px;
    }

    .opml-custom-input {
      flex: 1 1 200px;
      min-width: 0;
      font-size: 13.5px;
      padding: 7px 10px;
    }

    footer {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
      color: var(--text-muted);
      font-size: 13px;
      padding: 0 4px;
    }

    @media (max-width: 600px) {
      main { padding: 28px 14px 48px; }
      .card { padding: 18px; }
      h1 { font-size: 22px; }
      .show-item { flex-direction: column; align-items: stretch; gap: 12px; }
      .show-content {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        row-gap: 10px;
      }
      .show-head {
        display: flex;
        align-items: center;
        gap: 12px;
        min-width: 0;
      }
      .show-cover {
        grid-column: auto;
        grid-row: auto;
        width: 52px;
        height: 52px;
      }
      .show-head-meta, .show-details {
        grid-column: auto;
        grid-row: auto;
      }
      .show-actions { flex-direction: row; width: 100%; }
      .show-actions > * { flex: 1 1 0; }
      details.card > summary { flex-direction: column; align-items: flex-start; gap: 4px; }
      footer .mono { font-size: 12px; }
    }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>Apple Podcasts 转 RSS</h1>
      <p class="lead">每 2 小时通过 Apple 官方接口更新静态 RSS，贴入 Snipd 自动同步，音频直连原站。</p>
    </header>

    <section class="card" aria-label="已生成的播客 RSS">
      <div class="section-head">
        <h2>已托管节目（${catalog.feeds.length} 档）</h2>
        <span class="hint">最近构建：${escapeXml(updatedDate || "刚刚")}</span>
      </div>
      ${catalog.feeds.length >= 8 ? `<div class="input-row"><input id="feed-filter" type="text" autocomplete="off" placeholder="按节目名、主播或 Apple ID 筛选" aria-label="筛选已托管节目" /></div>` : ""}
      <div class="show-list" id="hosted-show-list">
${feedCards}
      </div>
    </section>

    <section class="card" aria-label="添加新节目">
      <div class="section-head">
        <h2>添加新节目</h2>
        <a class="hint" href="${safeShowsFileUrl}" target="_blank" rel="noopener noreferrer">编辑 shows.json</a>
      </div>
      <div class="input-row">
        <input
          id="apple-input"
          type="text"
          autocomplete="off"
          placeholder="粘贴 Apple Podcasts 节目链接或数字 ID（粘贴即自动解析）"
          aria-label="Apple Podcasts 节目链接或数字 ID"
        />
      </div>
      <div id="add-preview" class="result-box" hidden>
        <div class="hint" id="add-label">已识别 Apple Podcasts 节目</div>
        <div class="mono" id="add-rss-url"></div>
        <div class="actions">
          <button type="button" id="copy-id-btn" class="btn-primary btn-sm">复制 ID</button>
          <button type="button" id="copy-url-btn" class="btn-secondary btn-sm">复制 RSS</button>
          <a id="open-xml-link" class="btn-link btn-secondary btn-sm" href="#" target="_blank" rel="noopener noreferrer" hidden>查看 XML</a>
          <a id="open-action-link" class="btn-link btn-secondary btn-sm" href="${safeWorkflowUrl}" target="_blank" rel="noopener noreferrer">前往添加</a>
        </div>
        <p class="hint" id="add-tip">在 GitHub Actions 点击 Run workflow 并填入上述 ID，约 30 秒后生效。</p>
      </div>
      <p id="add-error" class="status error" hidden></p>
    </section>

    <details class="card" id="opml-card">
      <summary>
        <span class="summary-left"><span class="summary-chevron" aria-hidden="true">▸</span><span>OPML 本地排查与替换</span></span>
        <span class="summary-sub">识别受阻的小宇宙源，导出替换后的 Snipd 订阅文件</span>
      </summary>
      <div class="opml-body">
        <div id="dropzone" class="dropzone">
          <p class="hint">拖入或选择 Snipd 导出的 .opml 文件。解析全程在本地浏览器完成，不上传任何私有链接。</p>
          <input id="opml-file" type="file" accept=".opml,.xml,text/xml,application/xml" hidden />
          <button type="button" id="pick-opml-btn" class="btn-secondary btn-sm">选择文件</button>
        </div>

        <p id="opml-status" class="status" role="status" aria-live="polite" hidden></p>

        <div id="opml-controls" class="actions" hidden>
          <button type="button" id="export-opml-btn" class="btn-primary btn-sm" disabled>导出 OPML</button>
        </div>

        <div id="opml-list" class="show-list" hidden></div>
      </div>
    </details>

    <footer>
      <span>订阅格式：<span class="mono">${safeBaseUrl}/apple/{AppleID}.xml</span></span>
      <span>静态托管 · 音频不经代理</span>
    </footer>
  </main>

  <script id="catalog-data" type="application/json">${catalogJson}</script>
  <script>
    (() => {
      const dataEl = document.getElementById("catalog-data");
      const catalog = JSON.parse(dataEl.textContent || "{}");
      const feeds = Array.isArray(catalog.feeds) ? catalog.feeds : [];

      async function copyText(text, btn, idleLabel) {
        try {
          await navigator.clipboard.writeText(text);
          btn.textContent = "已复制";
          window.setTimeout(() => { btn.textContent = idleLabel; }, 1600);
        } catch {
          btn.textContent = "复制失败";
          window.setTimeout(() => { btn.textContent = idleLabel; }, 1600);
        }
      }

      for (const btn of document.querySelectorAll("[data-copy-rss]")) {
        btn.addEventListener("click", () => {
          const url = btn.getAttribute("data-copy-rss");
          if (url) copyText(url, btn, "复制 RSS");
        });
      }

      const feedFilter = document.getElementById("feed-filter");
      if (feedFilter) {
        const showCards = Array.from(document.querySelectorAll("#hosted-show-list .show-item"));
        feedFilter.addEventListener("input", () => {
          const q = feedFilter.value.trim().toLowerCase();
          for (const card of showCards) {
            const hay = card.getAttribute("data-search") || "";
            card.hidden = q.length > 0 && !hay.includes(q);
          }
        });
      }

      const appleInput = document.getElementById("apple-input");
      const addPreview = document.getElementById("add-preview");
      const addLabel = document.getElementById("add-label");
      const addRssUrl = document.getElementById("add-rss-url");
      const copyIdBtn = document.getElementById("copy-id-btn");
      const copyUrlBtn = document.getElementById("copy-url-btn");
      const openXmlLink = document.getElementById("open-xml-link");
      const openActionLink = document.getElementById("open-action-link");
      const addError = document.getElementById("add-error");
      const addTip = document.getElementById("add-tip");

      let currentId = "";
      let currentUrl = "";

      function parseAppleInput(raw) {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const direct = /^(?:id)?([0-9]{6,20})$/i.exec(trimmed);
        if (direct && direct[1]) {
          const id = direct[1].replace(/^0+/, "");
          return id.length >= 6 ? id : null;
        }
        try {
          const parsed = new URL(trimmed);
          const host = parsed.hostname.toLowerCase();
          if (host !== "podcasts.apple.com" && host !== "itunes.apple.com") return null;
          const match = /(?:^|\\/)id([0-9]{6,20})(?:\\/|$)/i.exec(parsed.pathname);
          if (!match || !match[1]) return null;
          const id = match[1].replace(/^0+/, "");
          return id.length >= 6 ? id : null;
        } catch {
          return null;
        }
      }

      appleInput.addEventListener("input", () => {
        const raw = appleInput.value.trim();
        if (!raw) {
          addPreview.hidden = true;
          addError.hidden = true;
          return;
        }
        const id = parseAppleInput(raw);
        if (!id) {
          addPreview.hidden = true;
          addError.textContent = "未能识别 Apple Podcasts 节目链接或有效数字 ID（至少 6 位）。";
          addError.hidden = false;
          return;
        }
        addError.hidden = true;
        currentId = id;
        currentUrl = catalog.baseUrl + "/apple/" + id + ".xml";
        const existing = feeds.find((f) => f.id === id);

        addRssUrl.textContent = currentUrl;
        if (existing) {
          addLabel.textContent = "节目已在托管清单中：" + existing.title + "（ID " + id + "）";
          copyIdBtn.hidden = true;
          openActionLink.hidden = true;
          copyUrlBtn.className = "btn-primary btn-sm";
          openXmlLink.href = currentUrl;
          openXmlLink.hidden = false;
          addTip.textContent = "可直接复制上方 RSS 地址粘贴到 Snipd。";
        } else {
          addLabel.textContent = "已识别 Apple 节目 ID " + id;
          copyIdBtn.hidden = false;
          openActionLink.hidden = false;
          copyUrlBtn.className = "btn-secondary btn-sm";
          openXmlLink.hidden = true;
          addTip.textContent = "点击「前往添加」并在 GitHub Actions 输入该 ID，约 30 秒后该 RSS 地址生效。";
        }
        addPreview.hidden = false;
      });

      copyIdBtn.addEventListener("click", () => {
        if (currentId) copyText(currentId, copyIdBtn, "复制 ID");
      });

      copyUrlBtn.addEventListener("click", () => {
        if (currentUrl) copyText(currentUrl, copyUrlBtn, "复制 RSS");
      });

      // Local OPML analyzer & exporter
      const MAX_OPML_BYTES = 2 * 1024 * 1024;
      const MAX_OPML_NODES = 5000;
      const MAX_OPML_DEPTH = 16;

      const dropzone = document.getElementById("dropzone");
      const opmlFileInput = document.getElementById("opml-file");
      const pickOpmlBtn = document.getElementById("pick-opml-btn");
      const opmlStatus = document.getElementById("opml-status");
      const opmlControls = document.getElementById("opml-controls");
      const exportOpmlBtn = document.getElementById("export-opml-btn");
      const opmlList = document.getElementById("opml-list");

      let opmlDoc = null;
      let opmlEntries = [];
      let openFeedCount = 0;
      let totalOutlineCount = 0;

      function normalizeFeedUrl(raw) {
        try {
          const u = new URL(raw.trim());
          return u.hostname.toLowerCase() + u.pathname.replace(/\\/+$/, "") + u.search;
        } catch {
          return raw.trim().toLowerCase().replace(/^https?:\\/\\//, "").replace(/\\/+$/, "");
        }
      }

      function normalizeTitle(raw) {
        return raw.trim().toLowerCase().replace(/\\s+/g, " ");
      }

      function isXiaoyuzhouFeed(raw) {
        try {
          const host = new URL(raw.trim()).hostname.toLowerCase();
          return host === "feed.xyzfm.space" || host.endsWith(".xyzfm.space");
        } catch {
          return false;
        }
      }

      function validateXmlTreeLimits(root) {
        let count = 0;
        function walk(node, depth) {
          count += 1;
          if (count > MAX_OPML_NODES || depth > MAX_OPML_DEPTH) {
            throw new Error("OPML 结构过深或节点过多，已拒绝解析。");
          }
          for (const child of node.children) {
            walk(child, depth + 1);
          }
        }
        walk(root, 1);
      }

      function setOpmlStatus(msg, kind) {
        opmlStatus.textContent = msg;
        opmlStatus.className = "status" + (kind ? " " + kind : "");
        opmlStatus.hidden = !msg;
      }

      function resolveEntryTargetUrl(entry) {
        if (entry.mode === "hosted" && entry.hostedId) {
          const match = feeds.find((f) => f.id === entry.hostedId);
          return match ? match.rssUrl : null;
        }
        if (entry.mode === "custom" && entry.customId) {
          return catalog.baseUrl + "/apple/" + entry.customId + ".xml";
        }
        return null;
      }

      function updateOpmlSummary() {
        const readyCount = opmlEntries.filter((e) => Boolean(resolveEntryTargetUrl(e))).length;
        const pendingCount = opmlEntries.length - readyCount;
        exportOpmlBtn.disabled = !opmlDoc || readyCount === 0;
        setOpmlStatus(
          "共读取 " + totalOutlineCount + " 个订阅：发现 " + opmlEntries.length + " 个受阻小宇宙源（" + readyCount + " 个已映射可导出替换，" + pendingCount + " 个待指定），" + openFeedCount + " 个开放源保持不变。",
          readyCount > 0 ? "ok" : "",
        );
      }

      function renderOpmlList() {
        opmlList.textContent = "";
        for (const entry of opmlEntries) {
          const row = document.createElement("div");
          row.className = "opml-row";

          const top = document.createElement("div");
          top.className = "opml-row-top";

          const nameEl = document.createElement("strong");
          nameEl.textContent = entry.title;
          top.appendChild(nameEl);

          const badge = document.createElement("span");
          const targetUrl = resolveEntryTargetUrl(entry);
          if (entry.matchKind === "exact-url" && entry.mode === "hosted") {
            badge.className = "badge badge-ok";
            badge.textContent = "已精确匹配原 RSS";
          } else if (entry.matchKind === "title" && entry.mode === "hosted") {
            badge.className = "badge badge-ok";
            badge.textContent = "已按节目名匹配";
          } else if (targetUrl) {
            badge.className = "badge badge-ok";
            badge.textContent = "已指定替换地址";
          } else {
            badge.className = "badge badge-warn";
            badge.textContent = "未映射";
          }
          top.appendChild(badge);
          row.appendChild(top);

          const urlEl = document.createElement("div");
          urlEl.className = "hint mono";
          urlEl.textContent = targetUrl ? entry.xmlUrl + " → " + targetUrl : entry.xmlUrl;
          row.appendChild(urlEl);

          const ctrl = document.createElement("div");
          ctrl.className = "opml-map-controls";

          const sel = document.createElement("select");
          sel.className = "opml-select";
          sel.setAttribute("aria-label", entry.title + " 的替换目标");

          const skipOpt = document.createElement("option");
          skipOpt.value = "skip";
          skipOpt.textContent = "暂不替换（保留原地址）";
          sel.appendChild(skipOpt);

          for (const f of feeds) {
            const opt = document.createElement("option");
            opt.value = "hosted:" + f.id;
            opt.textContent = "替换为已托管：" + f.title + "（ID " + f.id + "）";
            if (entry.mode === "hosted" && entry.hostedId === f.id) {
              opt.selected = true;
            }
            sel.appendChild(opt);
          }

          const customOpt = document.createElement("option");
          customOpt.value = "custom";
          customOpt.textContent = "手动填入 Apple Podcasts 链接或 ID";
          if (entry.mode === "custom") {
            customOpt.selected = true;
          }
          sel.appendChild(customOpt);

          ctrl.appendChild(sel);

          if (entry.mode === "custom") {
            const customInput = document.createElement("input");
            customInput.type = "text";
            customInput.className = "opml-custom-input";
            customInput.placeholder = "粘贴 Apple 链接或数字 ID";
            customInput.value = entry.customRaw || "";
            customInput.setAttribute("aria-label", entry.title + " 的 Apple Podcasts 链接或 ID");
            customInput.addEventListener("input", () => {
              entry.customRaw = customInput.value;
              entry.customId = parseAppleInput(customInput.value);
              const nextUrl = resolveEntryTargetUrl(entry);
              urlEl.textContent = nextUrl ? entry.xmlUrl + " → " + nextUrl : entry.xmlUrl;
              badge.className = nextUrl ? "badge badge-ok" : "badge badge-warn";
              badge.textContent = nextUrl ? "已指定替换地址（记得在 Actions 添加）" : "请输入有效 Apple ID";
              updateOpmlSummary();
            });
            ctrl.appendChild(customInput);

            const addLink = document.createElement("a");
            addLink.className = "btn-link btn-secondary btn-sm";
            addLink.href = catalog.workflowUrl;
            addLink.target = "_blank";
            addLink.rel = "noopener noreferrer";
            addLink.textContent = "前往添加";
            ctrl.appendChild(addLink);
          }

          sel.addEventListener("change", () => {
            const val = sel.value;
            if (val === "skip") {
              entry.mode = "skip";
              entry.hostedId = null;
              entry.matchKind = "manual";
            } else if (val === "custom") {
              entry.mode = "custom";
              entry.hostedId = null;
              entry.matchKind = "manual";
            } else if (val.startsWith("hosted:")) {
              entry.mode = "hosted";
              entry.hostedId = val.slice("hosted:".length);
              entry.matchKind = "manual";
            }
            renderOpmlList();
            updateOpmlSummary();
          });

          row.appendChild(ctrl);
          opmlList.appendChild(row);
        }
        opmlList.hidden = opmlEntries.length === 0;
      }

      async function handleOpmlFile(file) {
        if (!file) return;
        if (file.size > MAX_OPML_BYTES) {
          setOpmlStatus("文件超过 2 MB 上限，无法解析。", "error");
          return;
        }
        const text = await file.text();
        if (/<!\\s*(?:DOCTYPE|ENTITY)\\b/i.test(text)) {
          setOpmlStatus("检测到不支持的 XML DTD 或实体声明，已拒绝解析。", "error");
          return;
        }
        const doc = new DOMParser().parseFromString(text, "application/xml");
        if (doc.querySelector("parsererror")) {
          setOpmlStatus("OPML 文件格式有误，无法解析。", "error");
          return;
        }
        try {
          validateXmlTreeLimits(doc.documentElement);
        } catch (err) {
          setOpmlStatus(err.message, "error");
          return;
        }

        const outlines = Array.from(doc.querySelectorAll("outline[xmlUrl]"));
        if (!outlines.length) {
          setOpmlStatus("未在 OPML 中找到带 xmlUrl 的播客订阅。", "error");
          return;
        }

        const hostedByUrl = new Map();
        const hostedByTitle = new Map();
        for (const f of feeds) {
          if (f.originalFeedUrl) {
            hostedByUrl.set(normalizeFeedUrl(f.originalFeedUrl), f);
          }
          const tKey = normalizeTitle(f.title || "");
          if (tKey) {
            const list = hostedByTitle.get(tKey) || [];
            list.push(f);
            hostedByTitle.set(tKey, list);
          }
        }

        opmlDoc = doc;
        opmlEntries = [];
        openFeedCount = 0;
        totalOutlineCount = outlines.length;

        for (const node of outlines) {
          const xmlUrl = node.getAttribute("xmlUrl") || "";
          const title = node.getAttribute("text") || node.getAttribute("title") || xmlUrl;
          if (!isXiaoyuzhouFeed(xmlUrl)) {
            openFeedCount += 1;
            continue;
          }

          const urlMatch = hostedByUrl.get(normalizeFeedUrl(xmlUrl));
          const titleCandidates = hostedByTitle.get(normalizeTitle(title)) || [];
          const uniqueTitleMatch = !urlMatch && titleCandidates.length === 1 ? titleCandidates[0] : null;
          const matched = urlMatch || uniqueTitleMatch;

          opmlEntries.push({
            title,
            xmlUrl,
            mode: matched ? "hosted" : "skip",
            hostedId: matched ? matched.id : null,
            customRaw: "",
            customId: null,
            matchKind: urlMatch ? "exact-url" : uniqueTitleMatch ? "title" : "none",
          });
        }

        if (opmlEntries.length === 0) {
          opmlControls.hidden = true;
          opmlList.hidden = true;
          setOpmlStatus("共读取 " + outlines.length + " 个订阅，全部为开放 RSS，无需替换。", "ok");
          return;
        }

        opmlControls.hidden = false;
        renderOpmlList();
        updateOpmlSummary();
      }

      pickOpmlBtn.addEventListener("click", () => opmlFileInput.click());
      opmlFileInput.addEventListener("change", () => {
        if (opmlFileInput.files && opmlFileInput.files[0]) {
          handleOpmlFile(opmlFileInput.files[0]);
        }
      });

      dropzone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropzone.classList.add("dragover");
      });
      dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
      dropzone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropzone.classList.remove("dragover");
        if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) {
          handleOpmlFile(e.dataTransfer.files[0]);
        }
      });

      exportOpmlBtn.addEventListener("click", () => {
        if (!opmlDoc) return;
        const replaceMap = new Map();
        for (const entry of opmlEntries) {
          const nextUrl = resolveEntryTargetUrl(entry);
          if (nextUrl) replaceMap.set(entry.xmlUrl, nextUrl);
        }
        if (replaceMap.size === 0) return;

        const cloned = opmlDoc.cloneNode(true);
        let replaced = 0;
        for (const node of cloned.querySelectorAll("outline[xmlUrl]")) {
          const oldUrl = node.getAttribute("xmlUrl") || "";
          const nextUrl = replaceMap.get(oldUrl);
          if (nextUrl) {
            node.setAttribute("xmlUrl", nextUrl);
            replaced += 1;
          }
        }
        const xmlText = new XMLSerializer().serializeToString(cloned);
        const blob = new Blob([xmlText], { type: "text/x-opml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "snipd-fixed.opml";
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        setOpmlStatus("已导出 snipd-fixed.opml，共替换 " + replaced + " 个受阻订阅。", "ok");
      });
    })();
  </script>
</body>
</html>`;
}
