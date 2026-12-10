import crypto from 'crypto';

export type MagnosThinkingLevel = 'low' | 'medium';
export type AnalyticalReasoningMode = 'auto' | 'low' | 'medium';

export interface AnalyticalContactInput {
  name?: string;
  category?: string;
  intent?: string;
  scale?: string;
  region?: string;
}

export interface AnalyticalSectorRecordInput {
  entityName?: string;
  ramo?: string;
  setor?: string;
  recordType?: string;
  itemOrActivity?: string;
  durationHours?: number;
  isUrgent?: boolean;
  regionLabel?: string;
  status?: string;
}

export interface AnalyticalUrgentInput {
  kind?: string;
  title?: string;
  priority?: string;
  status?: string;
  ramo?: string;
  regionLabel?: string;
}

export interface AnalyticalAtlasInput {
  title?: string;
  nodeKind?: string;
  accessCategory?: string;
  regionLabel?: string;
  status?: string;
}

export interface AnalyticalCommInput {
  area?: string;
  senderRole?: string;
  subject?: string;
  allowPeerWhatsapp?: boolean;
  regionLabel?: string;
  status?: string;
}

export interface AnalyticalDocInput {
  id?: string;
  agentId?: string;
  title?: string;
  category?: string;
  content?: string;
  sourceKind?: string;
}

export interface AnalyticalSnapshotInput {
  regionLabel?: string;
  contacts?: AnalyticalContactInput[];
  sectorRecords?: AnalyticalSectorRecordInput[];
  urgentItems?: AnalyticalUrgentInput[];
  atlasNodes?: AnalyticalAtlasInput[];
  communicationMessages?: AnalyticalCommInput[];
  ragDocuments?: AnalyticalDocInput[];
  customDatasetLabel?: string;
  customDatasetRows?: Array<Record<string, unknown>>;
}

export interface RamoBreakdownRow {
  ramo: string;
  demandas: number;
  capacidades: number;
  contatosDiretos: number;
  urgentes: number;
  avgDurationHours: number | null;
}

export interface RegionBreakdownRow {
  region: string;
  totalRegistros: number;
  urgenciasAbertas: number;
  nosAtlas: number;
}

export interface CommAreaBreakdownRow {
  area: string;
  totalMensagens: number;
  comWhatsapp: number;
}

export interface AnalyticalSummaryReport {
  generatedAt: string;
  fingerprint: string;
  model: 'gemini-4-hydrogen';
  reasoningPolicy: {
    allowedLevels: ['low', 'medium'];
    defaultLevel: MagnosThinkingLevel;
    description: string;
  };
  overview: {
    totalAnalyticalRecords: number;
    contactsCount: number;
    contactsOferta: number;
    contactsDemanda: number;
    contactsUtilidade: number;
    activeSectorRecords: number;
    sectorDemandas: number;
    sectorCapacidades: number;
    sectorContatosDiretos: number;
    sectorUrgentes: number;
    demandCapacityGap: number;
    avgDemandWindowHours: number | null;
    openUrgenciesCount: number;
    criticalUrgenciesCount: number;
    activeAtlasNodesCount: number;
    activeCommThreadsCount: number;
    whatsappEnabledCommCount: number;
    ragDocumentsCount: number;
    analyticalDocsCount: number;
  };
  byRamo: RamoBreakdownRow[];
  byRegion: RegionBreakdownRow[];
  byCommunicationArea: CommAreaBreakdownRow[];
  customDatasetsPreview: Array<{
    title: string;
    category: string;
    chars: number;
    preview: string;
  }>;
}

export function normalizeMagnosThinkingLevel(
  raw: unknown,
  fallback: MagnosThinkingLevel = 'medium'
): MagnosThinkingLevel {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'low' || cleaned === 'minimal' || cleaned === 'baixo') {
    return 'low';
  }
  if (cleaned === 'medium' || cleaned === 'medio' || cleaned === 'médio') {
    return 'medium';
  }
  // Enforce low-to-medium ceiling: clamp 'high' / 'xhigh' to 'medium'
  if (cleaned === 'high' || cleaned === 'xhigh' || cleaned === 'alto' || cleaned === 'max') {
    return 'medium';
  }
  return fallback;
}

export function calibrateAnalyticalReasoningLevel(
  promptText: string,
  requestedMode: AnalyticalReasoningMode = 'auto'
): {
  level: MagnosThinkingLevel;
  reason: string;
} {
  if (requestedMode === 'low') {
    return {
      level: 'low',
      reason: 'Nível Baixo selecionado para leitura direta de indicadores e menor latência.',
    };
  }
  if (requestedMode === 'medium') {
    return {
      level: 'medium',
      reason: 'Nível Médio selecionado para cruzamento analítico entre setores, região e urgências.',
    };
  }

  const normalized = promptText
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const mediumKeywords = [
    'compar',
    'cruzar',
    'cruzamento',
    'correlac',
    'tendenc',
    'deficit',
    'gargalo',
    'lacuna',
    'prioriz',
    'diagnost',
    'analise',
    'analis',
    'proporc',
    'distribuic',
    'impacto',
    'estrateg',
    'matriz',
    'ranking',
    'por que',
    'porque',
    'plano',
  ];

  const isMultiClause = normalized.length > 130 || (normalized.match(/\?/g)?.length ?? 0) > 1;
  const hitsMediumKeyword = mediumKeywords.some((kw) => normalized.includes(kw));

  if (hitsMediumKeyword || isMultiClause) {
    return {
      level: 'medium',
      reason:
        'Calibrado automaticamente para Médio (cruzamento multidimensional e síntese analítica).',
    };
  }

  return {
    level: 'low',
    reason: 'Calibrado automaticamente para Baixo (consulta objetiva de KPIs e contagens).',
  };
}

function cleanRegionName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().slice(0, 80);
}

export function computeAnalyticalSummary(
  input: AnalyticalSnapshotInput = {}
): AnalyticalSummaryReport {
  const contacts = Array.isArray(input.contacts) ? input.contacts : [];
  const sectorRecords = Array.isArray(input.sectorRecords)
    ? input.sectorRecords.filter((r) => !r.status || r.status === 'ativo')
    : [];
  const urgentItems = Array.isArray(input.urgentItems)
    ? input.urgentItems.filter((u) => u.status !== 'resolvido')
    : [];
  const atlasNodes = Array.isArray(input.atlasNodes)
    ? input.atlasNodes.filter((n) => !n.status || n.status === 'ativo')
    : [];
  const commMsgs = Array.isArray(input.communicationMessages)
    ? input.communicationMessages.filter((m) => !m.status || m.status === 'ativo')
    : [];
  const ragDocs = Array.isArray(input.ragDocuments) ? input.ragDocuments : [];

  const contactsOferta = contacts.filter((c) => c.intent === 'oferta').length;
  const contactsDemanda = contacts.filter((c) => c.intent === 'demanda').length;
  const contactsUtilidade = contacts.filter((c) => c.intent === 'utilidade').length;

  const sectorDemandas = sectorRecords.filter((r) => r.recordType === 'demanda').length;
  const sectorCapacidades = sectorRecords.filter((r) => r.recordType === 'capacidade').length;
  const sectorContatosDiretos = sectorRecords.filter(
    (r) => r.recordType === 'contato_direto'
  ).length;
  const sectorUrgentes = sectorRecords.filter((r) => Boolean(r.isUrgent)).length;

  const durations = sectorRecords
    .map((r) => (typeof r.durationHours === 'number' && Number.isFinite(r.durationHours) ? r.durationHours : null))
    .filter((v): v is number => v !== null);
  const avgDemandWindowHours =
    durations.length > 0
      ? Math.round((durations.reduce((sum, h) => sum + h, 0) / durations.length) * 10) / 10
      : null;

  const criticalUrgenciesCount = urgentItems.filter((u) => u.priority === 'critica').length;
  const whatsappEnabledCommCount = commMsgs.filter((m) => Boolean(m.allowPeerWhatsapp)).length;

  const analyticalDocs = ragDocs.filter(
    (d) =>
      d.agentId === 'agent-base-analitica' ||
      (typeof d.category === 'string' && d.category.toLowerCase().includes('analit'))
  );

  // Breakdown by ramo
  const ramoMap = new Map<
    string,
    {
      demandas: number;
      capacidades: number;
      contatosDiretos: number;
      urgentes: number;
      durations: number[];
    }
  >();

  const ensureRamo = (ramoName: string) => {
    const key = ramoName.trim() || 'Não classificado';
    let entry = ramoMap.get(key);
    if (!entry) {
      entry = { demandas: 0, capacidades: 0, contatosDiretos: 0, urgentes: 0, durations: [] };
      ramoMap.set(key, entry);
    }
    return entry;
  };

  for (const r of sectorRecords) {
    const entry = ensureRamo(r.ramo || 'Geral');
    if (r.recordType === 'demanda') entry.demandas += 1;
    else if (r.recordType === 'capacidade') entry.capacidades += 1;
    else entry.contatosDiretos += 1;
    if (r.isUrgent) entry.urgentes += 1;
    if (typeof r.durationHours === 'number' && Number.isFinite(r.durationHours)) {
      entry.durations.push(r.durationHours);
    }
  }
  for (const u of urgentItems) {
    if (u.ramo) {
      const entry = ensureRamo(u.ramo);
      entry.urgentes += 1;
    }
  }

  const byRamo: RamoBreakdownRow[] = Array.from(ramoMap.entries())
    .map(([ramo, v]) => ({
      ramo,
      demandas: v.demandas,
      capacidades: v.capacidades,
      contatosDiretos: v.contatosDiretos,
      urgentes: v.urgentes,
      avgDurationHours:
        v.durations.length > 0
          ? Math.round((v.durations.reduce((s, n) => s + n, 0) / v.durations.length) * 10) / 10
          : null,
    }))
    .sort(
      (a, b) =>
        b.demandas + b.capacidades + b.urgentes - (a.demandas + a.capacidades + a.urgentes)
    )
    .slice(0, 12);

  // Breakdown by region
  const regionMap = new Map<
    string,
    { totalRegistros: number; urgenciasAbertas: number; nosAtlas: number }
  >();
  const bumpRegion = (rawRegion: unknown, field: 'totalRegistros' | 'urgenciasAbertas' | 'nosAtlas') => {
    const reg = cleanRegionName(rawRegion) || cleanRegionName(input.regionLabel) || 'Sem região definida';
    let entry = regionMap.get(reg);
    if (!entry) {
      entry = { totalRegistros: 0, urgenciasAbertas: 0, nosAtlas: 0 };
      regionMap.set(reg, entry);
    }
    entry[field] += 1;
  };

  for (const c of contacts) bumpRegion(c.region, 'totalRegistros');
  for (const r of sectorRecords) bumpRegion(r.regionLabel, 'totalRegistros');
  for (const u of urgentItems) bumpRegion(u.regionLabel, 'urgenciasAbertas');
  for (const n of atlasNodes) bumpRegion(n.regionLabel, 'nosAtlas');

  const byRegion: RegionBreakdownRow[] = Array.from(regionMap.entries())
    .map(([region, v]) => ({
      region,
      totalRegistros: v.totalRegistros,
      urgenciasAbertas: v.urgenciasAbertas,
      nosAtlas: v.nosAtlas,
    }))
    .sort(
      (a, b) =>
        b.totalRegistros + b.urgenciasAbertas + b.nosAtlas -
        (a.totalRegistros + a.urgenciasAbertas + a.nosAtlas)
    )
    .slice(0, 10);

  // Breakdown by communication area
  const commAreaMap = new Map<string, { totalMensagens: number; comWhatsapp: number }>();
  for (const m of commMsgs) {
    const area = (m.area || 'empresa').toLowerCase();
    let entry = commAreaMap.get(area);
    if (!entry) {
      entry = { totalMensagens: 0, comWhatsapp: 0 };
      commAreaMap.set(area, entry);
    }
    entry.totalMensagens += 1;
    if (m.allowPeerWhatsapp) entry.comWhatsapp += 1;
  }
  const byCommunicationArea: CommAreaBreakdownRow[] = Array.from(commAreaMap.entries())
    .map(([area, v]) => ({
      area,
      totalMensagens: v.totalMensagens,
      comWhatsapp: v.comWhatsapp,
    }))
    .sort((a, b) => b.totalMensagens - a.totalMensagens);

  const customDatasetsPreview = analyticalDocs.slice(0, 8).map((d) => ({
    title: (d.title || 'Dataset Analítico').slice(0, 120),
    category: (d.category || 'Analítico').slice(0, 60),
    chars: (d.content || '').length,
    preview: (d.content || '').trim().slice(0, 220),
  }));

  const totalAnalyticalRecords =
    contacts.length +
    sectorRecords.length +
    urgentItems.length +
    atlasNodes.length +
    commMsgs.length +
    ragDocs.length;

  const overview = {
    totalAnalyticalRecords,
    contactsCount: contacts.length,
    contactsOferta,
    contactsDemanda,
    contactsUtilidade,
    activeSectorRecords: sectorRecords.length,
    sectorDemandas,
    sectorCapacidades,
    sectorContatosDiretos,
    sectorUrgentes,
    demandCapacityGap: sectorDemandas - sectorCapacidades,
    avgDemandWindowHours,
    openUrgenciesCount: urgentItems.length,
    criticalUrgenciesCount,
    activeAtlasNodesCount: atlasNodes.length,
    activeCommThreadsCount: commMsgs.length,
    whatsappEnabledCommCount,
    ragDocumentsCount: ragDocs.length,
    analyticalDocsCount: analyticalDocs.length,
  };

  const fingerprint = crypto
    .createHash('sha256')
    .update(JSON.stringify({ overview, byRamo, byRegion, byCommunicationArea }))
    .digest('hex')
    .slice(0, 16);

  return {
    generatedAt: new Date().toISOString(),
    fingerprint,
    model: 'gemini-4-hydrogen',
    reasoningPolicy: {
      allowedLevels: ['low', 'medium'],
      defaultLevel: 'medium',
      description:
        'IAI Magnos (Gemini gemini-4-hydrogen) opera sobre a Base Analítica de Dados com níveis de raciocínio calibrados exclusivamente de Baixo (LOW) a Médio (MEDIUM).',
    },
    overview,
    byRamo,
    byRegion,
    byCommunicationArea,
    customDatasetsPreview,
  };
}

export function buildAnalyticalPromptAppendix(
  summary: AnalyticalSummaryReport,
  activeLevel: MagnosThinkingLevel,
  rawSnapshot?: AnalyticalSnapshotInput
): string {
  const o = summary.overview;
  const lines: string[] = [
    `BASE ANALÍTICA DE DADOS — IAI MAGNOS (GEMINI ${summary.model} · RACIOCÍNIO ${
      activeLevel === 'low' ? 'BAIXO (LOW)' : 'MÉDIO (MEDIUM)'
    }):`,
    `• Totais consolidados: ${o.totalAnalyticalRecords} registro(s) analisável(is) — ${o.contactsCount} contato(s) no Hub (${o.contactsOferta} ofertas, ${o.contactsDemanda} demandas, ${o.contactsUtilidade} utilidade pública), ${o.activeSectorRecords} registro(s) setorial(is) ativo(s), ${o.openUrgenciesCount} urgência(s) aberta(s) (${o.criticalUrgenciesCount} crítica(s)), ${o.activeAtlasNodesCount} nó(s) no IAI Atlas, ${o.activeCommThreadsCount} tópico(s) no Comunicar (${o.whatsappEnabledCommCount} com WhatsApp) e ${o.ragDocumentsCount} documento(s) na base RAG (${o.analyticalDocsCount} analítico(s)).`,
    `• Equilíbrio Demanda × Capacidade Setorial: ${o.sectorDemandas} demanda(s) (24h–120h) contra ${o.sectorCapacidades} capacidade(s) e ${o.sectorContatosDiretos} contato(s) direto(s) (saldo demanda-capacidade: ${o.demandCapacityGap >= 0 ? `+${o.demandCapacityGap}` : o.demandCapacityGap})${
      o.avgDemandWindowHours !== null ? ` · janela média de permanência: ${o.avgDemandWindowHours}h` : ''
    }.`,
  ];

  if (summary.byRamo.length > 0) {
    lines.push('• Matriz por Ramo Setorial:');
    for (const row of summary.byRamo.slice(0, 7)) {
      lines.push(
        `  - ${row.ramo}: ${row.demandas} demanda(s), ${row.capacidades} capacidade(s), ${row.contatosDiretos} contato(s), ${row.urgentes} urgência(s)${
          row.avgDurationHours !== null ? ` (média ${row.avgDurationHours}h)` : ''
        }`
      );
    }
  }

  if (summary.byRegion.length > 0) {
    lines.push('• Concentração Regional:');
    for (const reg of summary.byRegion.slice(0, 6)) {
      lines.push(
        `  - ${reg.region}: ${reg.totalRegistros} registro(s), ${reg.urgenciasAbertas} urgência(s), ${reg.nosAtlas} nó(s) Atlas`
      );
    }
  }

  if (summary.byCommunicationArea.length > 0) {
    lines.push(
      `• Comunicação por Área: ${summary.byCommunicationArea
        .map((c) => `${c.area}: ${c.totalMensagens} (${c.comWhatsapp} WhatsApp)`)
        .join(' · ')}`
    );
  }

  // Include compact raw analytical datasets if supplied
  const analyticalDocs = Array.isArray(rawSnapshot?.ragDocuments)
    ? rawSnapshot.ragDocuments
        .filter(
          (d) =>
            d.agentId === 'agent-base-analitica' ||
            (typeof d.category === 'string' && d.category.toLowerCase().includes('analit'))
        )
        .slice(0, 4)
    : [];

  if (analyticalDocs.length > 0) {
    lines.push('• Tabelas / Séries da Base Analítica do Usuário:');
    for (const doc of analyticalDocs) {
      lines.push(`  [${doc.title} (${doc.category})]: ${(doc.content || '').slice(0, 1400)}`);
    }
  }

  lines.push(
    activeLevel === 'low'
      ? 'Diretriz de Raciocínio Baixo (LOW): Seja direto, objetivo e pontual com os números exatos da Base Analítica acima.'
      : 'Diretriz de Raciocínio Médio (MEDIUM): Cruze indicadores entre ramos, regiões, urgências e lacunas de demanda/capacidade de forma clara e estruturada, sem inventar números ausentes.'
  );

  return lines.join('\n');
}
