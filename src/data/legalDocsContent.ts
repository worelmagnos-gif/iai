export interface LegalSection {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface LegalDocumentMeta {
  appName: string;
  shortName: string;
  controllerName: string;
  contactEmail: string;
  effectiveDate: string;
  jurisdiction: string;
  devDomain: string;
  sharedDomain: string;
}

export const LEGAL_META: LegalDocumentMeta = {
  appName: 'IAI Magnos — Inteligência Artificial Internacional',
  shortName: 'IAI Magnos',
  controllerName: 'IAI Magnos / Responsável Legal: worelmagnos@gmail.com',
  contactEmail: 'worelmagnos@gmail.com',
  effectiveDate: '08 de dezembro de 2026',
  jurisdiction: 'República Federativa do Brasil (LGPD — Lei nº 13.709/2018 e Marco Civil da Internet)',
  devDomain: 'https://ais-dev-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app',
  sharedDomain: 'https://ais-pre-24pzitto6hxdhjfzllr7ep-781905070963.us-west2.run.app',
};

export const PRIVACY_POLICY_SECTIONS: LegalSection[] = [
  {
    id: 'coleta',
    title: '01. Dados Coletados e Finalidades Específicas',
    paragraphs: [
      'A IAI Magnos coleta apenas os dados estritamente necessários para fornecer atendimento por inteligência artificial, localização regional, rede corporativa setorial e organização de pontos de urgência nas versões Site (Web) e Mobile (PWA).',
    ],
    bullets: [
      'Identificação e Acesso Multi-IA: Nome completo, nome da IA, CPF mascarado e identificador técnico de validação para garantir a política de 1 IA por CPF, além de credenciais opcionais de recuperação (Gmail, telefone/SMS e GitHub).',
      'Geolocalização (GPS Regional 20 km e Localizador de Região): Coordenadas geográficas (latitude e longitude) obtidas somente mediante autorização expressa do usuário no navegador para centralizar buscas no mapa, calcular distâncias na Rede Regional/Setorial e georreferenciar pontos de urgência.',
      'Microfone (Ditado de Voz): Capturado localmente apenas quando o usuário aciona explicitamente o botão de ditado por voz na aba Atividades.',
      'Conversas, Contatos e Protocolos: Histórico de mensagens enviadas ao assistente, contatos salvos no Hub de Contatos, registros da Rede Setorial (exclusivamente contato corporativo, sem marketing) e pontos cadastrados na lista de Urgência.',
      'Área Médica, Segurança e Autorizações TJE: Registros de protocolos SBAR e atos autorizadores do Tribunal de Justiça Estadual (TJE) inseridos pelo usuário para habilitar o modo auxiliar de emergência no chatbot.',
    ],
  },
  {
    id: 'google-apis',
    title: '02. Conformidade com Serviços Google (Firebase, Maps, OAuth e Gemini)',
    paragraphs: [
      'Este aplicativo utiliza infraestruturas oficiais do Google Cloud e Google Firebase, observando integralmente a Política de Dados do Usuário dos Serviços de API do Google (Google API Services User Data Policy), incluindo os requisitos de Uso Limitado (Limited Use).',
    ],
    bullets: [
      'Firebase Authentication e Cloud Firestore: Utilizados para autenticação segura (E-mail/Senha, Google Sign-In, Telefone e GitHub) e armazenamento isolado por usuário com regras de segurança (firestore.rules).',
      'Google Maps Platform (Maps JS, Places New, Geocoding, Routes e Street View): O uso de mapas, rotas e geolocalização está sujeito também aos Termos de Serviço Adicionais do Google Maps/Google Earth e à Política de Privacidade do Google (https://policies.google.com/privacy).',
      'Google Gemini API (@google/genai): As consultas enviadas no chat e na análise de demanda setorial são processadas via servidor protegido (/api/*) sem exposição de chaves privadas no navegador.',
      'Não comercialização de dados: A IAI Magnos não vende dados pessoais, não exibe anúncios direcionados com dados de usuário do Google e não permite publicidade ou marketing na Rede Setorial.',
    ],
  },
  {
    id: 'armazenamento',
    title: '03. Armazenamento, Segurança e Retenção',
    paragraphs: [
      'Os registros em nuvem são armazenados no projeto Firebase Firestore configurado para a aplicação, com isolamento por identificador de usuário (UID) e validação estrita de esquema. Dados de sessão local (quando não autenticado em nuvem) permanecem armazenados no localStorage do próprio dispositivo.',
      'Senhas, padrões gráficos e vínculos biométricos locais utilizam hash criptográfico com salt e WebAuthn nativo do dispositivo, sem exposição de segredos em texto claro.',
    ],
  },
  {
    id: 'direitos-lgpd',
    title: '04. Direitos do Titular (LGPD) e Exclusão de Dados',
    paragraphs: [
      'Nos termos da Lei Geral de Proteção de Dados (Lei nº 13.709/2018), você pode confirmar, acessar, corrigir, revogar permissões (como GPS e microfone nas configurações do navegador/dispositivo) e excluir seus registros diretamente no aplicativo ou solicitando remoção completa ao controlador.',
    ],
    bullets: [
      'Exclusão direta no app: Conversas, contatos, postagens na Rede, registros setoriais, pontos de urgência, protocolos e autorizações TJE podem ser excluídos a qualquer momento pelos controles da própria interface.',
      'Solicitações formais e exclusão de conta: Envie pedido para worelmagnos@gmail.com informando o e-mail ou identificador da IA cadastrada.',
    ],
  },
];

export const TERMS_OF_USE_SECTIONS: LegalSection[] = [
  {
    id: 'aceite',
    title: '01. Objeto e Aceitação dos Termos',
    paragraphs: [
      'Ao acessar ou instalar a IAI Magnos em sua Versão Site (navegador desktop) ou Versão Mobile (aplicativo web instalável PWA), o usuário concorda com estes Termos de Uso e com a Política de Privacidade vigente.',
    ],
  },
  {
    id: 'uso-permitido',
    title: '02. Regras de Uso, Política Anti-Marketing e Veracidade',
    paragraphs: [
      'O usuário compromete-se a utilizar a plataforma de forma lícita, fornecendo informações verdadeiras no cadastro único por CPF e nas interações empresariais e públicas.',
    ],
    bullets: [
      'Proibição de Marketing na Rede Setorial: A Rede Setorial no Mapa destina-se exclusivamente ao compartilhamento de demandas operacionais, capacidades produtivas e contatos diretos entre entidades do mesmo ramo e setor. Propagandas, spam e textos promocionais são bloqueados.',
      'Segurança de Acesso: Cada usuário é responsável pela guarda da sua senha, desenho de padrão e dispositivo biométrico.',
      'Versão Site e Versão Mobile: Ambas as interfaces oferecem acesso às mesmas contas e dados, adaptando a ergonomia para telas desktop ou uso móvel instalável.',
    ],
  },
  {
    id: 'saude-seguranca-tje',
    title: '03. Comunicação Estruturada (Saúde/Segurança) e Autorização TJE',
    paragraphs: [
      'O modo de Linguagem Estruturada (SBAR) e o modo de Emergência no Chatbot autorizado pelo Tribunal de Justiça Estadual (TJE) constituem ferramentas auxiliares de organização de informações e articulação com redes de saúde e segurança.',
    ],
    bullets: [
      'Não substitui atendimento oficial de emergência: Em risco imediato à vida, incêndio ou ocorrência policial em curso, ligue diretamente para SAMU 192, Corpo de Bombeiros 193, Polícia Militar 190 ou Defesa Civil 199.',
      'Responsabilidade pelo Ato TJE: Somente usuários legalmente respaldados por ato, portaria ou decisão vigente do Tribunal de Justiça Estadual podem ativar o modo Emergência Chatbot (TJE). Registros vencidos ou revogados são bloqueados no cliente e no servidor.',
      'Caráter informativo: A IAI Magnos não realiza diagnóstico médico definitivo nem substitui autoridades policiais, judiciais ou equipes de socorro.',
    ],
  },
  {
    id: 'terceiros',
    title: '04. Serviços de Terceiros e Limitação de Responsabilidade',
    paragraphs: [
      'Funcionalidades de mapa, rotas, buscas na web e autenticação utilizam APIs do Google (Google Maps Platform, Firebase e Gemini) e GitHub. A disponibilidade contínua desses serviços externos segue os respectivos termos de serviço dos provedores.',
      'Estes Termos podem ser atualizados para adequação legal ou técnica, sendo a versão vigente publicada permanentemente nos endereços públicos do aplicativo.',
    ],
  },
];

export interface GoogleComplianceItem {
  surface: string;
  fieldLabel: string;
  recommendedValue: string;
  notes: string;
}

export function getGoogleComplianceChecklist(origin: string): GoogleComplianceItem[] {
  const cleanOrigin = origin.replace(/\/$/, '') || LEGAL_META.sharedDomain;
  return [
    {
      surface: 'Google Cloud · Tela de Consentimento OAuth',
      fieldLabel: 'Link da página inicial do aplicativo',
      recommendedValue: `${cleanOrigin}/`,
      notes: 'URL principal pública da aplicação (versão Site e Mobile PWA).',
    },
    {
      surface: 'Google Cloud · Tela de Consentimento OAuth',
      fieldLabel: 'Link da Política de Privacidade',
      recommendedValue: `${cleanOrigin}/privacidade`,
      notes: 'Endpoint público HTML direto (HTTP 200 sem exigir login), compatível com verificação OAuth do Google.',
    },
    {
      surface: 'Google Cloud · Tela de Consentimento OAuth',
      fieldLabel: 'Link dos Termos de Serviço',
      recommendedValue: `${cleanOrigin}/termos`,
      notes: 'Endpoint público HTML direto com Termos de Uso, política anti-marketing e cláusula auxiliar TJE/Saúde/Segurança.',
    },
    {
      surface: 'Google Cloud · Domínios Autorizados (OAuth / Firebase)',
      fieldLabel: 'Domínios publicados',
      recommendedValue: `${LEGAL_META.devDomain.replace('https://', '')} | ${LEGAL_META.sharedDomain.replace('https://', '')}`,
      notes: 'Adicionar em Firebase Authentication > Settings > Authorized domains e Google Cloud OAuth Authorized Domains.',
    },
    {
      surface: 'Google Maps Platform · Restrições de Chave API',
      fieldLabel: 'Referenciadores HTTP (Sites)',
      recommendedValue: `${LEGAL_META.sharedDomain}/*`,
      notes: 'Habilitar Maps JavaScript API, Places API (New), Geocoding API, Routes API e Street View.',
    },
    {
      surface: 'Google Play Console / PWA Mobile',
      fieldLabel: 'URL da Política de Privacidade e Manifest PWA',
      recommendedValue: `${cleanOrigin}/privacidade · ${cleanOrigin}/manifest.webmanifest`,
      notes: 'Manifest standalone configurado com ícones 192x192, 512x512 e maskable 512x512.',
    },
  ];
}

export function renderStandaloneLegalHtml(
  docType: 'privacidade' | 'termos' | 'google-docs',
  baseUrl: string
): string {
  const cleanBase = baseUrl.replace(/\/$/, '') || LEGAL_META.sharedDomain;
  const isPrivacy = docType === 'privacidade';
  const isTerms = docType === 'termos';
  const title = isPrivacy
    ? `Política de Privacidade — ${LEGAL_META.shortName}`
    : isTerms
      ? `Termos de Uso — ${LEGAL_META.shortName}`
      : `Documentação Google & Conformidade — ${LEGAL_META.shortName}`;

  const sections = isPrivacy
    ? PRIVACY_POLICY_SECTIONS
    : isTerms
      ? TERMS_OF_USE_SECTIONS
      : [];

  const checklist = getGoogleComplianceChecklist(cleanBase);

  const escapeHtml = (str: string) =>
    str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');

  const bodyContent =
    docType === 'google-docs'
      ? `
        <section class="card">
          <h2>Checklist Oficial de Publicação e Verificação Google</h2>
          <p>Estes endereços públicos e parâmetros estruturais foram configurados para atender às exigências de verificação do Google Cloud OAuth, Firebase Authentication, Google Maps Platform e distribuição Mobile PWA / Google Play.</p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Serviço Google</th>
                  <th>Campo</th>
                  <th>Valor / URL Oficial</th>
                  <th>Observação</th>
                </tr>
              </thead>
              <tbody>
                ${checklist
                  .map(
                    (row) => `
                  <tr>
                    <td><strong>${escapeHtml(row.surface)}</strong></td>
                    <td>${escapeHtml(row.fieldLabel)}</td>
                    <td><code>${escapeHtml(row.recommendedValue)}</code></td>
                    <td>${escapeHtml(row.notes)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </section>
      `
      : sections
          .map(
            (sec) => `
          <section class="card" id="${escapeHtml(sec.id)}">
            <h2>${escapeHtml(sec.title)}</h2>
            ${sec.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
            ${
              sec.bullets && sec.bullets.length > 0
                ? `<ul>${sec.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`
                : ''
            }
          </section>
        `
          )
          .join('');

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(title)} — Documentação oficial pública para conformidade Google e LGPD." />
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #f8fafc; color: #0f172a; line-height: 1.6; }
    header { background: #ffffff; border-bottom: 1px solid #e2e8f0; padding: 16px 24px; }
    .header-inner { max-width: 920px; margin: 0 auto; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
    .brand { font-weight: 700; font-size: 18px; color: #0f172a; text-decoration: none; }
    nav { display: flex; flex-wrap: wrap; gap: 16px; font-size: 14px; }
    nav a { color: #475569; text-decoration: none; font-weight: 500; }
    nav a.active { color: #1d4ed8; font-weight: 600; text-decoration: underline; }
    .cta { background: #0f172a; color: #ffffff; padding: 8px 14px; border-radius: 8px; text-decoration: none; font-size: 13px; font-weight: 600; }
    main { max-width: 920px; margin: 32px auto; padding: 0 20px 48px; }
    h1 { font-size: 28px; margin: 0 0 8px; letter-spacing: -0.02em; }
    .meta { font-size: 13px; color: #475569; margin-bottom: 24px; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px 24px; margin-bottom: 16px; }
    .card h2 { font-size: 17px; margin: 0 0 10px; color: #0f172a; }
    .card p { font-size: 14px; color: #334155; margin: 0 0 10px; }
    .card ul { margin: 8px 0 0; padding-left: 20px; font-size: 14px; color: #334155; }
    .card li { margin-bottom: 6px; }
    .table-wrap { overflow-x: auto; margin-top: 12px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
    th { background: #f8fafc; font-weight: 600; color: #0f172a; }
    code { background: #f1f5f9; padding: 2px 6px; border-radius: 4px; font-size: 12px; word-break: break-all; }
    footer { max-width: 920px; margin: 0 auto 40px; padding: 0 20px; font-size: 13px; color: #64748b; }
  </style>
</head>
<body>
  <header>
    <div class="header-inner">
      <a href="${escapeHtml(cleanBase)}/" class="brand">${escapeHtml(LEGAL_META.shortName)}</a>
      <nav aria-label="Documentação pública">
        <a href="${escapeHtml(cleanBase)}/privacidade" class="${isPrivacy ? 'active' : ''}">Política de Privacidade</a>
        <a href="${escapeHtml(cleanBase)}/termos" class="${isTerms ? 'active' : ''}">Termos de Uso</a>
        <a href="${escapeHtml(cleanBase)}/google-docs" class="${docType === 'google-docs' ? 'active' : ''}">Documentação Google</a>
      </nav>
      <a href="${escapeHtml(cleanBase)}/" class="cta">Abrir Aplicativo</a>
    </div>
  </header>
  <main>
    <h1>${escapeHtml(title)}</h1>
    <div class="meta">
      Aplicativo: ${escapeHtml(LEGAL_META.appName)} · Vigência: ${escapeHtml(LEGAL_META.effectiveDate)} · Contato: ${escapeHtml(LEGAL_META.contactEmail)}
    </div>
    ${bodyContent}
  </main>
  <footer>
    ${escapeHtml(LEGAL_META.controllerName)} · ${escapeHtml(LEGAL_META.jurisdiction)}
  </footer>
</body>
</html>`;
}
