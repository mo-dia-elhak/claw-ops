export function renderDashboardHtml(): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>claw-ops — Local AI Agent & Task Assistant</title>
  <style>
    :root {
      --bg: #0f172a;
      --panel: #1e293b;
      --panel-alt: #162032;
      --border: #334155;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --accent-hover: #0ea5e9;
      --ok: #22c55e;
      --warn: #f59e0b;
      --err: #ef4444;
      --radius: 10px;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "PingFang SC", "Microsoft YaHei", sans-serif;
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      display: flex;
      flex-direction: column;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 20px;
      background: var(--panel);
      border-bottom: 1px solid var(--border);
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 1.05rem; }
    .badge {
      font-size: 0.75rem;
      padding: 3px 8px;
      border-radius: 999px;
      background: rgba(56, 189, 248, 0.15);
      color: var(--accent);
      border: 1px solid rgba(56, 189, 248, 0.35);
    }
    .layout {
      flex: 1;
      display: grid;
      grid-template-columns: 1.35fr 1fr;
      gap: 14px;
      padding: 14px;
      min-height: 0;
    }
    @media (max-width: 900px) {
      .layout { grid-template-columns: 1fr; height: auto; }
    }
    .card {
      background: var(--panel);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      display: flex;
      flex-direction: column;
      min-height: 0;
      overflow: hidden;
    }
    .card-header {
      padding: 10px 14px;
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--panel-alt);
      font-weight: 600;
      font-size: 0.9rem;
    }
    .chat-log {
      flex: 1;
      overflow-y: auto;
      padding: 14px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .msg {
      padding: 10px 14px;
      border-radius: 8px;
      max-width: 92%;
      line-height: 1.5;
      font-size: 0.9rem;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg.user {
      align-self: flex-end;
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(56, 189, 248, 0.35);
    }
    .msg.assistant {
      align-self: flex-start;
      background: var(--panel-alt);
      border: 1px solid var(--border);
    }
    .steps-box {
      margin-top: 8px;
      border-top: 1px dashed var(--border);
      padding-top: 8px;
      font-size: 0.78rem;
      color: var(--muted);
    }
    .step-item { margin-bottom: 4px; }
    .chat-input {
      padding: 12px;
      border-top: 1px solid var(--border);
      display: flex;
      gap: 8px;
      align-items: center;
      background: var(--panel-alt);
    }
    input[type="text"], input[type="password"], input[type="number"], select, textarea {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 0.88rem;
      outline: none;
    }
    input:focus, select:focus, textarea:focus { border-color: var(--accent); }
    .chat-input input[type="text"] { flex: 1; }
    button {
      background: var(--accent);
      color: #082f49;
      border: none;
      border-radius: 6px;
      padding: 8px 14px;
      font-weight: 600;
      cursor: pointer;
      font-size: 0.85rem;
    }
    button:hover { background: var(--accent-hover); }
    button.secondary {
      background: transparent;
      color: var(--text);
      border: 1px solid var(--border);
    }
    button.secondary:hover { border-color: var(--accent); color: var(--accent); }
    .tabs { display: flex; gap: 6px; }
    .tab-btn {
      background: transparent;
      color: var(--muted);
      border: 1px solid transparent;
      padding: 5px 10px;
      border-radius: 6px;
      font-size: 0.82rem;
    }
    .tab-btn.active {
      color: var(--accent);
      background: rgba(56, 189, 248, 0.12);
      border-color: rgba(56, 189, 248, 0.35);
    }
    .tab-body {
      flex: 1;
      overflow-y: auto;
      padding: 14px;
      font-size: 0.86rem;
    }
    .list-item {
      padding: 8px 10px;
      border: 1px solid var(--border);
      border-radius: 6px;
      margin-bottom: 8px;
      background: var(--panel-alt);
      cursor: pointer;
    }
    .list-item:hover { border-color: var(--accent); }
    .file-preview {
      margin-top: 10px;
      padding: 10px;
      background: var(--bg);
      border: 1px solid var(--border);
      border-radius: 6px;
      white-space: pre-wrap;
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 0.8rem;
      max-height: 260px;
      overflow: auto;
    }
    .form-row { margin-bottom: 10px; display: flex; flex-direction: column; gap: 4px; }
    .form-row label { font-size: 0.8rem; color: var(--muted); }
    .pill {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 999px;
      font-size: 0.72rem;
      border: 1px solid var(--border);
      margin-right: 4px;
    }
    .pill.ok { color: var(--ok); border-color: rgba(34, 197, 94, 0.4); }
    .pill.warn { color: var(--warn); border-color: rgba(245, 158, 11, 0.4); }
    .pill.err { color: var(--err); border-color: rgba(239, 68, 68, 0.4); }
  </style>
</head>
<body>
  <header>
    <div class="brand">
      <span>claw-ops</span>
      <span class="badge" id="providerBadge">loading...</span>
    </div>
    <div style="display:flex;align-items:center;gap:10px;font-size:0.82rem;color:var(--muted);">
      <label style="display:flex;align-items:center;gap:5px;cursor:pointer;">
        <input type="checkbox" id="autoConfirmToggle" />
        Auto-confirm sensitive tools
      </label>
      <button class="secondary" onclick="clearMemory()">Clear Chat</button>
    </div>
  </header>

  <main class="layout">
    <section class="card">
      <div class="card-header">
        <span>Agent Console &amp; Live Steps</span>
        <span id="budgetInfo" style="font-size:0.78rem;color:var(--muted);font-weight:400;"></span>
      </div>
      <div class="chat-log" id="chatLog">
        <div class="msg assistant">Welcome to <strong>claw-ops</strong>! Try <code>list files</code>, <code>list tasks</code>, <code>summarize welcome.md</code>, or ask a question with your configured LLM provider.</div>
      </div>
      <form class="chat-input" onsubmit="sendPrompt(event)">
        <input type="text" id="promptInput" placeholder="Ask claw-ops or enter a task..." autocomplete="off" />
        <button type="submit" id="sendBtn">Run</button>
      </form>
    </section>

    <section class="card">
      <div class="card-header">
        <div class="tabs">
          <button class="tab-btn active" onclick="switchTab('files', this)">Files</button>
          <button class="tab-btn" onclick="switchTab('tasks', this)">Tasks</button>
          <button class="tab-btn" onclick="switchTab('audit', this)">Audit</button>
          <button class="tab-btn" onclick="switchTab('settings', this)">Settings</button>
        </div>
        <button class="secondary" style="padding:4px 8px;font-size:0.75rem;" onclick="refreshActiveTab()">Refresh</button>
      </div>
      <div class="tab-body" id="tabBody"></div>
    </section>
  </main>

  <script>
    let activeTab = 'files';
    let statusCache = null;

    async function api(url, opts) {
      const res = await fetch(url, opts);
      return res.json();
    }

    function escapeHtml(str) {
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    async function loadStatus() {
      statusCache = await api('/api/status');
      const llm = statusCache.config.llm;
      document.getElementById('providerBadge').textContent = llm.provider + ' · ' + llm.model;
      document.getElementById('autoConfirmToggle').checked = Boolean(statusCache.config.autoConfirm);
    }

    function appendMessage(role, text, steps) {
      const log = document.getElementById('chatLog');
      const div = document.createElement('div');
      div.className = 'msg ' + role;
      let html = escapeHtml(text);
      if (steps && steps.length > 0) {
        html += '<div class="steps-box"><strong>Execution Steps:</strong>';
        for (const s of steps) {
          const label = s.toolName ? ('[' + s.type + '] ' + s.toolName) : ('[' + s.type + ']');
          const detail = s.result ? s.result.summary : (s.content || '');
          html += '<div class="step-item">' + escapeHtml(label + (detail ? ' — ' + detail.slice(0, 140) : '')) + '</div>';
        }
        html += '</div>';
      }
      div.innerHTML = html;
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    }

    async function sendPrompt(e) {
      e.preventDefault();
      const input = document.getElementById('promptInput');
      const msg = input.value.trim();
      if (!msg) return;
      input.value = '';
      appendMessage('user', msg);
      const btn = document.getElementById('sendBtn');
      btn.disabled = true;
      btn.textContent = 'Running...';
      try {
        const autoConfirm = document.getElementById('autoConfirmToggle').checked;
        const res = await api('/api/run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: msg, autoConfirm })
        });
        appendMessage('assistant', res.answer || res.error || 'No response', res.steps);
        if (res.budget) {
          document.getElementById('budgetInfo').textContent =
            'Steps: ' + res.budget.stepsUsed + '/' + res.budget.maxSteps +
            ' | Tokens: ' + res.budget.tokensUsed + '/' + res.budget.maxTokensPerRun;
        }
        refreshActiveTab();
      } catch (err) {
        appendMessage('assistant', 'Request failed: ' + err.message);
      } finally {
        btn.disabled = false;
        btn.textContent = 'Run';
      }
    }

    async function clearMemory() {
      await api('/api/memory/clear', { method: 'POST' });
      document.getElementById('chatLog').innerHTML =
        '<div class="msg assistant">Conversation memory cleared.</div>';
    }

    function switchTab(tab, btn) {
      activeTab = tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      if (btn) btn.classList.add('active');
      refreshActiveTab();
    }

    async function refreshActiveTab() {
      const body = document.getElementById('tabBody');
      if (activeTab === 'files') {
        const data = await api('/api/files');
        const files = data.files || [];
        if (files.length === 0) {
          body.innerHTML = '<p style="color:var(--muted)">No readable files in workspace.</p>';
          return;
        }
        body.innerHTML = files.map(f =>
          '<div class="list-item" onclick="previewFile(\'' + encodeURIComponent(f) + '\')">' + escapeHtml(f) + '</div>'
        ).join('') + '<div id="filePreview"></div>';
      } else if (activeTab === 'tasks') {
        const data = await api('/api/tasks');
        const tasks = data.tasks || [];
        if (tasks.length === 0) {
          body.innerHTML = '<p style="color:var(--muted)">No tasks yet. Try: <code>add task Review Q4 report high</code></p>';
          return;
        }
        body.innerHTML = tasks.map(t =>
          '<div class="list-item">' +
          '<div><strong>' + escapeHtml(t.title) + '</strong></div>' +
          '<div style="margin-top:4px;">' +
          '<span class="pill ' + (t.priority === 'urgent' || t.priority === 'high' ? 'warn' : 'ok') + '">' + escapeHtml(t.priority) + '</span>' +
          '<span class="pill">' + escapeHtml(t.status) + '</span>' +
          '<span style="color:var(--muted);font-size:0.75rem;">' + escapeHtml(t.id) + '</span>' +
          '</div></div>'
        ).join('');
      } else if (activeTab === 'audit') {
        const data = await api('/api/audit');
        const entries = data.entries || [];
        if (entries.length === 0) {
          body.innerHTML = '<p style="color:var(--muted)">No tool executions logged yet.</p>';
          return;
        }
        body.innerHTML = entries.map(a =>
          '<div class="list-item">' +
          '<div><span class="pill ' + (a.ok ? 'ok' : 'err') + '">' + (a.ok ? 'OK' : 'FAIL') + '</span><strong>' + escapeHtml(a.toolName) + '</strong> <span style="color:var(--muted);font-size:0.75rem;">' + a.durationMs + 'ms</span></div>' +
          '<div style="color:var(--muted);font-size:0.78rem;margin-top:4px;">' + escapeHtml(a.summary) + '</div>' +
          '</div>'
        ).join('');
      } else if (activeTab === 'settings') {
        if (!statusCache) await loadStatus();
        const cfg = statusCache.config;
        const presets = statusCache.presets || [];
        const options = presets.map(p =>
          '<option value="' + escapeHtml(p.id) + '"' + (p.id === cfg.llm.provider ? ' selected' : '') + '>' + escapeHtml(p.name) + '</option>'
        ).join('');
        body.innerHTML =
          '<form onsubmit="saveSettings(event)">' +
          '<div class="form-row"><label>LLM Provider</label><select id="cfgProvider" onchange="onProviderChange()">' + options + '</select></div>' +
          '<div class="form-row"><label>Base URL</label><input type="text" id="cfgBaseUrl" value="' + escapeHtml(cfg.llm.baseUrl || '') + '" /></div>' +
          '<div class="form-row"><label>Model</label><input type="text" id="cfgModel" value="' + escapeHtml(cfg.llm.model || '') + '" /></div>' +
          '<div class="form-row"><label>API Key (BYOK — stored locally in .claw-ops/config.json)</label><input type="password" id="cfgApiKey" placeholder="' + (cfg.llm.hasApiKey ? '•••••••• (configured)' : 'Optional for Offline/Ollama') + '" /></div>' +
          '<div class="form-row"><label>Max Steps per Run</label><input type="number" id="cfgMaxSteps" value="' + cfg.budget.maxSteps + '" /></div>' +
          '<div class="form-row"><label>Max Tokens per Run</label><input type="number" id="cfgMaxTokens" value="' + cfg.budget.maxTokensPerRun + '" /></div>' +
          '<button type="submit">Save Settings</button>' +
          '<span id="saveMsg" style="margin-left:10px;font-size:0.8rem;color:var(--ok);"></span>' +
          '</form>';
      }
    }

    function onProviderChange() {
      const id = document.getElementById('cfgProvider').value;
      const preset = (statusCache.presets || []).find(p => p.id === id);
      if (preset) {
        document.getElementById('cfgBaseUrl').value = preset.baseUrl;
        document.getElementById('cfgModel').value = preset.defaultModel;
      }
    }

    async function saveSettings(e) {
      e.preventDefault();
      const payload = {
        provider: document.getElementById('cfgProvider').value,
        baseUrl: document.getElementById('cfgBaseUrl').value.trim(),
        model: document.getElementById('cfgModel').value.trim(),
        apiKey: document.getElementById('cfgApiKey').value.trim() || undefined,
        maxSteps: Number(document.getElementById('cfgMaxSteps').value) || 10,
        maxTokensPerRun: Number(document.getElementById('cfgMaxTokens').value) || 24000,
        autoConfirm: document.getElementById('autoConfirmToggle').checked
      };
      await api('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      await loadStatus();
      const el = document.getElementById('saveMsg');
      if (el) el.textContent = 'Saved!';
    }

    async function previewFile(encodedPath) {
      const data = await api('/api/file?path=' + encodedPath);
      const box = document.getElementById('filePreview');
      if (box) {
        box.innerHTML = '<div class="file-preview">' + escapeHtml(data.content || data.error || '') + '</div>';
      }
    }

    loadStatus().then(refreshActiveTab);
  </script>
</body>
</html>`;
}
