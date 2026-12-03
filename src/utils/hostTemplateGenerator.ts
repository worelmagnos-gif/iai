import type { ContactHubEntry, PersonaConfig } from '../types';
import { buildSystemInstruction } from './promptBuilder';

export function generateStandaloneHtmlHost(
  config: PersonaConfig,
  contactsHub: ContactHubEntry[],
  apiBaseUrl: string
): string {
  const cleanUrl = apiBaseUrl.replace(/\/$/, '') || 'https://SEU-SERVIDOR-IAI-MAGNOS.com';
  const greeting = config.greetingPhrase.trim() || 'Sim, sou a IAI Magnos. Como posso ajudar você hoje?';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>IAI Magnos — Chatbot de Serviços, Empresas e Contatos</title>
  <style>
    :root { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; background: #f8fafc; }
    body { margin: 0; padding: 24px; display: flex; justify-content: center; }
    .host-shell { width: 100%; max-width: 960px; display: grid; grid-template-columns: 1fr 280px; gap: 16px; }
    @media (max-width: 820px) { .host-shell { grid-template-columns: 1fr; } }
    .panel { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; }
    .header { padding: 14px 18px; border-bottom: 1px solid #e2e8f0; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
    .messages { flex: 1; min-height: 360px; max-height: 520px; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 12px; background: #f8fafc; }
    .msg { max-width: 85%; padding: 10px 14px; border-radius: 10px; font-size: 14px; line-height: 1.5; white-space: pre-wrap; }
    .msg.user { align-self: flex-end; background: #0f172a; color: #ffffff; }
    .msg.bot { align-self: flex-start; background: #ffffff; border: 1px solid #e2e8f0; }
    .composer { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #e2e8f0; background: #ffffff; }
    .composer input { flex: 1; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 14px; }
    .composer button { padding: 10px 16px; background: #1d4ed8; color: #ffffff; border: 0; border-radius: 8px; font-weight: 600; cursor: pointer; }
    .hub-list { padding: 12px; display: flex; flex-direction: column; gap: 10px; max-height: 520px; overflow-y: auto; }
    .hub-item { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; font-size: 12px; }
    .hub-item strong { display: block; font-size: 13px; margin-bottom: 4px; }
    .hub-meta { color: #64748b; }
  </style>
</head>
<body>
  <div class="host-shell">
    <section class="panel">
      <div class="header">
        <span>IAI Magnos — Atendimento e Conexão</span>
        <span style="font-size:12px;color:#64748b;font-weight:500;">${config.userName || 'Magnos'}</span>
      </div>
      <div id="messages" class="messages">
        <div class="msg bot">${greeting}</div>
      </div>
      <form id="chat-form" class="composer">
        <input id="chat-input" type="text" placeholder="Busque produtos, serviços, hospitais, hotéis ou contatos..." required />
        <button type="submit">Enviar</button>
      </form>
    </section>

    <aside class="panel">
      <div class="header"><span>Hub de Contatos</span></div>
      <div class="hub-list">
        ${contactsHub
          .slice(0, 8)
          .map(
            (c) => `<div class="hub-item">
          <strong>${c.name}</strong>
          <div class="hub-meta">${c.category} · ${c.scale === 'maior' ? 'Maior busca' : 'Menor busca'}</div>
          ${c.phone ? `<div style="margin-top:4px;font-weight:600;">Tel: ${c.phone}</div>` : ''}
        </div>`
          )
          .join('\n        ')}
      </div>
    </aside>
  </div>

  <script>
    const API_ENDPOINT = ${JSON.stringify(cleanUrl + '/api/interaction')};
    const SYSTEM_INSTRUCTION = ${JSON.stringify(buildSystemInstruction(config, contactsHub))};
    const messagesEl = document.getElementById('messages');
    const formEl = document.getElementById('chat-form');
    const inputEl = document.getElementById('chat-input');
    let previousInteractionId = undefined;

    function addMsg(role, text) {
      const div = document.createElement('div');
      div.className = 'msg ' + role;
      div.textContent = text;
      messagesEl.appendChild(div);
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    formEl.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = inputEl.value.trim();
      if (!text) return;
      addMsg('user', text);
      inputEl.value = '';
      try {
        const res = await fetch(API_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            input: text,
            previousInteractionId,
            systemInstruction: SYSTEM_INSTRUCTION,
            thinkingLevel: ${JSON.stringify(config.thinkingLevel)},
            tools: ${JSON.stringify(config.tools)}
          })
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Erro no servidor');
        if (data.id) previousInteractionId = data.id;
        addMsg('bot', data.outputText || '(Sem resposta)');
      } catch (err) {
        addMsg('bot', 'Erro: ' + err.message);
      }
    });
  </script>
</body>
</html>`;
}

export function generateGitHubWorkflowYaml(): string {
  return `name: Build and Verify IAI Magnos

on:
  push:
    branches: [ main ]
  pull_request:
    branches: [ main ]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '22'
          cache: 'npm'
      - run: npm ci
      - run: npm run lint
      - run: npm run build`;
}
