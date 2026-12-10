import type {
  AnalyticalQueryResult,
  AnalyticalReasoningMode,
  AnalyticalSummaryReport,
  AtlasAccessNode,
  CommunicationMessage,
  ContactHubEntry,
  RagKnowledgeDoc,
  SectorRecord,
  UrgentItem,
} from '../types';
import { parseApiJsonResponse } from '../utils/apiResponse';

export interface AnalyticalSnapshotPayload {
  regionLabel?: string;
  contacts: Array<{
    name: string;
    category: string;
    intent: string;
    scale: string;
    region?: string;
  }>;
  sectorRecords: Array<{
    entityName: string;
    ramo: string;
    setor: string;
    recordType: string;
    itemOrActivity: string;
    durationHours?: number;
    isUrgent?: boolean;
    regionLabel?: string;
    status: string;
  }>;
  urgentItems: Array<{
    kind: string;
    title: string;
    priority: string;
    status: string;
    ramo?: string;
    regionLabel?: string;
  }>;
  atlasNodes: Array<{
    title: string;
    nodeKind: string;
    accessCategory: string;
    regionLabel?: string;
    status: string;
  }>;
  communicationMessages: Array<{
    area: string;
    senderRole: string;
    subject: string;
    allowPeerWhatsapp: boolean;
    regionLabel?: string;
    status: string;
  }>;
  ragDocuments: Array<{
    id: string;
    agentId: string;
    title: string;
    category: string;
    content: string;
    sourceKind: string;
  }>;
}

export function buildAnalyticalSnapshotPayload(params: {
  regionLabel?: string;
  contacts: ContactHubEntry[];
  sectorRecords: SectorRecord[];
  urgentItems: UrgentItem[];
  atlasNodes: AtlasAccessNode[];
  communicationMessages: CommunicationMessage[];
  ragDocuments: RagKnowledgeDoc[];
}): AnalyticalSnapshotPayload {
  return {
    regionLabel: params.regionLabel?.trim() || undefined,
    contacts: params.contacts.slice(0, 80).map((c) => ({
      name: c.name,
      category: c.category,
      intent: c.intent,
      scale: c.scale,
      region: c.region,
    })),
    sectorRecords: params.sectorRecords.slice(0, 120).map((r) => ({
      entityName: r.entityName,
      ramo: r.ramo,
      setor: r.setor,
      recordType: r.recordType,
      itemOrActivity: r.itemOrActivity,
      durationHours: r.durationHours,
      isUrgent: r.isUrgent,
      regionLabel: r.regionLabel,
      status: r.status,
    })),
    urgentItems: params.urgentItems.slice(0, 80).map((u) => ({
      kind: u.kind,
      title: u.title,
      priority: u.priority,
      status: u.status,
      ramo: u.ramo,
      regionLabel: u.regionLabel,
    })),
    atlasNodes: params.atlasNodes.slice(0, 80).map((n) => ({
      title: n.title,
      nodeKind: n.nodeKind,
      accessCategory: n.accessCategory,
      regionLabel: n.regionLabel,
      status: n.status,
    })),
    communicationMessages: params.communicationMessages.slice(0, 80).map((m) => ({
      area: m.area,
      senderRole: m.senderRole,
      subject: m.subject,
      allowPeerWhatsapp: m.allowPeerWhatsapp,
      regionLabel: m.regionLabel,
      status: m.status,
    })),
    ragDocuments: params.ragDocuments.slice(0, 40).map((d) => ({
      id: d.id,
      agentId: d.agentId,
      title: d.title,
      category: d.category,
      content: d.content.slice(0, 4500),
      sourceKind: d.sourceKind,
    })),
  };
}

export function computeLocalAnalyticalSummary(
  snapshot: AnalyticalSnapshotPayload
): AnalyticalSummaryReport {
  const activeSector = snapshot.sectorRecords.filter((r) => r.status === 'ativo');
  const openUrgencies = snapshot.urgentItems.filter((u) => u.status !== 'resolvido');
  const activeAtlas = snapshot.atlasNodes.filter((n) => n.status === 'ativo');
  const activeComm = snapshot.communicationMessages.filter((m) => m.status === 'ativo');

  const contactsOferta = snapshot.contacts.filter((c) => c.intent === 'oferta').length;
  const contactsDemanda = snapshot.contacts.filter((c) => c.intent === 'demanda').length;
  const contactsUtilidade = snapshot.contacts.filter((c) => c.intent === 'utilidade').length;

  const sectorDemandas = activeSector.filter((r) => r.recordType === 'demanda').length;
  const sectorCapacidades = activeSector.filter((r) => r.recordType === 'capacidade').length;
  const sectorContatosDiretos = activeSector.filter((r) => r.recordType === 'contato_direto').length;
  const sectorUrgentes = activeSector.filter((r) => Boolean(r.isUrgent)).length;

  const durations = activeSector
    .map((r) => r.durationHours)
    .filter((d): d is number => typeof d === 'number' && Number.isFinite(d));
  const avgDemandWindowHours =
    durations.length > 0
      ? Math.round((durations.reduce((s, v) => s + v, 0) / durations.length) * 10) / 10
      : null;

  const analyticalDocs = snapshot.ragDocuments.filter(
    (d) =>
      d.agentId === 'agent-base-analitica' ||
      d.category.toLowerCase().includes('analit')
  );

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

  const ensureRamo = (name: string) => {
    const key = name.trim() || 'Não classificado';
    let entry = ramoMap.get(key);
    if (!entry) {
      entry = { demandas: 0, capacidades: 0, contatosDiretos: 0, urgentes: 0, durations: [] };
      ramoMap.set(key, entry);
    }
    return entry;
  };

  for (const r of activeSector) {
    const e = ensureRamo(r.ramo || 'Geral');
    if (r.recordType === 'demanda') e.demandas += 1;
    else if (r.recordType === 'capacidade') e.capacidades += 1;
    else e.contatosDiretos += 1;
    if (r.isUrgent) e.urgentes += 1;
    if (typeof r.durationHours === 'number' && Number.isFinite(r.durationHours)) {
      e.durations.push(r.durationHours);
    }
  }
  for (const u of openUrgencies) {
    if (u.ramo) {
      ensureRamo(u.ramo).urgentes += 1;
    }
  }

  const byRamo = Array.from(ramoMap.entries())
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
    );

  const regionMap = new Map<
    string,
    { totalRegistros: number; urgenciasAbertas: number; nosAtlas: number }
  >();
  const bumpRegion = (raw: string | undefined, field: 'totalRegistros' | 'urgenciasAbertas' | 'nosAtlas') => {
    const reg = raw?.trim() || snapshot.regionLabel?.trim() || 'Sem região definida';
    let e = regionMap.get(reg);
    if (!e) {
      e = { totalRegistros: 0, urgenciasAbertas: 0, nosAtlas: 0 };
      regionMap.set(reg, e);
    }
    e[field] += 1;
  };

  for (const c of snapshot.contacts) bumpRegion(c.region, 'totalRegistros');
  for (const r of activeSector) bumpRegion(r.regionLabel, 'totalRegistros');
  for (const u of openUrgencies) bumpRegion(u.regionLabel, 'urgenciasAbertas');
  for (const n of activeAtlas) bumpRegion(n.regionLabel, 'nosAtlas');

  const byRegion = Array.from(regionMap.entries())
    .map(([region, v]) => ({ region, ...v }))
    .sort(
      (a, b) =>
        b.totalRegistros + b.urgenciasAbertas + b.nosAtlas -
        (a.totalRegistros + a.urgenciasAbertas + a.nosAtlas)
    );

  const areaMap = new Map<string, { totalMensagens: number; comWhatsapp: number }>();
  for (const m of activeComm) {
    const area = m.area || 'empresa';
    let e = areaMap.get(area);
    if (!e) {
      e = { totalMensagens: 0, comWhatsapp: 0 };
      areaMap.set(area, e);
    }
    e.totalMensagens += 1;
    if (m.allowPeerWhatsapp) e.comWhatsapp += 1;
  }
  const byCommunicationArea = Array.from(areaMap.entries())
    .map(([area, v]) => ({ area, ...v }))
    .sort((a, b) => b.totalMensagens - a.totalMensagens);

  return {
    generatedAt: new Date().toISOString(),
    fingerprint: 'local',
    model: 'gemini-4-hydrogen',
    reasoningPolicy: {
      allowedLevels: ['low', 'medium'],
      defaultLevel: 'medium',
      description:
        'IAI Magnos (Gemini gemini-4-hydrogen) opera sobre a Base Analítica de Dados com níveis de raciocínio calibrados exclusivamente de Baixo (LOW) a Médio (MEDIUM).',
    },
    overview: {
      totalAnalyticalRecords:
        snapshot.contacts.length +
        activeSector.length +
        openUrgencies.length +
        activeAtlas.length +
        activeComm.length +
        snapshot.ragDocuments.length,
      contactsCount: snapshot.contacts.length,
      contactsOferta,
      contactsDemanda,
      contactsUtilidade,
      activeSectorRecords: activeSector.length,
      sectorDemandas,
      sectorCapacidades,
      sectorContatosDiretos,
      sectorUrgentes,
      demandCapacityGap: sectorDemandas - sectorCapacidades,
      avgDemandWindowHours,
      openUrgenciesCount: openUrgencies.length,
      criticalUrgenciesCount: openUrgencies.filter((u) => u.priority === 'critica').length,
      activeAtlasNodesCount: activeAtlas.length,
      activeCommThreadsCount: activeComm.length,
      whatsappEnabledCommCount: activeComm.filter((m) => m.allowPeerWhatsapp).length,
      ragDocumentsCount: snapshot.ragDocuments.length,
      analyticalDocsCount: analyticalDocs.length,
    },
    byRamo,
    byRegion,
    byCommunicationArea,
    customDatasetsPreview: analyticalDocs.slice(0, 8).map((d) => ({
      title: d.title,
      category: d.category,
      chars: d.content.length,
      preview: d.content.slice(0, 220),
    })),
  };
}

export async function queryAnalyticalBaseApi(params: {
  question: string;
  reasoningMode: AnalyticalReasoningMode;
  snapshot: AnalyticalSnapshotPayload;
}): Promise<AnalyticalQueryResult> {
  const response = await fetch('/api/analytics/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseApiJsonResponse<AnalyticalQueryResult>(
    response,
    'Não foi possível executar a consulta na Base Analítica de Dados.'
  );
}
