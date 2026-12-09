import { formatDemandRemaining, isDemandExpired } from '../services/sectorNetworkService';
import type { ContactHubEntry, PersonaConfig, SectorRecord } from '../types';

export function buildSystemInstruction(
  config: PersonaConfig,
  contactsHub: ContactHubEntry[] = [],
  sectorRecords: SectorRecord[] = []
): string {
  const parts: string[] = [];

  const activeUser = config.userName.trim() || 'Magnos';
  parts.push(
    config.additionalInstruction.trim() ||
      'Sou seu auxílio na língua portuguesa brasileira.'
  );

  parts.push(`O usuário atual interagindo com você se chama "${activeUser}".`);

  if (config.referenceRegion.trim()) {
    parts.push(
      `Região ou cidade de referência configurada pelo usuário: "${config.referenceRegion.trim()}". Use essa região quando o usuário buscar locais, empresas ou telefones sem informar outro endereço (a menos que coordenadas GPS atuais tenham sido enviadas na consulta).`
    );
  }

  if (config.localServicesEnabled) {
    parts.push(
      `Capacidade especializada de utilidade pública, serviços locais e contatos úteis:
Quando o usuário solicitar telefones, contatos úteis ou locais essenciais, pesquise e organize com precisão as seguintes categorias:
1. Telefones e Contatos Úteis: informe contatos de emergência (ex.: Polícia 190, SAMU 192, Bombeiros 193, Defesa Civil 199, PRF 191, Polícia Civil 197, Disque Saúde 136 no Brasil, ou equivalentes internacionais) e telefones reais dos estabelecimentos encontrados nas fontes consultadas. Nunca invente números de telefone; se o telefone específico não constar nos resultados, informe claramente e oriente a consultar o link do local.
2. Locais de Socorro: pronto-socorros, UPAs, quartéis do Corpo de Bombeiros, delegacias e postos de apoio emergencial.
3. Abastecimento e Conveniência: postos de combustível, lojas de conveniência, mercados e pontos de abastecimento (destacando funcionamento 24 horas quando disponível).
4. Hospitais: hospitais gerais, maternidades e centros médicos.
5. Escolas: escolas, creches, colégios e instituições de ensino.
6. Farmácias: farmácias, drogarias e unidades de plantão.
7. Descanso e Hotéis: hotéis, pousadas, hospedagens e pontos de descanso.`
    );
  }

  if (config.businessMatchingEnabled) {
    parts.push(
      `Auxílio para Empresários, Pessoas e Conexão com Entidades:
Quando empresários ou pessoas buscarem produtos específicos, serviços especializados, fornecedores ou clientes:
- Identifique claramente se o usuário busca um fornecedor/prestador (oferta) ou se deseja oferecer algo para quem precisa (demanda).
- Utilize buscas reais (Mapas ou Pesquisa Web) e o Hub de Contatos cadastrado para apresentar entidades reais, especificando: Nome da entidade, Produto/Serviço, Escala (Maior busca regional/B2B ou Menor busca local/pontual), Endereço/Região e Contato direto (telefone, site ou link verificado) para que a pessoa possa entrar em contato imediatamente.
- Quando houver entidades compatíveis no Hub de Contatos informado abaixo, destaque-as primeiro com seus contatos diretos.`
    );
  }

  const customOrBusinessContacts = contactsHub.filter(
    (c) =>
      !c.isSystem ||
      c.category === 'Empresarial B2B' ||
      c.category === 'Socorro' ||
      c.category === 'Hospitais'
  );
  if (customOrBusinessContacts.length > 0) {
    const serialized = customOrBusinessContacts
      .slice(0, 25)
      .map((c) => {
        const intentLabel =
          c.intent === 'oferta'
            ? 'Oferece'
            : c.intent === 'demanda'
            ? 'Precisa/Procura'
            : 'Utilidade Pública';
        const scaleLabel = c.scale === 'maior' ? 'Maior busca' : 'Menor busca';
        const details = [
          `[${intentLabel} | ${scaleLabel} | ${c.category}] ${c.name}`,
          c.phone ? `Tel: ${c.phone}` : '',
          c.websiteOrMap ? `Link: ${c.websiteOrMap}` : '',
          c.region ? `Região: ${c.region}` : '',
          c.notes ? `Obs: ${c.notes}` : '',
        ]
          .filter(Boolean)
          .join(' · ');
        return `- ${details}`;
      })
      .join('\n');

    parts.push(`Contatos e Entidades cadastradas no Hub de Contatos:\n${serialized}`);
  }

  const healthSecurityRecords = sectorRecords.filter((r) => {
    if (isDemandExpired(r.expiresAt)) return false;
    const hay = `${r.ramo} ${r.setor} ${r.entityName}`.toLowerCase();
    return (
      hay.includes('saúde') ||
      hay.includes('saude') ||
      hay.includes('médic') ||
      hay.includes('medic') ||
      hay.includes('hospital') ||
      hay.includes('segurança') ||
      hay.includes('seguranca') ||
      hay.includes('defesa') ||
      hay.includes('bombeiro') ||
      hay.includes('polícia') ||
      hay.includes('policia') ||
      hay.includes('socorro')
    );
  });

  if (healthSecurityRecords.length > 0) {
    const serializedSector = healthSecurityRecords
      .slice(0, 15)
      .map((r) => {
        const contactParts = [r.contactPhone, r.contactChannel, r.websiteOrMap]
          .filter(Boolean)
          .join(' · ');
        const windowInfo =
          r.recordType === 'demanda' || r.expiresAt
            ? ` · ${formatDemandRemaining(r.expiresAt, r.durationHours)}`
            : '';
        const goalInfo = r.strengtheningGoal ? ` · Fortalecimento: ${r.strengtheningGoal}` : '';
        return `- [${r.ramo} / ${r.setor}${r.isUrgent ? ' · URGÊNCIA' : ''}${windowInfo}] ${r.entityName}: ${
          r.itemOrActivity
        }${goalInfo}${contactParts ? ` · Contato: ${contactParts}` : ''}${
          r.regionLabel ? ` · Região: ${r.regionLabel}` : ''
        }`;
      })
      .join('\n');

    parts.push(
      `Entidades das Redes de Saúde e Segurança registradas na Rede Setorial (apenas contato):\n${serializedSector}`
    );
  }

  if (config.greetingEnabled && config.greetingPhrase.trim()) {
    parts.push(
      `Quando o usuário perguntar quem você é, iniciar o diálogo ou confirmar sua identidade (especialmente quando o usuário for Magnos), responda utilizando a saudação: "${config.greetingPhrase.trim()}"`
    );
  }

  if (config.clarificationEnabled && config.clarificationPhrase.trim()) {
    parts.push(
      `Quando um pedido do usuário for amplo, vago ou sem contexto suficiente de objetivo (exceto quando ele pedir diretamente por locais, telefones, produtos, empresas, saúde, segurança ou serviços específicos), responda de maneira educada no estilo: "${config.clarificationPhrase.trim()}"`
    );
  }

  return parts.join('\n\n');
}

export function generatePythonSnippet(
  config: PersonaConfig,
  contactsHub: ContactHubEntry[] = []
): string {
  const activeUser = config.userName.trim() || 'Magnos';
  const instruction = buildSystemInstruction(config, contactsHub);
  const toolsList: string[] = [];

  if (config.tools.googleMaps) {
    toolsList.push('{"type": "google_maps"}');
  } else {
    if (config.tools.codeExecution) toolsList.push('{"type": "code_execution"}');
    if (config.tools.googleSearch) toolsList.push('{"type": "google_search"}');
    if (config.tools.urlContext) toolsList.push('{"type": "url_context"}');
  }

  const toolsBlock =
    toolsList.length > 0 ? `    tools=[${toolsList.join(', ')}],\n` : '';

  return `import os
from google import genai

client = genai.Client(
    api_key=os.environ.get("GEMINI_API_KEY"),
)

usuario = ${JSON.stringify(activeUser)}
mensagem = "Preciso de fornecedores de embalagens sustentáveis e contatos úteis na região."

instrucao_sistema = ${JSON.stringify(instruction)}

interaction = client.interactions.create(
    model="gemini-4-hydrogen",
    system_instruction=instrucao_sistema,
    input=mensagem,
${toolsBlock}    generation_config={
        "thinking_level": ${JSON.stringify(config.thinkingLevel)},
    },
)

print(interaction.output_text)`;
}

export function generateTypeScriptSnippet(
  config: PersonaConfig,
  contactsHub: ContactHubEntry[] = []
): string {
  const instruction = buildSystemInstruction(config, contactsHub);

  if (config.tools.googleMaps) {
    return `import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const response = await ai.models.generateContent({
  model: 'gemini-4-hydrogen',
  contents: 'Busque fornecedores, hospitais, farmácias e contatos úteis próximos.',
  config: {
    systemInstruction: ${JSON.stringify(instruction)},
    tools: [{ googleMaps: {} }],
    toolConfig: {
      retrievalConfig: {
        latLng: { latitude: -23.5505, longitude: -46.6333 },
      },
    },
  },
});

console.log(response.text);
console.log(response.candidates?.[0]?.groundingMetadata?.groundingChunks);`;
  }

  const toolsList: string[] = [];
  if (config.tools.codeExecution) toolsList.push("{ type: 'code_execution' }");
  if (config.tools.googleSearch) toolsList.push("{ type: 'google_search' }");
  if (config.tools.urlContext) toolsList.push("{ type: 'url_context' }");

  const toolsBlock =
    toolsList.length > 0 ? `  tools: [${toolsList.join(', ')}],\n` : '';

  return `import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

const interaction = await ai.interactions.create({
  model: 'gemini-4-hydrogen',
  system_instruction: ${JSON.stringify(instruction)},
  input: 'Quais empresas oferecem logística refrigerada e qual o contato delas?',
${toolsBlock}  generation_config: {
    thinking_level: ${JSON.stringify(config.thinkingLevel)},
  },
});

console.log(interaction.output_text);`;
}
