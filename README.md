# IAI Magnos — Inteligência Artificial Internacional

Estúdio interativo e servidor full-stack da **IAI Magnos** desenvolvido com React, TypeScript, Express, Firebase (Authentication e Firestore), Google Maps Platform e Gemini.

## Funcionalidades

- **Acesso Multi-IA por CPF, Padrão, Senha e Digital**: Cada IA possui seu próprio CPF, senha, desenho de padrão e verificação biométrica (quando disponível no dispositivo), além de troca rápida de IA no dispositivo.
- **Conversa Inteligente**: Atendimento com reconhecimento do usuário ativo, saudação personalizada, histórico sincronizado em nuvem e ferramentas integradas (Mapas, Pesquisa Web, Execução de Código Python e Contexto de URL).
- **Comunicação Estruturada Saúde & Segurança (SBAR) e Emergência Autorizada pelo TJE**: Modo estruturado dentro da conversa para articular ocorrências médicas e de segurança no padrão SBAR (Situação, Contexto, Avaliação e Encaminhamento) com redes oficiais (`SAMU 192`, `Bombeiros 193`, `PM 190`, `Polícia Civil 197`, `Defesa Civil 199` e `Disque Saúde 136`), entidades da Rede Setorial de Saúde/Segurança e unidades reais no GPS. O modo **Emergência no Chatbot (`emergencia_tje`)** exige autorização ativa, não vencida e não revogada do **Tribunal de Justiça Estadual (TJE)**, validada no cliente e no servidor (`POST /api/interaction`), operando como canal auxiliar sem substituir chamadas diretas a `192`, `193` ou `190`.
- **Lançar na Rede (Grupos Empresariais e Pessoas Próximas)**: Canal regional em tempo real no Firestore para empresas, cooperativas, associações e pessoas próximas publicarem ofertas, demandas, grupos/mutirões e avisos de utilidade pública com alcance GPS (padrão de 20 km), respostas ao vivo e integração direta com o mapa e o chatbot.
- **GPS Regional de 20 km (Google Maps Platform)**: Mapa interativo centralizado no GPS em tempo real com raio ajustável (1 km a 50 km, padrão de 20 km), tipos de mapa (padrão, satélite, híbrido e terreno), inclinação 3D e bússola, camadas ao vivo (trânsito, transporte público e ciclovias), busca e autocomplete de locais (Places API New), atalho direto para abrir no Google Maps, Street View 360° e camadas integradas para marcadores da **Rede**, **Rede Setorial (`RS`)** e **Urgências em aberto (`URG`)**.
- **Atividades Inclusivas e Acessibilidade**: Modos dedicados para deficiência física (varredura por tecla única, botões ampliados e ditado por microfone), deficiência auditiva (alertas visuais, vibração tátil e roteiros em texto), deficiência visual (síntese de voz, alto contraste e ampliação de texto) e atenção/foco (temporizador visual e instruções passo a passo).
- **Empresas e Rede Setorial no Mapa (Apenas Contato, Zero Marketing)**: Diretório B2B/B2C integrado a uma base de dados compartilhada entre empresas do mesmo ramo e mesmo setor (`sector_networks` e `sector_records`). Permite ingressar em redes existentes no mapa ou criar novas redes setoriais, compartilhar demandas operacionais e contatos diretos com bloqueio automático de marketing/propaganda, visualizar pontos no GPS (`RS`) e gerar **Resumo de Demanda do Setor** via servidor (`POST /api/sector-demand-summary`).
- **Sistema Global de Urgência**: Botão persistente **+ Urgência** acessível de qualquer aba ou tela a qualquer momento para abrir a janela de cadastro rápido de serviço, produto ou ponto urgente, aba dedicada **Urgência** listando os pontos em aberto (`Em Aberto`, `Em Atendimento` e `Resolvido`) com integração direta ao mapa (`URG`), atalho para o Google Maps, envio ao chatbot e persistência em nuvem (`users/{uid}/urgent_items`) com fallback em `localStorage`.
- **Configurações, Recuperação e GitHub**: Alteração de senha e padrão com vínculo e recuperação via Gmail, Telefone (SMS) e GitHub, além de exportação de página HTML autônoma e verificação de repositório no GitHub.
- **Versão Site (Web Desktop) e Versão Mobile (App Instalável PWA)**: Separação clara entre o portal desktop (`SiteHeader` com navegação em 3 zonas, `Sidebar` persistente e `ContactsHubPanel` lateral) e a interface mobile (`MobileAppShell` com barra superior compacta, navegação inferior para o polegar em 5 abas, gaveta inferior e suporte completo a instalação PWA com manifesto, Service Worker offline e ícones `192x192`, `512x512` e maskable). O usuário pode usar o modo **Automático** ou alternar manualmente entre **Versão Site** e **Versão Mobile**.
- **Documentação Legal e Conformidade Google (OAuth / Maps / Firebase / Play)**: Endpoints públicos em HTML puro acessíveis sem login para verificação do Google e usuários finais:
  - `/privacidade` (e `/privacy-policy`): Política de Privacidade e conformidade LGPD + *Google API Services User Data Policy*.
  - `/termos` (e `/terms`): Termos de Uso do aplicativo, regras anti-marketing da Rede Setorial e aviso do modo auxiliar SBAR/TJE.
  - `/google-docs`: Central de Documentação Google com URLs autorizadas, escopos/permissões, instruções para OAuth Consent Screen, Google Maps Platform, Firebase e Google Play Data Safety.
  - Também disponível dentro do aplicativo (pré-login no rodapé do bloqueio e pós-login na aba **Documentação & Termos**).

## Permissões e Checklist para Publicação

As permissões de execução necessárias já estão declaradas no projeto, e os itens abaixo garantem o funcionamento completo após publicar:

1. **Permissões de Navegador (`metadata.json`)**:
   - `geolocation`: necessária para o **GPS Regional de 20 km**, registro de coordenadas na **Rede Setorial** e marcação de pontos no **Sistema de Urgência**.
   - `microphone`: necessária para ditado por voz na aba **Atividades**.
2. **Variáveis de Ambiente e Segredos (`.env.example`)**:
   - `GEMINI_API_KEY`: chave de API do Gemini no servidor (`server.ts`) para conversa e geração de **Resumo de Demanda do Setor** (`POST /api/sector-demand-summary`).
   - `VITE_GOOGLE_MAPS_API_KEY`: chave do Google Maps Platform (Maps JS, Places New, Routes e Street View) restrita aos domínios HTTP publicados.
   - `APP_URL`: URL pública onde o aplicativo está hospedado.
3. **Firebase Authentication e Firestore (`firebase-applet-config.json` / `firestore.rules`)**:
   - Adicione os dois domínios do aplicativo em **Authentication > Settings > Authorized domains** no Firebase Console:
     - `ais-dev-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app`
     - `ais-pre-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app`
   - Confirme que os provedores desejados (**E-mail/senha**, **Google**, **Telefone** e **GitHub**) estejam ativos em **Authentication > Sign-in method**.
   - Mantenha as regras `firestore.rules` implantadas no projeto, cobrindo `cpf_registry`, `users`, `network_posts`, `sector_networks`, `sector_records`, `users/{userId}/urgent_items`, `users/{userId}/tje_authorizations` e `users/{userId}/emergency_protocols`.
4. **Google OAuth Consent Screen e Publicação**:
   - Informe as URLs públicas `/privacidade`, `/termos` e `/google-docs` do seu domínio publicado nos campos de **Privacy Policy URL**, **Terms of Service URL** e documentação do Google Cloud Console / Google Play Console.
   - E-mail de contato oficial do controlador: `worelmagnos@gmail.com`.

## Execução Local e Build de Produção

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Configure as variáveis de ambiente usando `.env.example` como referência (`GEMINI_API_KEY` e `VITE_GOOGLE_MAPS_API_KEY`).
3. Inicie o servidor em modo de desenvolvimento (porta `3000`):
   ```bash
   npm run dev
   ```
4. Verifique a tipagem TypeScript e gere o build de produção:
   ```bash
   npm run lint
   npm run build
   npm start
   ```
