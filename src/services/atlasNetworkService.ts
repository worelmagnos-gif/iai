import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import type { AtlasAccessNode, AtlasNodeKind, UserCoordinates } from '../types';

const LOCAL_ATLAS_NODES_KEY = 'iai_atlas_map_nodes_v1';
const MAPS_ATTRIBUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export const ATLAS_NODE_KINDS: Array<{
  id: AtlasNodeKind;
  label: string;
  description: string;
}> = [
  {
    id: 'ponto_acesso',
    label: 'Ponto de Acesso',
    description: 'Local verificado com acesso direto no Google Maps.',
  },
  {
    id: 'corredor_rota',
    label: 'Corredor de Rota',
    description: 'Eixo viário, logística ou ponto estratégico para traçar rotas.',
  },
  {
    id: 'polo_regional',
    label: 'Polo Regional',
    description: 'Hub de serviços, comércio ou atendimento integrado no mapa.',
  },
  {
    id: 'utilidade_atlas',
    label: 'Utilidade Atlas',
    description: 'Ponto público, saúde, segurança ou apoio imediato na rede.',
  },
];

export const ATLAS_ACCESS_CATEGORIES = [
  'Logística & Rotas',
  'Saúde & Socorro',
  'Segurança & Defesa',
  'Abastecimento & Combustível',
  'Empresarial & Fornecedores',
  'Órgãos Públicos & Cidadania',
  'Mobilidade & Táxis',
] as const;

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  return new Date().toISOString();
}

function mapDocToAtlasNode(id: string, d: Record<string, unknown>): AtlasAccessNode {
  const nodeKind: AtlasNodeKind =
    d.nodeKind === 'corredor_rota' ||
    d.nodeKind === 'polo_regional' ||
    d.nodeKind === 'utilidade_atlas' ||
    d.nodeKind === 'ponto_acesso'
      ? d.nodeKind
      : 'ponto_acesso';

  return {
    id,
    authorId: String(d.authorId ?? ''),
    authorName: String(d.authorName ?? 'Participante'),
    title: String(d.title ?? ''),
    nodeKind,
    accessCategory: String(d.accessCategory ?? 'Logística & Rotas'),
    queryContext: typeof d.queryContext === 'string' ? d.queryContext : undefined,
    googleMapsUri: typeof d.googleMapsUri === 'string' ? d.googleMapsUri : undefined,
    placeId: typeof d.placeId === 'string' ? d.placeId : undefined,
    regionLabel: typeof d.regionLabel === 'string' ? d.regionLabel : undefined,
    latitude: typeof d.latitude === 'number' && Number.isFinite(d.latitude) ? d.latitude : undefined,
    longitude:
      typeof d.longitude === 'number' && Number.isFinite(d.longitude) ? d.longitude : undefined,
    notes: String(d.notes ?? ''),
    visibility: 'rede_atlas',
    status: d.status === 'encerrado' ? 'encerrado' : 'ativo',
    createdAt: timestampToIso(d.createdAt),
    updatedAt: timestampToIso(d.updatedAt),
  };
}

export function loadLocalAtlasNodes(): AtlasAccessNode[] {
  try {
    const raw = localStorage.getItem(LOCAL_ATLAS_NODES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as AtlasAccessNode[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalAtlasNodes(nodes: AtlasAccessNode[]): void {
  try {
    localStorage.setItem(LOCAL_ATLAS_NODES_KEY, JSON.stringify(nodes));
  } catch {
    // Ignore local storage quota limits
  }
}

export function buildVerifiedGoogleMapsUrl(params: {
  uri?: string;
  query?: string;
  latitude?: number;
  longitude?: number;
  placeId?: string;
}): string {
  const trimmedUri = params.uri?.trim() ?? '';
  if (trimmedUri.startsWith('https://')) {
    return trimmedUri;
  }

  const hasCoords =
    typeof params.latitude === 'number' &&
    typeof params.longitude === 'number' &&
    Number.isFinite(params.latitude) &&
    Number.isFinite(params.longitude);

  if (hasCoords) {
    const base = `https://www.google.com/maps/search/?api=1&query=${params.latitude},${params.longitude}`;
    if (params.placeId?.trim()) {
      return `${base}&query_place_id=${encodeURIComponent(params.placeId.trim())}`;
    }
    return base;
  }

  const q = params.query?.trim() || 'Brasil';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export interface ResolvedGooglePlaceInfo {
  placeId: string;
  name: string;
  address: string;
  googleMapsUri?: string;
  latitude: number;
  longitude: number;
}

/**
 * Resolves real, authoritative coordinates, Place ID, and Maps URI strictly via Google Places API (New).
 * Never synthesizes coordinates from LLM output.
 */
export async function resolvePlaceViaGoogleMapsNew(
  placesLib: google.maps.PlacesLibrary | null | undefined,
  textQuery: string,
  anchor?: UserCoordinates | null
): Promise<ResolvedGooglePlaceInfo | null> {
  const cleanQuery = textQuery.trim();
  if (!placesLib || !cleanQuery) return null;

  try {
    const request: google.maps.places.SearchByTextRequest = {
      textQuery: cleanQuery,
      fields: ['id', 'displayName', 'formattedAddress', 'location', 'googleMapsURI'],
      maxResultCount: 1,
      language: 'pt-BR',
      region: 'BR',
      internalUsageAttributionIds: [MAPS_ATTRIBUTION_ID],
    };

    if (
      anchor &&
      Number.isFinite(anchor.latitude) &&
      Number.isFinite(anchor.longitude)
    ) {
      request.locationBias = {
        center: { lat: anchor.latitude, lng: anchor.longitude },
        radius: 25000,
      };
    }

    const { places } = await placesLib.Place.searchByText(request);
    const first = places[0];
    if (!first || !first.location) return null;

    return {
      placeId: first.id,
      name: first.displayName || cleanQuery,
      address: first.formattedAddress || '',
      googleMapsUri: first.googleMapsURI || undefined,
      latitude: first.location.lat(),
      longitude: first.location.lng(),
    };
  } catch {
    return null;
  }
}

export function subscribeAtlasAccessNodes(
  onData: (nodes: AtlasAccessNode[]) => void,
  onFatalError?: (err: Error) => void
): Unsubscribe {
  const path = 'atlas_map_nodes';
  const q = query(
    collection(db, 'atlas_map_nodes'),
    where('visibility', '==', 'rede_atlas'),
    where('status', '==', 'ativo')
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((docSnap) =>
        mapDocToAtlasNode(docSnap.id, docSnap.data() as Record<string, unknown>)
      );
      items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onFatalError && wrapped instanceof Error) {
          onFatalError(wrapped);
        }
      }
    }
  );
}

export interface PublishAtlasNodeInput {
  authorId: string;
  authorName: string;
  title: string;
  nodeKind: AtlasNodeKind;
  accessCategory: string;
  queryContext?: string;
  googleMapsUri?: string;
  placeId?: string;
  regionLabel?: string;
  latitude?: number;
  longitude?: number;
  notes: string;
}

export async function publishAtlasAccessNodeRemote(
  input: PublishAtlasNodeInput
): Promise<string> {
  const cleanAuthor = input.authorName.trim().slice(0, 100);
  const cleanTitle = input.title.trim().slice(0, 140);
  const cleanCategory = input.accessCategory.trim().slice(0, 60) || 'Logística & Rotas';
  const cleanNotes = input.notes.trim().slice(0, 600);
  const cleanQuery = input.queryContext?.trim().slice(0, 240) ?? '';
  const cleanUri = input.googleMapsUri?.trim().slice(0, 500) ?? '';
  const cleanPlaceId = input.placeId?.trim().slice(0, 200) ?? '';
  const cleanRegion = input.regionLabel?.trim().slice(0, 120) ?? '';

  if (cleanAuthor.length < 2) {
    throw new Error('Informe seu nome público na rede (mínimo 2 caracteres).');
  }
  if (cleanTitle.length < 3) {
    throw new Error('O título do ponto na Rede IAI Atlas precisa ter ao menos 3 caracteres.');
  }
  if (cleanNotes.length < 3) {
    throw new Error('Descreva o propósito ou acesso deste ponto (mínimo 3 caracteres).');
  }
  if (cleanUri && !cleanUri.startsWith('https://')) {
    throw new Error('O link do Google Maps deve começar com https://');
  }

  const nodeId = crypto.randomUUID();
  const path = `atlas_map_nodes/${nodeId}`;
  const payload: Record<string, unknown> = {
    authorId: input.authorId,
    authorName: cleanAuthor,
    title: cleanTitle,
    nodeKind: input.nodeKind,
    accessCategory: cleanCategory,
    notes: cleanNotes,
    visibility: 'rede_atlas',
    status: 'ativo',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanQuery) payload.queryContext = cleanQuery;
  if (cleanUri) payload.googleMapsUri = cleanUri;
  if (cleanPlaceId) payload.placeId = cleanPlaceId;
  if (cleanRegion) payload.regionLabel = cleanRegion;
  if (
    typeof input.latitude === 'number' &&
    typeof input.longitude === 'number' &&
    Number.isFinite(input.latitude) &&
    Number.isFinite(input.longitude) &&
    input.latitude >= -90 &&
    input.latitude <= 90 &&
    input.longitude >= -180 &&
    input.longitude <= 180
  ) {
    payload.latitude = input.latitude;
    payload.longitude = input.longitude;
  }

  try {
    await setDoc(doc(db, 'atlas_map_nodes', nodeId), payload);
    return nodeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function closeAtlasAccessNodeRemote(nodeId: string): Promise<void> {
  const path = `atlas_map_nodes/${nodeId}`;
  try {
    await updateDoc(doc(db, 'atlas_map_nodes', nodeId), {
      status: 'encerrado',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAtlasAccessNodeRemote(nodeId: string): Promise<void> {
  const path = `atlas_map_nodes/${nodeId}`;
  try {
    await deleteDoc(doc(db, 'atlas_map_nodes', nodeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
