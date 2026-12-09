window.chatWidget = window.chatWidget || {};
// The backend serves this file, so its address is where the script came from (override: window.SHOPIFY_CHAT_API_BASE).
window.chatWidget.apiBase = window.SHOPIFY_CHAT_API_BASE ||
  (document.currentScript && document.currentScript.src ? new URL(document.currentScript.src).origin : window.chatWidget.apiBase || "");
// Bumped when the dashboard preview relies on new widget features (preview mode, update()).
window.chatWidget.version = 3;

window.chatWidget.load = async function (chatWidgetConfig) {
  // If only id is provided, fetch the chat's settings from our backend.
  if (chatWidgetConfig && chatWidgetConfig.id && (!chatWidgetConfig.name || !chatWidgetConfig.theme)) {
    try {
      const res = await fetch(window.chatWidget.apiBase + "/widget/config/" + encodeURIComponent(chatWidgetConfig.id));
      if (!res.ok) {
        console.error("Chat settings unavailable:", res.status);
        return;
      }
      const data = await res.json();
      chatWidgetConfig = {
        id: chatWidgetConfig.id,
        companyId: chatWidgetConfig.id,
        name: data.name,
        logo: data.logo,
        starterMessage: data.starter_message,
        theme: data.header_color ? { header: data.header_color } : {},
        quickReplies: data.quick_replies || [],
        fallback: data.fallback || {},
        preview: chatWidgetConfig.preview,
        sessionId: chatWidgetConfig.sessionId,
      };
    } catch (e) {
      console.error("Chat settings fetch failed:", e);
      return;
    }
  }
  // Header text color is picked automatically from the brand color, so any
  // theme.headerText passed in (or stored in chatbot_config) is ignored.
  chatWidgetConfig.theme = Object.assign({
    header: '#17736F',
    secondary: '#E5E7EB',
    backgroundAndTextColor: { background: '#F8FAFC', text: '#0F172A', secondary: '#E5E7EB' },
    userMessageBg: '#D4D4D8',
    descriptionText: '#64748B',
  }, chatWidgetConfig.theme);

  // Black or white, whichever has more contrast on the brand color (WCAG luminance).
  function onColor(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#FFFFFF';
    const [r, g, b] = m[1].match(/.{2}/g).map((h) => {
      const v = parseInt(h, 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#0F172A' : '#FFFFFF';
  }

  function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function initials(name) {
    return (name || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || 'AI';
  }

  function timeOf(value) {
    return (value ? new Date(value) : new Date()).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  }

  (function () {
    // Inject the CSS. Everything is scoped under #chat-widget-container so the
    // widget neither depends on nor leaks into the host page's styles.
    const style = document.createElement("style");
    style.innerHTML = `
    #chat-widget-container {
      --cw-brand: #17736F;
      --cw-on: #FFFFFF;
      position: fixed;
      bottom: 20px;
      right: 20px;
      z-index: 2147483647;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.45;
      color: #0F172A;
    }
    #chat-widget-container *, #chat-widget-container *::before, #chat-widget-container *::after {
      box-sizing: border-box;
    }
    #chat-widget-container .hidden {
      display: none !important;
    }
    #chat-widget-container button {
      font: inherit;
      margin: 0;
    }
    /* Closed: a 3D speech bubble with a friendly face (drawn in CHAT_ICON_SVG). Open: a round close button. */
    #chat-bubble {
      position: relative;
      width: 64px;
      height: 64px;
      color: var(--cw-on);
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      perspective: 400px;
      border-radius: 50%;
    }
    #chat-bubble:focus-visible { outline: 2px solid #0F172A; outline-offset: 2px; }
    #chat-bubble .cw-face { width: 64px; height: 64px; overflow: visible; transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1); }
    #chat-bubble:hover .cw-face { transform: rotateX(12deg) rotateY(-16deg) translateY(-3px); }
    #chat-bubble .cw-face * { transform-box: view-box; }
    #chat-bubble .cw-body { animation: cw-bob 3.2s ease-in-out infinite; }
    #chat-bubble .cw-shadow { transform-origin: 34px 59px; opacity: 0.18; animation: cw-shade 3.2s ease-in-out infinite; }
    #chat-bubble .cw-eyes { transform-origin: 32px 28px; animation: cw-blink 4.5s infinite; }
    #chat-bubble:hover .cw-eyes { animation: none; transform: scaleY(0.7) translateY(-1px); }
    #chat-bubble.cw-open {
      width: 60px;
      height: 60px;
      background: radial-gradient(circle at 30% 22%, rgba(255, 255, 255, 0.2), rgba(255, 255, 255, 0) 58%), var(--cw-brand);
      box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.18), 0 10px 24px -8px rgba(15, 23, 42, 0.45);
      transition: transform 0.2s;
    }
    #chat-bubble.cw-open:hover { transform: scale(1.06); }
    #chat-bubble > svg { animation: cw-pop 0.25s ease-out; }
    @keyframes cw-pop { from { transform: scale(0.6); opacity: 0; } }
    @keyframes cw-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-1.6px); } }
    @keyframes cw-shade { 0%, 100% { transform: scale(1); opacity: 0.18; } 50% { transform: scale(0.88); opacity: 0.12; } }
    @keyframes cw-blink { 0%, 92%, 100% { transform: scaleY(1); } 95% { transform: scaleY(0.1); } }
    @media (prefers-reduced-motion: reduce) {
      #chat-bubble *, #chat-bubble > svg { animation: none !important; transition: none !important; }
    }
    #chat-badge {
      position: absolute;
      top: 2px;
      right: 0;
      min-width: 20px;
      height: 20px;
      padding: 0 5px;
      border-radius: 10px;
      background: #DC2626;
      color: #FFFFFF;
      border: 2px solid #FFFFFF;
      font-size: 11px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
    }
    #chat-peek {
      position: absolute;
      right: 0;
      bottom: 72px;
      width: 260px;
      max-width: calc(100vw - 40px);
      display: flex;
      gap: 8px;
      padding: 10px 12px;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 14px;
      box-shadow: 0 10px 24px -8px rgba(15, 23, 42, 0.35);
      cursor: pointer;
      text-align: left;
    }
    #chat-peek b { display: block; font-size: 12.5px; }
    #chat-peek span.chat-peek-text {
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
      font-size: 12.5px;
      color: #475569;
    }
    /* #chat-header #end-chat: must out-rank "#chat-header button" (the 32px icon buttons). */
    #chat-header #end-chat {
      width: auto;
      height: 28px;
      flex-shrink: 0;
      white-space: nowrap;
      border: 1px solid currentColor;
      background: transparent;
      color: var(--cw-on);
      border-radius: 999px;
      padding: 0 12px;
      font-size: 12px;
      font-weight: 600;
      line-height: 1;
      cursor: pointer;
    }
    #chat-header #end-chat:hover {
      background: rgba(127, 127, 127, 0.2);
    }
    #chat-notice {
      margin: 0 12px 8px;
      padding: 9px 11px;
      border-radius: 10px;
      background: #FEF9C3;
      border: 1px solid #FDE68A;
      color: #0F172A;
      font-size: 12.5px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    #chat-notice b { font-variant-numeric: tabular-nums; }
    #chat-notice .row { display: flex; flex-wrap: wrap; gap: 8px; }
    #chat-notice .row:empty { display: none; }
    #chat-notice button {
      border: 0;
      background: var(--cw-brand);
      color: var(--cw-on);
      border-radius: 8px;
      padding: 5px 10px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }
    #chat-notice button.ghost { background: transparent; color: #0F172A; border: 1px solid #CBD5E1; }
    #end-chat:focus-visible, #chat-notice button:focus-visible { outline: 2px solid #0F172A; outline-offset: 2px; }
    .chat-choices {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      padding-left: 40px;
    }
    .chat-choices button {
      border: 1px solid var(--cw-brand);
      background: #FFFFFF;
      color: #0F172A;
      border-radius: 999px;
      padding: 6px 12px;
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .chat-choices button:hover { background: #F1F5F9; }
    .chat-choices button:focus-visible { outline: 2px solid #0F172A; outline-offset: 2px; }
    .chat-choices button[role="checkbox"]::before {
      content: "";
      width: 13px;
      height: 13px;
      border: 1.5px solid #94A3B8;
      border-radius: 3px;
      box-sizing: border-box;
      flex-shrink: 0;
    }
    .chat-choices button[aria-checked="true"]::before {
      border-color: var(--cw-brand);
      background: var(--cw-brand) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2l2.3 2.3 4.7-4.9' fill='none' stroke='white' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E") center / 11px no-repeat;
    }
    .chat-choices button.chat-choices-send {
      background: var(--cw-brand);
      color: var(--cw-on);
      font-weight: 600;
    }
    .chat-choices button:disabled { opacity: 0.5; cursor: default; }
    .chat-tip {
      align-self: center;
      max-width: 90%;
      text-align: center;
      font-size: 11.5px;
      color: #64748B;
    }
    .chat-joined {
      align-self: center;
      font-size: 11.5px;
      color: #64748B;
      background: #F1F5F9;
      border-radius: 999px;
      padding: 3px 10px;
    }
    #chat-popup {
      display: flex;
      height: 520px;
      max-height: calc(100vh - 110px);
      width: 380px;
      max-width: calc(100vw - 40px);
      background: #F8FAFC;
      border-radius: 18px;
      box-shadow: 0 22px 50px -14px rgba(15, 23, 42, 0.38);
      overflow: hidden;
      flex-direction: column;
      position: absolute;
      bottom: 76px;
      right: 0;
    }
    #chat-header {
      background: var(--cw-brand);
      color: var(--cw-on);
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 10px 12px 14px;
    }
    #chat-header .header-icon {
      display: flex;
      flex-shrink: 0;
    }
    #chat-header .header-icon svg {
      width: 18px;
      height: 18px;
    }
    #chat-header .header-avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      flex-shrink: 0;
      overflow: hidden;
      display: flex;
      align-items: center;
      justify-content: center;
      background: rgba(127, 127, 127, 0.25);
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.55);
      font-weight: 700;
      font-size: 12px;
    }
    #chat-header .header-avatar img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      background: #FFFFFF;
    }
    #chat-header .header-brand {
      flex: 1;
      min-width: 0;
    }
    #chat-header .header-title {
      display: block;
      font-weight: 700;
      font-size: 15px;
      line-height: 1.25;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #chat-header .header-status {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      opacity: 0.88;
    }
    #chat-header .header-status i {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #22C55E;
      box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.6);
    }
    #chat-header button {
      background: transparent;
      border: none;
      color: inherit;
      cursor: pointer;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    #chat-header button:hover {
      background: rgba(127, 127, 127, 0.2);
    }
    #chat-header button svg {
      width: 18px;
      height: 18px;
    }
    @media (min-width: 481px) {
      #chat-popup.chat-expanded {
        position: fixed;
        top: 5vh;
        left: 50%;
        right: auto;
        bottom: auto;
        transform: translateX(-50%);
        width: min(760px, 92vw);
        max-width: none;
        height: 88vh;
        max-height: 88vh;
      }
    }
    #chat-messages {
      flex: 1;
      padding: 16px 14px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      scrollbar-width: thin;
    }
    .chat-message-row {
      display: flex;
      align-items: flex-end;
      gap: 8px;
      max-width: 88%;
    }
    .chat-message-row.is-user {
      align-self: flex-end;
      justify-content: flex-end;
    }
    .chat-message-col {
      min-width: 0;
      display: flex;
      flex-direction: column;
    }
    .chat-message-time {
      font-size: 10.5px;
      color: #94A3B8;
      margin-top: 3px;
      padding: 0 4px;
    }
    .is-user .chat-message-time {
      text-align: right;
    }
    .chat-message-bot {
      background: #FFFFFF;
      color: #0F172A;
      border: 1px solid #E2E8F0;
      border-radius: 14px 14px 14px 4px;
      padding: 9px 12px;
      min-width: 0;
      overflow-wrap: break-word;
    }
    .chat-message-bot h1, .chat-message-bot h2, .chat-message-bot h3,
    .chat-message-bot h4, .chat-message-bot h5, .chat-message-bot h6 {
      margin: 10px 0 6px;
      font-weight: 700;
      line-height: 1.3;
    }
    .chat-message-bot h1 { font-size: 1.2rem; }
    .chat-message-bot h2 { font-size: 1.12rem; }
    .chat-message-bot h3 { font-size: 1.06rem; }
    .chat-message-bot h4, .chat-message-bot h5, .chat-message-bot h6 { font-size: 1rem; }
    .chat-message-bot > *:first-child { margin-top: 0; }
    .chat-message-bot > *:last-child { margin-bottom: 0; }
    .chat-message-bot p {
      margin: 0 0 8px;
      line-height: 1.45;
    }
    .chat-message-bot ul, .chat-message-bot ol {
      margin: 4px 0 8px;
      padding-left: 20px;
    }
    .chat-message-bot li {
      margin-bottom: 4px;
      line-height: 1.4;
    }
    .chat-message-bot li > ul, .chat-message-bot li > ol {
      margin-top: 4px;
    }
    .chat-message-bot strong { font-weight: 700; }
    .chat-message-bot code {
      background: rgba(0,0,0,0.08);
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 0.9em;
    }
    .chat-message-bot pre {
      background: rgba(0,0,0,0.08);
      padding: 10px;
      border-radius: 6px;
      overflow-x: auto;
      margin: 4px 0 8px;
    }
    .chat-message-bot pre code {
      background: transparent;
      padding: 0;
    }
    .chat-message-bot a {
      color: inherit;
      text-decoration: underline;
    }
    .chat-message-bot blockquote {
      margin: 4px 0 8px;
      padding-left: 10px;
      border-left: 3px solid rgba(0,0,0,0.15);
      opacity: 0.85;
    }
    .chat-message-bot hr {
      border: none;
      border-top: 1px solid rgba(0,0,0,0.1);
      margin: 8px 0;
    }
    .chat-message-bot img {
      max-width: 100%;
    }
    .chat-message-user {
      background: var(--cw-brand);
      color: var(--cw-on);
      border-radius: 14px 14px 4px 14px;
      padding: 9px 12px;
      overflow-wrap: break-word;
      white-space: pre-wrap;
    }
    .chat-avatar {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      border-radius: 50%;
      object-fit: cover;
      margin-bottom: 18px;
    }
    #chat-typing-indicator .chat-avatar {
      margin-bottom: 0;
    }
    .chat-agent-avatar {
      display: flex;
      align-items: center;
      justify-content: center;
      background: #7C3AED;
      color: #FFFFFF;
      font-size: 11px;
      font-weight: 700;
    }
    .chat-message-label {
      font-size: 10.5px;
      font-weight: 600;
      color: #7C3AED;
      margin-bottom: 2px;
      padding: 0 4px;
    }
    .chat-restored {
      align-self: center;
      font-size: 11.5px;
      font-weight: 600;
      color: #64748B;
    }
    .chat-loading {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .chat-loading i {
      display: block;
      height: 34px;
      border-radius: 12px;
      background: linear-gradient(90deg, #EEF2F6, #F8FAFC, #EEF2F6);
      background-size: 200% 100%;
      animation: chat-shimmer 1.1s infinite;
    }
    @keyframes chat-shimmer {
      to { background-position: -200% 0; }
    }
    .chat-typing {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 12px 14px;
    }
    .chat-typing-dot {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #94A3B8;
      opacity: 0.5;
      animation: chat-typing-bounce 1.2s infinite ease-in-out;
    }
    .chat-typing-dot:nth-child(2) { animation-delay: 0.15s; }
    .chat-typing-dot:nth-child(3) { animation-delay: 0.3s; }
    @keyframes chat-typing-bounce {
      0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
      30% { transform: translateY(-4px); opacity: 1; }
    }
    @media (prefers-reduced-motion: reduce) {
      .chat-typing-dot, .chat-loading i { animation: none; }
    }
    #chat-input-container {
      background: #FFFFFF;
      border-top: 1px solid #E2E8F0;
      padding: 10px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #chat-input {
      flex: 1;
      min-width: 0;
      border: 1px solid #E2E8F0;
      border-radius: 20px;
      padding: 9px 13px;
      outline: none;
      font: inherit;
      color: #0F172A;
      background: #F8FAFC;
    }
    #chat-input:focus {
      border-color: var(--cw-brand);
      box-shadow: 0 0 0 2px var(--cw-brand);
    }
    #chat-attach {
      background: transparent;
      border: none;
      cursor: pointer;
      color: #64748B;
      width: 34px;
      height: 34px;
      border-radius: 8px;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    #chat-attach:hover {
      background: #F1F5F9;
    }
    #chat-submit {
      background: var(--cw-brand);
      color: var(--cw-on);
      border: none;
      border-radius: 50%;
      width: 38px;
      height: 38px;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
      transition: filter 0.2s;
    }
    #chat-submit:hover {
      filter: brightness(0.92);
    }
    .braxeno-tag {
      text-align: center;
      padding: 5px 0 7px;
      font-size: 11px;
      color: #94A3B8;
      background: #FFFFFF;
    }
    .braxeno-tag a {
      color: inherit;
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .braxeno-tag a:hover b, .braxeno-tag a:focus-visible b { text-decoration: underline; }
    .braxeno-tag img { width: 12px; height: 12px; }
    .braxeno-tag b {
      color: #12343B;
      font-weight: 700;
      letter-spacing: 0.04em;
    }
    .braxeno-tag b i { font-style: normal; color: #A8673A; }
    @media (max-width: 480px) {
      #expand-popup {
        display: none !important;
      }
      #chat-widget-container {
        bottom: 16px;
        right: 16px;
      }
      #chat-popup {
        position: fixed;
        top: 0;
        right: 0;
        bottom: 0;
        left: 0;
        width: 100%;
        max-width: none;
        height: 100%;
        max-height: 100%;
        border-radius: 0;
      }
    }
    `;

    document.head.appendChild(style);

    // Icons for the expand/collapse toggle button
    const EXPAND_ICON_SVG = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="15 3 21 3 21 9"></polyline>
        <polyline points="9 21 3 21 3 15"></polyline>
        <line x1="21" y1="3" x2="14" y2="10"></line>
        <line x1="3" y1="21" x2="10" y2="14"></line>
      </svg>
    `;
    const COLLAPSE_ICON_SVG = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="4 14 10 14 10 20"></polyline>
        <polyline points="20 10 14 10 14 4"></polyline>
        <line x1="14" y1="10" x2="21" y2="3"></line>
        <line x1="3" y1="21" x2="10" y2="14"></line>
      </svg>
    `;

    // 3D speech bubble with a friendly face. Shading is white/black overlays on the brand colour, so it suits any brand.
    const CHAT_ICON_SVG = `
      <svg class="cw-face" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <linearGradient id="cwf-shade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".3"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>
          <linearGradient id="cwf-rim" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
          <radialGradient id="cwf-shine"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
          <clipPath id="cwf-clip"><path d="M32 8C46.4 8 56 17.3 56 29S46.4 50 32 50c-2.9 0-5.6-.35-8.1-1L13 54.5c-1 .5-2.1-.4-1.8-1.5l2.1-7.6C10 41.7 8 35.8 8 29 8 17.3 17.6 8 32 8z"/></clipPath>
          <filter id="cwf-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="2.4"/></filter>
        </defs>
        <ellipse class="cw-shadow" cx="34" cy="59" rx="18" ry="3.2" fill="#0F172A" filter="url(#cwf-blur)"/>
        <g class="cw-body">
          <path d="M32 8C46.4 8 56 17.3 56 29S46.4 50 32 50c-2.9 0-5.6-.35-8.1-1L13 54.5c-1 .5-2.1-.4-1.8-1.5l2.1-7.6C10 41.7 8 35.8 8 29 8 17.3 17.6 8 32 8z" style="fill:var(--cw-brand)"/>
          <path d="M32 8C46.4 8 56 17.3 56 29S46.4 50 32 50c-2.9 0-5.6-.35-8.1-1L13 54.5c-1 .5-2.1-.4-1.8-1.5l2.1-7.6C10 41.7 8 35.8 8 29 8 17.3 17.6 8 32 8z" fill="url(#cwf-shade)"/>
          <path d="M32 8C46.4 8 56 17.3 56 29S46.4 50 32 50c-2.9 0-5.6-.35-8.1-1L13 54.5c-1 .5-2.1-.4-1.8-1.5l2.1-7.6C10 41.7 8 35.8 8 29 8 17.3 17.6 8 32 8z" fill="none" stroke="url(#cwf-rim)" stroke-width="3.2" clip-path="url(#cwf-clip)"/>
          <ellipse cx="23" cy="16.5" rx="10" ry="4" fill="url(#cwf-shine)" transform="rotate(-20 23 16.5)"/>
          <g transform="translate(0 1.2)" opacity=".2"><g class="cw-eyes"><ellipse cx="25" cy="27" rx="2.9" ry="3.8" fill="#000"/><ellipse cx="39" cy="27" rx="2.9" ry="3.8" fill="#000"/></g><path d="M26.8 35.2q5.2 4.4 10.4 0" fill="none" stroke="#000" stroke-width="2.6" stroke-linecap="round"/></g>
          <g><g class="cw-eyes"><ellipse cx="25" cy="27" rx="2.9" ry="3.8" style="fill:var(--cw-on)"/><ellipse cx="39" cy="27" rx="2.9" ry="3.8" style="fill:var(--cw-on)"/></g><path d="M26.8 35.2q5.2 4.4 10.4 0" fill="none" style="stroke:var(--cw-on)" stroke-width="2.6" stroke-linecap="round"/></g>
        </g>
      </svg>
    `;
    const BUBBLE_CLOSE_SVG = `
      <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round">
        <path d="M6 6l12 12M18 6L6 18"/>
      </svg>
    `;
    const API_BASE = window.chatWidget.apiBase;
    const BOT_AVATAR = API_BASE + "/bot-avatar.jpg";
    // Braxeno's 32px site icon, inline so the footer never depends on another server.
    const BRAXENO_ICON = "data:image/png;base64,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";

    // Create chat widget container
    const chatWidgetContainer = document.createElement("div");
    chatWidgetContainer.id = "chat-widget-container";
    document.body.appendChild(chatWidgetContainer);

    // Inject the HTML (name and logo are filled in by applyConfig below)
    chatWidgetContainer.innerHTML = `
      <div id="chat-peek" class="hidden" role="button" tabindex="0" aria-label="Open new message"></div>
      <div id="chat-bubble" role="button" tabindex="0" aria-label="Open chat">
${CHAT_ICON_SVG}
      </div>
      <div id="chat-popup" class="hidden" role="dialog" aria-label="Chat">
        <div id="chat-header">
          <span class="header-icon" aria-hidden="true">
            <svg xmlns="http://www.w3.org/2000/svg" fill="currentColor" viewBox="0 0 24 24">
              <path d="M6.62 10.79a15.053 15.053 0 006.59 6.59l2.2-2.2a1 1 0 011.11-.21c1.21.49 2.53.76 3.88.76a1 1 0 011 1v3.5a1 1 0 01-1 1C10.28 22.24 1.76 13.72 1.76 3a1 1 0 011-1H6.3a1 1 0 011 1c0 1.35.27 2.67.76 3.88a1 1 0 01-.21 1.11l-2.23 2.2z"/>
            </svg>
          </span>
          <span class="header-avatar" id="chat-header-avatar"></span>
          <div class="header-brand">
            <span class="header-title" id="chat-header-title"></span>
            <span class="header-status" id="chat-header-status"><i></i>AI assistant</span>
          </div>
          <button id="end-chat" class="hidden" type="button">End chat</button>
          <button id="expand-popup" title="Expand chat" aria-label="Expand chat">${EXPAND_ICON_SVG}</button>
          <button id="close-popup" aria-label="Close chat">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div id="chat-messages" aria-live="polite"></div>
        <div id="chat-notice" class="hidden"><span></span><span class="row"></span></div>
        <div id="chat-input-container">
          <button id="chat-attach" aria-label="Attach">
            <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 15v4a2 2 0 01-2 2H7a2 2 0 01-2-2V7a2 2 0 012-2h4" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M16 5l5 5-5 5" />
            </svg>
          </button>
          <input type="text" id="chat-input" placeholder="Type a message..." aria-label="Message" autocomplete="off">
          <button id="chat-submit" aria-label="Send">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M2.01 21L23 12 2.01 3 2 10l15 2-15 2z"/>
            </svg>
          </button>
        </div>
        <div class="braxeno-tag">
          <a href="https://braxeno.co/" target="_blank" rel="noopener">Powered by <img src="${BRAXENO_ICON}" alt=""><b>BRA<i>X</i>ENO</b></a>
        </div>
      </div>
    `;

    // Add event listeners
    const chatInput = document.getElementById("chat-input");
    const chatSubmit = document.getElementById("chat-submit");
    const chatMessages = document.getElementById("chat-messages");
    const chatBubble = document.getElementById("chat-bubble");
    const closePopup = document.getElementById("close-popup");
    const expandPopup = document.getElementById("expand-popup");
    const chatPeek = document.getElementById("chat-peek");
    const headerStatus = document.getElementById("chat-header-status");
    let starterElement = null;

    // Applies name, logo, brand color and welcome message. Also used by
    // chatWidget.update() so the dashboard's live preview can restyle the
    // widget without reloading it (and losing the test conversation).
    function applyConfig() {
      const brand = chatWidgetConfig.theme.header;
      chatWidgetContainer.style.setProperty("--cw-brand", brand);
      chatWidgetContainer.style.setProperty("--cw-on", onColor(brand));
      const name = chatWidgetConfig.name || "Chat";
      const title = document.getElementById("chat-header-title");
      title.textContent = name;
      title.title = name;
      const avatar = document.getElementById("chat-header-avatar");
      avatar.textContent = initials(name);
      if (chatWidgetConfig.logo) {
        const img = document.createElement("img");
        img.src = chatWidgetConfig.logo;
        img.alt = "";
        img.onerror = function () { img.remove(); };
        avatar.textContent = "";
        avatar.appendChild(img);
      }
      if (starterElement) {
        starterElement.querySelector(".chat-message-bot").innerHTML = renderMarkdown(starterText());
        showQuickReplies();
      }
    }

    // The owner's quick-reply buttons, under the welcome message until the shopper's first message.
    function showQuickReplies() {
      chatMessages.querySelectorAll(".chat-quick").forEach(function (el) { el.remove(); });
      const options = (chatWidgetConfig.quickReplies || []).filter(Boolean);
      if (options.length && !chatMessages.querySelector(".is-user")) showChoices({ options: options, quick: true });
    }

    function starterText() {
      return chatWidgetConfig.starterMessage || "Hi! How can I help you today?";
    }

    window.chatWidget.update = function (changes) {
      chatWidgetConfig = Object.assign({}, chatWidgetConfig, changes, {
        theme: Object.assign({}, chatWidgetConfig.theme, changes && changes.theme),
      });
      applyConfig();
    };

    chatSubmit.addEventListener("click", function () {
      const message = chatInput.value.trim();
      if (!message) return;

      chatInput.value = "";

      onUserRequest(message);
    });

    chatInput.addEventListener("keyup", function (event) {
      if (event.key === "Enter") {
        chatSubmit.click();
      }
    });

    chatBubble.addEventListener("click", function () {
      togglePopup();
    });
    chatBubble.addEventListener("keydown", function (event) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        togglePopup();
      }
    });

    closePopup.addEventListener("click", function () {
      togglePopup();
    });

    expandPopup.addEventListener("click", function () {
      const chatPopup = document.getElementById("chat-popup");
      const isExpanded = chatPopup.classList.toggle("chat-expanded");
      expandPopup.innerHTML = isExpanded ? COLLAPSE_ICON_SVG : EXPAND_ICON_SVG;
      expandPopup.title = isExpanded ? "Collapse chat" : "Expand chat";
      expandPopup.setAttribute("aria-label", expandPopup.title);
    });

    let starterMessageShown = false;
    let historyChecked = false;
    function togglePopup() {
      const chatPopup = document.getElementById("chat-popup");
      const isOpen = !chatPopup.classList.toggle("hidden");
      if (isOpen) {
        unreadCount = 0;
        needSeen = true;
        chatPeek.classList.add("hidden");
      }
      renderBubble();
      schedulePoll();
      // Remember for this tab, so an accidental reload reopens the chat.
      try { window.sessionStorage.setItem("chat_widget_open", isOpen ? "1" : ""); } catch (e) {}
      if (isOpen) {
        document.getElementById("chat-input").focus();
        // The conversation lives on the server: reload it on every open so a page
        // reload or an agent's reply from the inbox shows up. Preview chats start fresh.
        if (chatWidgetConfig.preview) {
          showStarter();
        } else {
          restoreHistory();
        }
      } else {
        // Collapse back to the small widget on next open
        chatPopup.classList.remove("chat-expanded");
        expandPopup.innerHTML = EXPAND_ICON_SVG;
        expandPopup.title = "Expand chat";
        expandPopup.setAttribute("aria-label", "Expand chat");
      }
    }

    let starterTimer = null;
    function showStarter() {
      if (starterMessageShown) return;
      starterMessageShown = true;
      starterTimer = setTimeout(function () {
        reply(starterText()).then(function (el) { starterElement = el; showQuickReplies(); });
      }, 1200);
    }

    // Session id for this chat. It is also the key to this visitor's history, so it
    // is random and stays in this browser only. The dashboard preview passes its own
    // so test chats never share a session with real website visitors.
    // A new chat gets a new id (see startNewChat), so each visit is its own conversation.
    function randomId(prefix) {
      // 128 random bits; getRandomValues also works on plain-http sites (randomUUID doesn't).
      return prefix + Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
    }
    let chatSessionId = chatWidgetConfig.sessionId || window.localStorage.getItem('chat_session_id');
    const returningVisitor = !!chatSessionId && !chatWidgetConfig.preview;
    if (!chatSessionId) {
      chatSessionId = randomId('web_');
      window.localStorage.setItem('chat_session_id', chatSessionId);
    }
    // Stays with this browser across chats so the team can see chats from the same computer
    // ("Same browser" in the inbox). Never shown to the AI.
    let deviceId = null;
    try {
      deviceId = window.localStorage.getItem('chat_device_id') || randomId('dev_');
      window.localStorage.setItem('chat_device_id', deviceId);
    } catch (e) {}

    // Redraws this chat's messages (a chat that has closed comes back empty: see startNewChat).
    async function restoreHistory() {
      const firstCheck = !historyChecked;
      historyChecked = true;
      if (document.getElementById("chat-typing-indicator")) return; // a reply is on its way
      if (firstCheck && !chatMessages.children.length) {
        chatMessages.innerHTML = '<div class="chat-loading" aria-label="Loading conversation"><i style="width:62%"></i><i style="width:45%;align-self:flex-end"></i><i style="width:70%"></i></div>';
      }
      let messages = null;
      try {
        const res = await historyRequest({ seen: true });
        if (res.stale) return;
        messages = res.messages;
        noteServerState(res);
        if (res.ended) return;
        schedulePoll();
      } catch (err) {
        console.error("Chat history error:", err);
      }
      const loading = chatMessages.querySelector(".chat-loading");
      if (loading) loading.remove();
      if (!messages || !messages.length) {
        showStarter();
        return;
      }
      if (document.getElementById("chat-typing-indicator")) return;
      if (!firstCheck && messages.length === shownFromServer) return; // nothing new
      await ensureMarkedLoaded().catch(function () {});
      chatMessages.innerHTML = '<div class="chat-restored">Continuing your conversation</div>';
      shownTeamReplies.clear();
      lastAgentShown = null;
      starterMessageShown = true;
      starterElement = await reply(starterText(), messages[0].created_at);
      for (const m of messages) {
        if (m.from === "visitor") addVisitorMessage(m.content, m.created_at);
        else if (m.from === "agent") await showTeamReply(m);
        else await reply(m.content, m.created_at);
      }
      shownFromServer = messages.length;
    }
    let shownFromServer = 0;

    // ---- Live team replies --------------------------------------------------
    // A team member answering from the inbox shows up here within a few seconds: the
    // widget asks our server for new team replies every 3s while open, every 15s while
    // closed, only while the page is visible, and only once this visitor has chatted.
    let pollSince = null; // server time up to which team replies have been fetched
    let pollTimer = null;
    let unreadCount = 0;
    let needSeen = false; // tell the server the visitor has seen the chat ("Seen" in the inbox)
    let lastAgentShown = null;
    const shownTeamReplies = new Set();

    // Signed-in customers: the site passes getIdentityToken, which returns a short-lived token it
    // signs (or null when nobody is signed in). It goes with every request so our server knows whose
    // chat this is; when it has expired the server says identity_expired and we fetch a new one.
    let identityToken; // undefined: not asked yet
    async function identityHeaders(refresh) {
      if (typeof chatWidgetConfig.getIdentityToken !== "function") return {};
      if (refresh || identityToken === undefined) {
        try { identityToken = (await chatWidgetConfig.getIdentityToken()) || null; } catch (e) { identityToken = null; }
      }
      return identityToken ? { "X-Chat-Identity": identityToken } : {};
    }
    // POST to our server: on identity_expired, once with a fresh token, then as signed out. A message
    // from someone not signed in asks the site again first (they may have just signed in).
    async function apiPost(path, body) {
      for (let attempt = 0; ; attempt++) {
        const fresh = attempt === 1 || (attempt === 0 && path === "/chatbot" && !identityToken);
        const headers = Object.assign({ "Content-Type": "application/json" }, attempt < 2 ? await identityHeaders(fresh) : {});
        const response = await fetch(API_BASE + path, { method: "POST", headers: headers, body: JSON.stringify(body) });
        const result = await response.json();
        if (!(result && result.identity_expired) || !headers["X-Chat-Identity"]) return { response: response, result: result };
        if (attempt === 1) identityToken = null;
      }
    }

    // res.stale: the visitor's chat was replaced (End chat / closed) while this was in flight, so
    // the answer is about the old chat and must be ignored.
    function historyRequest(extra) {
      const session = chatSessionId;
      return apiPost("/chatbot/history", Object.assign({ session_id: session, company_id: chatWidgetConfig.companyId }, extra)).then(function (r) {
        const res = r.result;
        if (res && session !== chatSessionId) res.stale = true;
        return res;
      });
    }

    function popupOpen() {
      return !document.getElementById("chat-popup").classList.contains("hidden");
    }

    // Header: "Sara · Team" while a team member handles the chat, else "AI assistant".
    function setHandler(name) {
      headerStatus.innerHTML = "<i></i>" + (name ? escapeHtml(name) + " &middot; Team" : "AI assistant");
    }

    // Poll only for a visitor with a recent chat (or who chats on this page).
    function noteServerState(res) {
      if (!res || !res.now || res.stale) return;
      if (res.ended) { startNewChat(null); return; }
      setHandler(res.handler);
      if (!pollSince && res.messages && res.messages.length) pollSince = res.now;
      applyPrivacy(res.privacy);
    }

    function renderBubble() {
      const open = popupOpen();
      chatBubble.classList.toggle("cw-open", open);
      chatBubble.innerHTML = (open ? BUBBLE_CLOSE_SVG : CHAT_ICON_SVG) +
        (!open && unreadCount ? '<span id="chat-badge">' + unreadCount + "</span>" : "");
      chatBubble.setAttribute("aria-label", open ? "Close chat" : unreadCount ? "Open chat, " + unreadCount + " new message" + (unreadCount > 1 ? "s" : "") : "Open chat");
    }

    function showPeek(m) {
      chatPeek.innerHTML = '<span class="chat-avatar chat-agent-avatar" aria-hidden="true">' + escapeHtml((m.agent_name || "Team").charAt(0).toUpperCase()) +
        '</span><span><b>' + escapeHtml(m.agent_name || "Team") + '</b><span class="chat-peek-text">' + escapeHtml(m.content) + "</span></span>";
      chatPeek.classList.remove("hidden");
    }

    async function showTeamReply(m) {
      const key = m.created_at + "|" + m.content;
      if (shownTeamReplies.has(key)) return false;
      shownTeamReplies.add(key);
      const name = m.agent_name || "Team";
      if (name !== lastAgentShown) {
        const joined = document.createElement("div");
        joined.className = "chat-joined";
        joined.textContent = name + " joined the chat";
        chatMessages.appendChild(joined);
      }
      lastAgentShown = name;
      await reply(m.content, m.created_at, name);
      return true;
    }

    function schedulePoll() {
      clearTimeout(pollTimer);
      if (chatWidgetConfig.preview || !pollSince || !chatWidgetConfig.teamReplies) return; // off: no team inbox
      pollTimer = setTimeout(pollTeamReplies, popupOpen() ? 3000 : 15000);
    }

    async function pollTeamReplies() {
      try {
        if (document.visibilityState === "visible" && !document.getElementById("chat-typing-indicator")) {
          const open = popupOpen();
          const res = await historyRequest({ since: pollSince, seen: open && needSeen });
          if (open) needSeen = false;
          if (!res || res.stale) {
            // answer about a chat that was already replaced
          } else if (res.ended) {
            startNewChat("Chat closed to protect your privacy");
          } else if (res && res.now) {
            pollSince = res.now;
            applyPrivacy(res.privacy);
            // An agent reply always pauses the AI; the pause can land a moment after the reply is read.
            const agents = (res.messages || []).filter((m) => m.from === "agent");
            setHandler(res.handler || (agents.length ? agents[agents.length - 1].agent_name || "Team" : null));
            for (const m of res.messages || []) {
              if (!(await showTeamReply(m))) continue;
              shownFromServer += 1;
              if (popupOpen()) needSeen = true;
              else { unreadCount += 1; showPeek(m); renderBubble(); }
            }
          }
        }
      } catch (err) {
        console.error("Chat poll error:", err);
      }
      schedulePoll();
    }

    chatPeek.addEventListener("click", function () { if (!popupOpen()) togglePopup(); });
    chatPeek.addEventListener("keydown", function (event) {
      if ((event.key === "Enter" || event.key === " ") && !popupOpen()) { event.preventDefault(); togglePopup(); }
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") schedulePoll();
    });

    // ---- Shared computer privacy --------------------------------------------
    // The server says when this chat closes (privacy.closes_at). Once the visitor has shared
    // details and the conversation wrapped up or went to the team, it asks "anything else?" at
    // ask_at and closes a few minutes later; otherwise it closes after a long quiet spell. Every
    // message restarts the clock. Closing starts a brand-new chat (new session id), so the next
    // person on a shared computer never sees this one, and the AI never meets this visitor's details.
    const endChatButton = document.getElementById("end-chat");
    const notice = document.getElementById("chat-notice");
    let privacy = null;
    let clockSkew = 0; // server time minus this computer's time
    let privacyTick = null;
    let nudgedFor = null;
    let noticeMode = null;
    let checkingClosed = false;

    function applyPrivacy(p) {
      if (chatWidgetConfig.preview || p === undefined) return;
      privacy = p;
      if (p && p.now) clockSkew = Date.parse(p.now) - Date.now();
      endChatButton.classList.toggle("hidden", !(p && p.details_shared));
      clearInterval(privacyTick);
      if (p && p.closes_at) privacyTick = setInterval(checkPrivacy, 1000);
      checkPrivacy();
    }

    function checkPrivacy() {
      // An open End chat question never pauses the timer: someone may walk away from it.
      const confirming = noticeMode === "confirm";
      if (!privacy || !privacy.closes_at) { if (!confirming) setNotice(null); return; }
      const now = Date.now() + clockSkew;
      const askAt = privacy.ask_at ? Date.parse(privacy.ask_at) : null;
      const closeAt = Date.parse(privacy.closes_at);
      if (askAt && now >= askAt && nudgedFor !== privacy.ask_at && !document.getElementById("chat-typing-indicator")) {
        nudgedFor = privacy.ask_at;
        reply(privacy.nudge);
      }
      if (now >= closeAt) {
        clearInterval(privacyTick);
        confirmClosed();
        return;
      }
      if (confirming) return;
      if (now < (askAt || closeAt - 60000)) { setNotice(null); return; }
      const left = Math.ceil((closeAt - now) / 1000);
      setNotice("countdown", (privacy.mode === "idle" ? "Still there? " : "") + "This chat closes in <b>" +
        Math.floor(left / 60) + ":" + String(left % 60).padStart(2, "0") + "</b> to protect your privacy.");
    }

    // The bar above the input: the closing countdown, or the End chat confirmation. Buttons are
    // only rebuilt when the mode changes, so keyboard focus survives the countdown ticking.
    function setNotice(mode, html) {
      if (mode !== noticeMode) {
        noticeMode = mode;
        notice.classList.toggle("hidden", !mode);
        notice.lastElementChild.innerHTML = mode === "confirm"
          ? '<button type="button" data-act="end">End chat</button><button type="button" class="ghost" data-act="cancel">Keep chatting</button>'
          : mode === "countdown" ? '<button type="button" data-act="keep">Keep chatting</button>' : "";
      }
      if (mode) notice.firstElementChild.innerHTML = html;
    }

    // Ask the server before closing: a team reply in the last seconds keeps the chat open.
    async function confirmClosed() {
      if (checkingClosed) return;
      checkingClosed = true;
      try {
        const res = await historyRequest({ since: pollSince || new Date().toISOString() });
        if (res.stale) return;
        if (res.ended) startNewChat("Chat closed to protect your privacy");
        else applyPrivacy(res.privacy || null);
      } catch (err) {
        startNewChat("Chat closed to protect your privacy"); // can't reach the server: privacy first
      } finally {
        checkingClosed = false;
      }
    }

    async function keepChatting(fromTyping) {
      setNotice(null);
      if (!fromTyping) document.getElementById("chat-input").focus();
      try {
        const res = await historyRequest({ keep_alive: true, since: pollSince || new Date().toISOString() });
        if (res.stale) return;
        if (res.ended) startNewChat("Chat closed to protect your privacy");
        else applyPrivacy(res.privacy || null);
      } catch (err) {
        console.error("Chat keep-alive error:", err);
      }
    }

    function endChat() {
      historyRequest({ end: true, since: new Date().toISOString() }).catch(function (err) {
        console.error("End chat error:", err); // the chat still closes on the server when its time is up
      });
      startNewChat("Chat ended");
      document.getElementById("chat-input").focus();
    }

    // The site calls this when the customer signs out: their chat ends like End chat (no question).
    window.chatWidget.logout = function () {
      identityToken = null;
      endChat();
      if (pageViewId) trackPage(); // a new visit: the next person isn't counted as this customer
    };

    // Forget this chat on this computer and start a new one (the team still has the old one).
    function startNewChat(text, quiet) {
      chatSessionId = randomId("web_");
      try { window.localStorage.setItem("chat_session_id", chatSessionId); } catch (e) {}
      clearInterval(privacyTick);
      clearTimeout(pollTimer);
      clearTimeout(starterTimer); // a greeting still on its way belongs to the old chat
      privacy = null;
      nudgedFor = null;
      pollSince = null;
      shownFromServer = 0;
      shownTeamReplies.clear();
      lastAgentShown = null;
      starterMessageShown = false;
      starterElement = null;
      unreadCount = 0;
      chatPeek.classList.add("hidden");
      renderBubble();
      endChatButton.classList.add("hidden");
      setNotice(null);
      setHandler(null);
      chatMessages.innerHTML = text ? '<div class="chat-joined">' + escapeHtml(text) + "</div>" : "";
      if (!quiet && popupOpen()) showStarter();
    }

    // Typing counts as activity: someone writing a long message must not be asked "Are you still
    // there?". Near the check-in (or during the countdown) it restarts the clock, at most every 30s.
    let lastTypingPing = 0;
    chatInput.addEventListener("input", function () {
      if (!privacy || !privacy.closes_at || Date.now() - lastTypingPing < 30000) return;
      const due = privacy.ask_at ? Date.parse(privacy.ask_at) : Date.parse(privacy.closes_at) - 60000;
      if (due - (Date.now() + clockSkew) > 30000) return;
      lastTypingPing = Date.now();
      keepChatting(true);
    });

    endChatButton.addEventListener("click", function () {
      setNotice("confirm", "<b>End this chat?</b> The messages are cleared from this screen. Our team still has your request.");
      notice.querySelector("button").focus();
    });
    notice.addEventListener("click", function (event) {
      const button = event.target.closest("button");
      const act = button && button.getAttribute("data-act");
      if (act === "keep") keepChatting();
      else if (act === "end") endChat();
      else if (act === "cancel") { setNotice(null); checkPrivacy(); endChatButton.focus(); }
    });

    // Typing indicator (three bouncing dots) shown while waiting for a reply
    function showTypingIndicator() {
      hideTypingIndicator();
      const typingElement = document.createElement("div");
      typingElement.className = "chat-message-row";
      typingElement.id = "chat-typing-indicator";
      typingElement.innerHTML = `
        <img src="${BOT_AVATAR}" class="chat-avatar" alt="">
        <div class="chat-message-bot chat-typing" aria-label="Typing">
          <span class="chat-typing-dot"></span><span class="chat-typing-dot"></span><span class="chat-typing-dot"></span>
        </div>
      `;
      chatMessages.appendChild(typingElement);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function hideTypingIndicator() {
      const typingElement = document.getElementById("chat-typing-indicator");
      if (typingElement) typingElement.remove();
    }

    // Our server can't be reached: same contact message the server sends when the AI fails
    // (contact details from the Chat widget page).
    function unavailableMessage() {
      const f = chatWidgetConfig.fallback || {};
      const trim = function (v) { return (v || "").trim(); };
      const lines = [];
      if (trim(f.phone)) lines.push("\uD83D\uDCDE **" + trim(f.phone) + "**");
      if (trim(f.email)) lines.push("\u2709\uFE0F **" + trim(f.email) + "**");
      if (lines.length && trim(f.hours)) lines.push("\uD83D\uDD58 " + trim(f.hours));
      return "Sorry, our assistant isn't available right now. " +
        (lines.length ? "Please contact us directly:\n\n" + lines.join("  \n") : "Please try again in a little while.");
    }

    // REST API integration
    async function sendMessageToApi(message) {
      try {
        const { response, result } = await apiPost("/chatbot", {
            user_message: message,
            session_id: chatSessionId,
            company_id: chatWidgetConfig.companyId,
            // Preview chats are stored separately and never reach the inbox.
            preview: !!chatWidgetConfig.preview,
            user_info: {
              page_url: pageUrl(), // no query string: it can hold emails or tokens
              page_title: document.title,
              visit_id: visit ? visit.id : null,
              referrer: document.referrer.split(/[?#]/)[0],
              user_agent: navigator.userAgent,
              timestamp: new Date().toISOString(),
              source: chatWidgetConfig.preview ? "preview" : "website",
              device_id: deviceId
            }
        });
        if (response.ok && result.session_ended) {
          // This chat had already closed (e.g. the computer slept through the countdown): send the
          // message in a new chat instead.
          hideTypingIndicator();
          startNewChat("Chat closed to protect your privacy", true);
          starterMessageShown = true;
          starterElement = await reply(starterText());
          addVisitorMessage(message);
          showTypingIndicator();
          return sendMessageToApi(message);
        }
        if (!response.ok || (!result.response && !result.ai_paused)) throw new Error("Chat API returned " + response.status);
        hideTypingIndicator();
        if (result.privacy && result.privacy.details_shared && !(privacy && privacy.details_shared)) {
          const tip = document.createElement("div");
          tip.className = "chat-tip";
          tip.textContent = "\uD83D\uDD12 On a shared computer? Tap End chat when you're done so the next person can't see your details.";
          chatMessages.appendChild(tip);
        }
        if (result.ai_paused) {
          shownFromServer += 1; // a team member is handling the chat; their reply arrives by polling
        } else {
          reply(result.response).then(function () { showChoices(result.choices); });
          shownFromServer += 2;
        }
        applyPrivacy(result.privacy);
        if (!pollSince && !chatWidgetConfig.preview) {
          pollSince = new Date(Date.now() - 60000).toISOString();
          schedulePoll();
        }
      } catch (err) {
        console.error("Chat API error:", err);
        hideTypingIndicator();
        reply(unavailableMessage());
      }
    }

    // Visitor's message, as text (never as HTML).
    function addVisitorMessage(message, createdAt) {
      const messageElement = document.createElement("div");
      messageElement.className = "chat-message-row is-user";
      messageElement.innerHTML = `
        <div class="chat-message-col">
          <div class="chat-message-user">${escapeHtml(message)}</div>
          <div class="chat-message-time">${timeOf(createdAt)}</div>
        </div>
      `;
      chatMessages.appendChild(messageElement);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    // Options the AI offered (offer_choices): click one, or tick several and press Send, instead of typing.
    function showChoices(choices) {
      if (!choices || !choices.options || choices.options.length < (choices.quick ? 1 : 2)) return;
      const box = document.createElement("div");
      box.className = "chat-choices" + (choices.quick ? " chat-quick" : "");
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", choices.multiple ? "Choose one or more" : "Choose an option");
      let send = null;
      choices.options.forEach(function (label) {
        const option = document.createElement("button");
        option.type = "button";
        option.textContent = label;
        if (choices.multiple) {
          option.setAttribute("role", "checkbox");
          option.setAttribute("aria-checked", "false");
          option.addEventListener("click", function () {
            option.setAttribute("aria-checked", option.getAttribute("aria-checked") === "true" ? "false" : "true");
            send.disabled = !box.querySelector('[aria-checked="true"]');
          });
        } else {
          option.addEventListener("click", function () { onUserRequest(label); });
        }
        box.appendChild(option);
      });
      if (choices.multiple) {
        send = document.createElement("button");
        send.type = "button";
        send.className = "chat-choices-send";
        send.textContent = "Send";
        send.disabled = true;
        send.addEventListener("click", function () {
          const picked = Array.from(box.querySelectorAll('[aria-checked="true"]'), function (b) { return b.textContent; });
          if (picked.length) onUserRequest(picked.join(", "));
        });
        box.appendChild(send);
      }
      chatMessages.appendChild(box);
      chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    let pendingReplies = 0; // messages still waiting for a reply
    function onUserRequest(message) {
      // Any answer (typed or clicked) replaces the options on offer.
      chatMessages.querySelectorAll(".chat-choices").forEach(function (el) { el.remove(); });
      addVisitorMessage(message);
      lastTypingPing = 0; // sending restarts the clock; typing the next message may restart it again

      // Show typing indicator while waiting for the bot's response
      showTypingIndicator();

      // Send to REST API. Each reply hides the dots, so put them back while another message still waits
      // (the timeout runs after the reply is on screen).
      pendingReplies += 1;
      sendMessageToApi(message).finally(function () {
        pendingReplies -= 1;
        setTimeout(function () { if (pendingReplies > 0) showTypingIndicator(); }, 0);
      });
    }


    // Markdown for bot replies: marked.min.js is served next to this file. Raw HTML is escaped first and only
    // http(s)/mailto/tel links are kept, so a reply can't inject markup into the store's page.
    let markedLoadPromise = null;
    function ensureMarkedLoaded() {
      if (window.marked) return Promise.resolve();
      if (!markedLoadPromise) {
        markedLoadPromise = new Promise(function (resolve, reject) {
          const script = document.createElement("script");
          script.src = API_BASE + "/marked.min.js";
          script.onload = resolve;
          script.onerror = function (e) { markedLoadPromise = null; reject(e); };
          document.head.appendChild(script);
        });
      }
      return markedLoadPromise;
    }
    function renderMarkdown(text) {
      const safe = escapeHtml(text);
      if (!window.marked) return safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/\n/g, "<br>");
      // A <template> is inert: nothing in it loads, so a reply's ![](https://evil/?leak=…) never fires a request.
      const box = document.createElement("template");
      box.innerHTML = window.marked.parse(safe);
      box.content.querySelectorAll("img").forEach(function (img) { img.replaceWith(img.getAttribute("alt") || ""); });
      box.content.querySelectorAll("iframe,video,audio,source,object,embed,link,style,picture,track").forEach(function (el) { el.remove(); });
      box.content.querySelectorAll("a").forEach(function (a) {
        if (!/^(https?:|mailto:|tel:)/i.test(a.getAttribute("href") || "")) a.removeAttribute("href");
        a.target = "_blank";
        a.rel = "noopener";
      });
      return box.innerHTML;
    }

    // Bot (or, with agentName, a team member's) message.
    async function reply(message, createdAt, agentName) {
      const replyElement = document.createElement("div");
      replyElement.className = "chat-message-row";
      let bodyHtml;
      if (agentName) {
        bodyHtml = escapeHtml(message).replace(/\n/g, "<br>");
      } else {
        await ensureMarkedLoaded().catch(function () {});
        bodyHtml = renderMarkdown(message);
      }
      const avatar = agentName
        ? `<span class="chat-avatar chat-agent-avatar" aria-hidden="true">${escapeHtml(agentName.charAt(0).toUpperCase())}</span>`
        : `<img src="${BOT_AVATAR}" class="chat-avatar" alt="">`;
      replyElement.innerHTML = `
        ${avatar}
        <div class="chat-message-col">
          ${agentName ? `<div class="chat-message-label">${escapeHtml(agentName)}</div>` : ""}
          <div class="chat-message-bot">${bodyHtml}</div>
          <div class="chat-message-time">${timeOf(createdAt)}</div>
        </div>
      `;
      chatMessages.appendChild(replyElement);
      chatMessages.scrollTop = chatMessages.scrollHeight;
      return replyElement;
    }

    // ---- Visitor tracking ---------------------------------------------------
    // Every page the visitor opens is logged (visitor_page_views), chat or no chat: a view, a ping
    // every 30s while the tab is visible, and "leave" when the page closes. A visit ends after 30
    // minutes without activity, or when the signed-in customer changes (shared computers).
    // Only origin + path are sent: query strings can hold emails or tokens.
    const VISIT_GAP = 30 * 60 * 1000;
    const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "gclid", "fbclid"];
    let visit = null; // {id, who, at, utm, referrer}, shared by this site's tabs through localStorage
    let pageViewId = null, trackedUrl = null;

    function pageUrl() {
      return location.origin + location.pathname + (location.hash.indexOf("#/") === 0 ? location.hash : "");
    }
    function beacon(event) {
      // A text/plain body: no CORS preflight, and sendBeacon still goes out while the page closes.
      const body = JSON.stringify(Object.assign({ company_id: chatWidgetConfig.companyId }, event));
      try { if (navigator.sendBeacon && navigator.sendBeacon(API_BASE + "/track", body)) return; } catch (e) {}
      fetch(API_BASE + "/track", { method: "POST", body: body, keepalive: true }).catch(function () {});
    }
    // Who is signed in, read from the site's chat token (the server checks its signature).
    function tokenSubject(token) {
      try { return String(JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).sub || ""); } catch (e) { return ""; }
    }
    // Keeps the visit going; returns true when this starts a new one.
    function touchVisit(who) {
      let v = null;
      try { v = JSON.parse(window.localStorage.getItem("chat_visit")); } catch (e) {}
      v = v || visit;
      const now = Date.now(), isNew = !v || now - v.at > VISIT_GAP || v.who !== who;
      if (isNew) {
        const params = new URLSearchParams(location.search), utm = {};
        UTM_KEYS.forEach(function (k) { if (params.get(k)) utm[k] = params.get(k).slice(0, 200); });
        let referrer = "";
        try { if (document.referrer && new URL(document.referrer).host !== location.host) referrer = document.referrer.split(/[?#]/)[0]; } catch (e) {}
        v = { id: randomId("vis_"), who: who, utm: utm, referrer: referrer };
      }
      v.at = now;
      visit = v;
      try { window.localStorage.setItem("chat_visit", JSON.stringify(v)); } catch (e) {}
      return isNew;
    }
    async function trackPage() {
      trackedUrl = pageUrl();
      await identityHeaders(true); // asks the site who is signed in now
      touchVisit(identityToken ? tokenSubject(identityToken) : "");
      if (pageViewId) beacon({ kind: "leave", id: pageViewId });
      pageViewId = randomId("pv_");
      beacon({
        kind: "view", id: pageViewId, visit_id: visit.id, device_id: deviceId, identity: identityToken || null,
        page_url: trackedUrl, page_title: document.title, referrer: visit.referrer, utm: visit.utm,
        device: {
          user_agent: navigator.userAgent, screen: screen.width + "x" + screen.height, language: navigator.language,
          timezone: (Intl.DateTimeFormat().resolvedOptions() || {}).timeZone,
        },
      });
    }
    function ping() {
      if (document.visibilityState !== "visible" || !pageViewId) return;
      if (touchVisit(visit.who)) trackPage(); // back after 30+ minutes: a new visit
      else beacon({ kind: "ping", id: pageViewId });
    }
    function onNavigate() {
      // Sites that change pages without a reload: wait for the new page's title.
      setTimeout(function () { if (pageUrl() !== trackedUrl) trackPage(); }, 300);
    }
    if (chatWidgetConfig.track && deviceId) { // off: no visitor tracking in Querient
      ["pushState", "replaceState"].forEach(function (name) {
        const original = history[name];
        history[name] = function () { const result = original.apply(this, arguments); onNavigate(); return result; };
      });
      window.addEventListener("popstate", onNavigate);
      window.addEventListener("hashchange", onNavigate);
      window.addEventListener("pagehide", function () { if (pageViewId) beacon({ kind: "leave", id: pageViewId }); });
      document.addEventListener("visibilitychange", ping);
      setInterval(ping, 30000);
      trackPage();
    }

    applyConfig();
    // The dashboard's live preview opens straight into the chat; on a website, reopen
    // the chat if it was open when the page reloaded.
    let wasOpen = false;
    try { wasOpen = window.sessionStorage.getItem("chat_widget_open") === "1"; } catch (e) {}
    if (chatWidgetConfig.preview || wasOpen) togglePopup();
    else if (returningVisitor) {
      historyRequest({}).then(function (res) { noteServerState(res); schedulePoll(); }).catch(function () {});
    }
  })();
};
