# IAI Magnos — Inteligência Artificial Internacional

Estúdio interativo e servidor full-stack da **IAI Magnos** desenvolvido com React, TypeScript, Express, Firebase (Authentication e Firestore), Google Maps Platform e Gemini.

## Funcionalidades

- **Acesso Multi-IA por CPF, Padrão, Senha e Digital**: Cada IA possui seu próprio CPF, senha, desenho de padrão e verificação biométrica (quando disponível no dispositivo), além de troca rápida de IA no dispositivo.
- **Conversa Inteligente**: Atendimento com reconhecimento do usuário ativo, saudação personalizada, histórico sincronizado em nuvem e ferramentas integradas (Mapas, Pesquisa Web, Execução de Código Python e Contexto de URL).
- **Lançar na Rede (Grupos Empresariais e Pessoas Próximas)**: Canal regional em tempo real no Firestore para empresas, cooperativas, associações e pessoas próximas publicarem ofertas, demandas, grupos/mutirões e avisos de utilidade pública com alcance GPS (padrão de 20 km), respostas ao vivo e integração direta com o mapa e o chatbot.
- **GPS Regional de 20 km (Google Maps Platform)**: Mapa interativo centralizado no GPS em tempo real com raio ajustável (1 km a 50 km, padrão de 20 km), tipos de mapa (padrão, satélite, híbrido e terreno), inclinação 3D e bússola, camadas ao vivo (trânsito, transporte público e ciclovias), busca e autocomplete de locais (Places API New), cálculo de rotas com trânsito (Routes API), Street View 360° e exibição de marcadores lançados na rede.
- **Atividades Inclusivas e Acessibilidade**: Modos dedicados para deficiência física (varredura por tecla única, botões ampliados e ditado por microfone), deficiência auditiva (alertas visuais, vibração tátil e roteiros em texto), deficiência visual (síntese de voz, alto contraste e ampliação de texto) e atenção/foco (temporizador visual e instruções passo a passo).
- **Empresas B2B/B2C e Hub de Contatos**: Diretório de entidades, empresas e utilidades públicas (SAMU, Bombeiros, Polícia, Defesa Civil, Saúde, Sebrae) com discagem direta, cópia de telefone e envio imediato para o chatbot ou para a Rede Regional.
- **Configurações, Recuperação e GitHub**: Alteração de senha e padrão com vínculo e recuperação via Gmail, Telefone (SMS) e GitHub, além de exportação de página HTML autônoma e verificação de repositório no GitHub.

## Permissões e Checklist para Publicação

As permissões de execução necessárias já estão declaradas no projeto, e os itens abaixo garantem o funcionamento completo após publicar:

1. **Permissões de Navegador (`metadata.json`)**:
   - `geolocation`: necessária para o **GPS Regional de 20 km** e cálculo de distância na aba **Rede**.
   - `microphone`: necessária para ditado por voz na aba **Atividades**.
2. **Variáveis de Ambiente e Segredos (`.env.example`)**:
   - `GEMINI_API_KEY`: chave de API do Gemini no servidor (`server.ts`).
   - `VITE_GOOGLE_MAPS_API_KEY`: chave do Google Maps Platform (Maps JS, Places New, Routes e Street View) restrita aos domínios HTTP publicados.
   - `APP_URL`: URL pública onde o aplicativo está hospedado.
3. **Firebase Authentication e Firestore (`firebase-applet-config.json` / `firestore.rules`)**:
   - Adicione os dois domínios do aplicativo em **Authentication > Settings > Authorized domains** no Firebase Console:
     - `ais-dev-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app`
     - `ais-pre-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app`
   - Confirme que os provedores desejados (**E-mail/senha**, **Google**, **Telefone** e **GitHub**) estejam ativos em **Authentication > Sign-in method**.
   - Mantenha as regras `firestore.rules` implantadas no projeto.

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
