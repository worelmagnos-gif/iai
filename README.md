# IAI Magnos — Inteligência Artificial Internacional

Estúdio interativo e servidor de atendimento da **IAI Magnos** desenvolvido com React, TypeScript, Express e Gemini (`gemini-4-hydrogen`).

## Funcionalidades

- **Conversa Inteligente**: Atendimento com reconhecimento do usuário ativo, saudação personalizada e esclarecimento educado.
- **Busca de Serviços e Contatos Úteis**: Integração com Google Maps e Pesquisa Web para localizar telefones úteis, locais de socorro, abastecimento e conveniência, hospitais, escolas, farmácias, descanso e hotéis.
- **Empresas e Serviços (B2B / B2C)**: Conexão direta entre empresários, pessoas e entidades que oferecem ou procuram produtos e serviços específicos.
- **Hub de Contatos (Aba Direita)**: Organização entre maiores e menores buscas com discagem rápida, cópia de telefone e salvamento direto a partir do chat.
- **Host HTML e GitHub**: Exportação de página HTML autônoma do chatbot com pré-visualização em tempo real e integração com repositório GitHub.

## Execução Local

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Configure a variável de ambiente `GEMINI_API_KEY` (use `.env.example` como referência).
3. Inicie o servidor em modo de desenvolvimento:
   ```bash
   npm run dev
   ```
4. Para compilar e iniciar em produção:
   ```bash
   npm run build
   npm start
   ```
