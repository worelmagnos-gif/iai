import { useMapsLibrary } from '@vis.gl/react-google-maps';
import {
  BookmarkPlus,
  Check,
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  MapPin,
  Navigation,
  Plus,
  Route as RouteIcon,
  Search,
  Send,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ATLAS_ACCESS_CATEGORIES,
  ATLAS_NODE_KINDS,
  buildVerifiedGoogleMapsUrl,
  resolvePlaceViaGoogleMapsNew,
  type PublishAtlasNodeInput,
} from '../services/atlasNetworkService';
import { calculateDistanceKm } from '../services/networkService';
import type {
  AtlasAccessNode,
  AtlasNodeKind,
  ChatMessage,
  ContactHubEntry,
  GroundingLink,
  UserCoordinates,
} from '../types';

const HAS_GOOGLE_MAPS_KEY = Boolean(import.meta.env.VITE_GOOGLE_MAPS_API_KEY);

interface AtlasPlacesBridgeProps {
  onReady: (placesLib: google.maps.PlacesLibrary | null) => void;
}

function AtlasPlacesBridge({ onReady }: AtlasPlacesBridgeProps) {
  const placesLib = useMapsLibrary('places');
  useEffect(() => {
    onReady(placesLib ?? null);
  }, [placesLib, onReady]);
  return null;
}

export interface AtlasMapsNetworkPanelProps {
  variant: 'workspace' | 'embedded';
  activeSurface?: 'site' | 'mobile';
  authUid: string | null;
  authorName: string;
  referenceRegion: string;
  detectedRegionLabel?: string | null;
  userLocation: UserCoordinates | null;
  isLocating?: boolean;
  atlasNodes: AtlasAccessNode[];
  messages: ChatMessage[];
  isLoading: boolean;
  onRequestLocation: () => void;
  onAskAtlas: (prompt: string) => void;
  onPublishNode: (input: Omit<PublishAtlasNodeInput, 'authorId' | 'authorName'>) => Promise<void>;
  onCloseNode: (nodeId: string) => void;
  onDeleteNode: (nodeId: string) => void;
  onFocusNodeOnMap: (node: AtlasAccessNode) => void;
  onOpenGpsQuery: (query: string) => void;
  onSaveLinkToHub: (entry: Omit<ContactHubEntry, 'id' | 'createdAt'>) => void;
  onOpenAtlasWorkspace?: () => void;
  onOpenGpsMap?: () => void;
  onOpenAuthModal?: (mode: 'login' | 'register') => void;
}

const ATLAS_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Corredor logístico',
    prompt:
      'Mapeie corredores viários principais, postos de combustível 24h e pontos logísticos verificados no Google Maps na minha região para compor nossa Rede de Acesso.',
  },
  {
    label: 'Rede de saúde & socorro',
    prompt:
      'Localize hospitais, UPAs, farmácias de plantão e bases de socorro reais no Google Maps próximos às coordenadas atuais e indique referências de acesso.',
  },
  {
    label: 'Polos empresariais',
    prompt:
      'Liste centros empresariais, bancos, cooperativas e fornecedores estratégicos verificados no Google Maps na área atual.',
  },
  {
    label: 'Órgãos & mobilidade',
    prompt:
      'Identifique prefeitura, atendimento ao cidadão, terminais urbanos e pontos de táxi reais no Google Maps para acesso público imediato.',
  },
];

function getNodeKindLabel(kind: AtlasNodeKind): string {
  return ATLAS_NODE_KINDS.find((k) => k.id === kind)?.label ?? 'Ponto de Acesso';
}

export function AtlasMapsNetworkPanel({
  variant,
  activeSurface = 'site',
  authUid,
  authorName,
  referenceRegion,
  detectedRegionLabel,
  userLocation,
  isLocating = false,
  atlasNodes,
  messages,
  isLoading,
  onRequestLocation,
  onAskAtlas,
  onPublishNode,
  onCloseNode,
  onDeleteNode,
  onFocusNodeOnMap,
  onOpenGpsQuery,
  onSaveLinkToHub,
  onOpenAtlasWorkspace,
  onOpenGpsMap,
  onOpenAuthModal,
}: AtlasMapsNetworkPanelProps) {
  const isMobile = activeSurface === 'mobile';
  const [placesLib, setPlacesLib] = useState<google.maps.PlacesLibrary | null>(null);

  // Composer for interacting with IAI Atlas directly inside workspace variant
  const [atlasPrompt, setAtlasPrompt] = useState('');
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Node registration composer
  const [formOpen, setFormOpen] = useState(variant === 'workspace');
  const [title, setTitle] = useState('');
  const [nodeKind, setNodeKind] = useState<AtlasNodeKind>('ponto_acesso');
  const [accessCategory, setAccessCategory] = useState<string>(ATLAS_ACCESS_CATEGORIES[0]);
  const [queryContext, setQueryContext] = useState('');
  const [googleMapsUri, setGoogleMapsUri] = useState('');
  const [placeId, setPlaceId] = useState('');
  const [regionLabel, setRegionLabel] = useState(
    () => (detectedRegionLabel || referenceRegion || '').trim()
  );
  const [coords, setCoords] = useState<UserCoordinates | null>(null);
  const [notes, setNotes] = useState('');
  const [resolvingPlace, setResolvingPlace] = useState(false);
  const [savingNode, setSavingNode] = useState(false);
  const [formFeedback, setFormFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Directory filters
  const [searchFilter, setSearchFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('todas');
  const [kindFilter, setKindFilter] = useState<string>('todos');
  const [savedLinkMap, setSavedLinkMap] = useState<Record<string, boolean>>({});
  const [nodeAddedMap, setNodeAddedMap] = useState<Record<string, boolean>>({});

  const activeRegionText = (detectedRegionLabel || referenceRegion || '').trim();

  useEffect(() => {
    if (!regionLabel && activeRegionText) {
      setRegionLabel(activeRegionText);
    }
  }, [activeRegionText, regionLabel]);

  useEffect(() => {
    if (variant === 'workspace') {
      chatScrollRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [variant, messages, isLoading]);

  const activeNodes = useMemo(
    () => atlasNodes.filter((n) => n.status === 'ativo'),
    [atlasNodes]
  );

  const filteredNodes = useMemo(() => {
    const q = searchFilter.trim().toLowerCase();
    return activeNodes
      .filter((n) => {
        if (categoryFilter !== 'todas' && n.accessCategory !== categoryFilter) return false;
        if (kindFilter !== 'todos' && n.nodeKind !== kindFilter) return false;
        if (!q) return true;
        const hay = `${n.title} ${n.notes} ${n.accessCategory} ${n.regionLabel ?? ''} ${n.queryContext ?? ''}`.toLowerCase();
        return hay.includes(q);
      })
      .map((n) => {
        const distanceKm =
          userLocation && typeof n.latitude === 'number' && typeof n.longitude === 'number'
            ? calculateDistanceKm(
                userLocation.latitude,
                userLocation.longitude,
                n.latitude,
                n.longitude
              )
            : null;
        return { node: n, distanceKm };
      });
  }, [activeNodes, searchFilter, categoryFilter, kindFilter, userLocation]);

  // Recent Maps grounding results extracted from messages so users can promote any real result to the network
  const recentMapsGroundingLinks = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ link: GroundingLink; promptHint: string }> = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.role !== 'assistant' || !m.groundingLinks?.length) continue;
      for (const link of m.groundingLinks) {
        if (link.source !== 'maps' || seen.has(link.uri)) continue;
        seen.add(link.uri);
        list.push({
          link,
          promptHint: m.content.split('\n')[0]?.slice(0, 120) || 'Consulta IAI Atlas',
        });
        if (list.length >= 12) return list;
      }
    }
    return list;
  }, [messages]);

  const handleResolvePlaceFromTitle = async () => {
    const q = title.trim() || queryContext.trim();
    if (!q) {
      setFormError('Digite o nome do local ou endereço para vincular pelo Google Maps Places.');
      return;
    }
    if (!placesLib) {
      setFormError('Biblioteca Google Maps Places ainda carregando ou sem chave configurada.');
      return;
    }
    setResolvingPlace(true);
    setFormError(null);
    setFormFeedback(null);
    try {
      const resolved = await resolvePlaceViaGoogleMapsNew(
        placesLib,
        activeRegionText ? `${q} ${activeRegionText}` : q,
        userLocation
      );
      if (!resolved) {
        setFormError(
          'Nenhum local correspondente encontrado na Google Places API (New). Tente adicionar cidade ou bairro.'
        );
        return;
      }
      setTitle(resolved.name);
      setPlaceId(resolved.placeId);
      setGoogleMapsUri(
        resolved.googleMapsUri ||
          buildVerifiedGoogleMapsUrl({
            latitude: resolved.latitude,
            longitude: resolved.longitude,
            placeId: resolved.placeId,
          })
      );
      setCoords({ latitude: resolved.latitude, longitude: resolved.longitude });
      if (resolved.address) {
        setRegionLabel(resolved.address.slice(0, 120));
      }
      if (!notes.trim()) {
        setNotes(`Acesso verificado via Google Maps: ${resolved.address || resolved.name}`);
      }
      setFormFeedback('Local verificado pela Google Places API (New).');
    } finally {
      setResolvingPlace(false);
    }
  };

  const handleBindCurrentGps = () => {
    setFormError(null);
    if (!userLocation) {
      onRequestLocation();
      setFormFeedback('Solicitando coordenadas reais do GPS do dispositivo...');
      return;
    }
    setCoords({ latitude: userLocation.latitude, longitude: userLocation.longitude });
    if (!googleMapsUri.trim()) {
      setGoogleMapsUri(
        buildVerifiedGoogleMapsUrl({
          latitude: userLocation.latitude,
          longitude: userLocation.longitude,
          placeId: placeId || undefined,
        })
      );
    }
    setFormFeedback('Coordenadas reais do GPS atual vinculadas ao ponto.');
  };

  const handlePromoteGroundingLink = async (link: GroundingLink, promptHint?: string) => {
    setFormError(null);
    setFormFeedback(null);
    setResolvingPlace(true);
    try {
      let resolvedCoords: UserCoordinates | undefined;
      let resolvedPlaceId = link.placeId;
      let resolvedUri = link.uri;
      let resolvedRegion = activeRegionText || undefined;

      if (placesLib) {
        const resolved = await resolvePlaceViaGoogleMapsNew(
          placesLib,
          activeRegionText ? `${link.title} ${activeRegionText}` : link.title,
          userLocation
        );
        if (resolved) {
          resolvedCoords = { latitude: resolved.latitude, longitude: resolved.longitude };
          resolvedPlaceId = resolved.placeId || resolvedPlaceId;
          resolvedUri = resolved.googleMapsUri || resolvedUri;
          if (resolved.address) {
            resolvedRegion = resolved.address.slice(0, 120);
          }
        }
      }

      await onPublishNode({
        title: link.title.slice(0, 140),
        nodeKind: 'ponto_acesso',
        accessCategory: 'Logística & Rotas',
        queryContext: promptHint?.slice(0, 240),
        googleMapsUri: resolvedUri,
        placeId: resolvedPlaceId,
        regionLabel: resolvedRegion,
        latitude: resolvedCoords?.latitude,
        longitude: resolvedCoords?.longitude,
        notes:
          link.snippets?.[0]?.slice(0, 580) ||
          `Ponto de acesso verificado com IAI Atlas via Google Maps (${link.title}).`,
      });
      setNodeAddedMap((prev) => ({ ...prev, [link.uri]: true }));
      setFormFeedback(`"${link.title}" adicionado à Rede de Acesso ao Google Maps.`);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível publicar o ponto.');
    } finally {
      setResolvingPlace(false);
    }
  };

  const handleSubmitNewNode = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormFeedback(null);

    const cleanTitle = title.trim();
    const cleanNotes = notes.trim();
    if (cleanTitle.length < 3) {
      setFormError('Informe um título com pelo menos 3 caracteres.');
      return;
    }
    if (cleanNotes.length < 3) {
      setFormError('Informe uma descrição operacional do acesso (mínimo 3 caracteres).');
      return;
    }

    setSavingNode(true);
    try {
      let finalCoords = coords ?? undefined;
      let finalUri = googleMapsUri.trim();
      let finalPlaceId = placeId.trim() || undefined;
      let finalRegion = regionLabel.trim() || activeRegionText || undefined;

      // Auto-resolve authoritative coordinates/URI from Places API New if not bound yet
      if (!finalCoords && placesLib) {
        const resolved = await resolvePlaceViaGoogleMapsNew(
          placesLib,
          activeRegionText ? `${cleanTitle} ${activeRegionText}` : cleanTitle,
          userLocation
        );
        if (resolved) {
          finalCoords = { latitude: resolved.latitude, longitude: resolved.longitude };
          finalPlaceId = resolved.placeId || finalPlaceId;
          if (!finalUri) {
            finalUri = resolved.googleMapsUri || '';
          }
          if (!finalRegion && resolved.address) {
            finalRegion = resolved.address.slice(0, 120);
          }
        }
      }

      if (!finalUri) {
        finalUri = buildVerifiedGoogleMapsUrl({
          query: finalRegion ? `${cleanTitle} ${finalRegion}` : cleanTitle,
          latitude: finalCoords?.latitude,
          longitude: finalCoords?.longitude,
          placeId: finalPlaceId,
        });
      }

      await onPublishNode({
        title: cleanTitle,
        nodeKind,
        accessCategory,
        queryContext: queryContext.trim() || undefined,
        googleMapsUri: finalUri,
        placeId: finalPlaceId,
        regionLabel: finalRegion,
        latitude: finalCoords?.latitude,
        longitude: finalCoords?.longitude,
        notes: cleanNotes,
      });

      setTitle('');
      setQueryContext('');
      setGoogleMapsUri('');
      setPlaceId('');
      setCoords(null);
      setNotes('');
      setFormFeedback('Ponto registrado na Rede de Acesso ao Google Maps (IAI Atlas).');
      if (variant === 'embedded') {
        setFormOpen(false);
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao salvar ponto na Rede Atlas.');
    } finally {
      setSavingNode(false);
    }
  };

  const handleSaveGroundingLink = (link: GroundingLink) => {
    onSaveLinkToHub({
      name: link.title,
      category: 'Empresarial B2B',
      intent: 'oferta',
      scale: 'menor',
      websiteOrMap: link.uri,
      region: activeRegionText || undefined,
      notes: link.snippets?.[0],
    });
    setSavedLinkMap((prev) => ({ ...prev, [link.uri]: true }));
  };

  const handleSendAtlasPrompt = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = atlasPrompt.trim();
    if (!trimmed || isLoading) return;
    onAskAtlas(trimmed);
    setAtlasPrompt('');
  };

  const renderNodeForm = () => (
    <form
      onSubmit={(e) => void handleSubmitNewNode(e)}
      className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-slate-900">
          Formar ponto na Rede de Acesso ao Google Maps
        </div>
        {variant === 'embedded' && (
          <button
            type="button"
            onClick={() => setFormOpen(false)}
            aria-label="Fechar formulário Rede Atlas"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="atlas-node-title" className="block text-[11px] font-medium text-slate-700 mb-1">
            Nome do ponto, corredor ou polo
          </label>
          <input
            id="atlas-node-title"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex.: Terminal Logístico Marginal ou UPA Centro"
            maxLength={140}
            className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="atlas-node-kind" className="block text-[11px] font-medium text-slate-700 mb-1">
              Tipo na Rede
            </label>
            <select
              id="atlas-node-kind"
              value={nodeKind}
              onChange={(e) => setNodeKind(e.target.value as AtlasNodeKind)}
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              {ATLAS_NODE_KINDS.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="atlas-node-cat" className="block text-[11px] font-medium text-slate-700 mb-1">
              Área de Acesso
            </label>
            <select
              id="atlas-node-cat"
              value={accessCategory}
              onChange={(e) => setAccessCategory(e.target.value)}
              className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
            >
              {ATLAS_ACCESS_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div>
        <label htmlFor="atlas-node-notes" className="block text-[11px] font-medium text-slate-700 mb-1">
          Finalidade do acesso e referência operacional
        </label>
        <textarea
          id="atlas-node-notes"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          maxLength={600}
          placeholder="Descreva como este ponto conecta usuários ou redes no Google Maps (horário, rota de entrada, serviço disponível)."
          className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none resize-none"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <div>
          <label htmlFor="atlas-node-region" className="block text-[11px] font-medium text-slate-700 mb-1">
            Região / Endereço de referência
          </label>
          <input
            id="atlas-node-region"
            type="text"
            value={regionLabel}
            onChange={(e) => setRegionLabel(e.target.value)}
            maxLength={120}
            placeholder="Cidade, bairro ou endereço verificado"
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>
        <div>
          <label htmlFor="atlas-node-uri" className="block text-[11px] font-medium text-slate-700 mb-1">
            Link Google Maps (opcional — auto-gerado via Places/GPS)
          </label>
          <input
            id="atlas-node-uri"
            type="url"
            value={googleMapsUri}
            onChange={(e) => setGoogleMapsUri(e.target.value)}
            maxLength={500}
            placeholder="https://maps.google.com/..."
            className="w-full min-h-[36px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {HAS_GOOGLE_MAPS_KEY && (
            <button
              type="button"
              onClick={() => void handleResolvePlaceFromTitle()}
              disabled={resolvingPlace || (!title.trim() && !queryContext.trim())}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{resolvingPlace ? 'Validando Places...' : 'Vincular via Google Places'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleBindCurrentGps}
            disabled={isLocating}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
          >
            <Crosshair className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
            <span>
              {coords
                ? `GPS ${coords.latitude.toFixed(4)}, ${coords.longitude.toFixed(4)}`
                : 'Vincular GPS Atual'}
            </span>
          </button>
        </div>

        <button
          type="submit"
          disabled={savingNode || resolvingPlace}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-indigo-700 px-3.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:bg-slate-300 whitespace-nowrap shrink-0"
        >
          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{savingNode ? 'Publicando...' : 'Publicar na Rede Atlas'}</span>
        </button>
      </div>

      {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}
      {formFeedback && <p className="text-xs font-medium text-emerald-700">{formFeedback}</p>}
    </form>
  );

  // Embedded compact bar inside ChatWorkspace when structuredMode === 'atlas_maps'
  if (variant === 'embedded') {
    return (
      <div className="mb-4 rounded-xl border border-indigo-200 bg-white p-3.5 shadow-xs space-y-3">
        {HAS_GOOGLE_MAPS_KEY && <AtlasPlacesBridge onReady={setPlacesLib} />}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-indigo-700 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-slate-900">
                IAI Atlas · Rede de Acesso ao Google Maps
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
              {activeNodes.length} nós ativos na rede
              {activeRegionText ? ` · ${activeRegionText}` : ''}
              {userLocation
                ? ` · GPS ${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`
                : ' · GPS não fixado'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {!userLocation && (
              <button
                type="button"
                onClick={onRequestLocation}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
              >
                <Crosshair className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                <span>Ativar GPS</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setFormOpen((prev) => !prev)}
              className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{formOpen ? 'Ocultar Registro' : 'Novo Ponto Maps'}</span>
            </button>
            {onOpenAtlasWorkspace && (
              <button
                type="button"
                onClick={onOpenAtlasWorkspace}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-900 px-2.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Painel Rede Atlas</span>
              </button>
            )}
            {onOpenGpsMap && (
              <button
                type="button"
                onClick={onOpenGpsMap}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
              >
                <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Mapa GPS</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {ATLAS_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={isLoading}
              onClick={() => onAskAtlas(preset.prompt)}
              className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-[11px] font-medium text-slate-700 hover:bg-indigo-50 hover:border-indigo-200 hover:text-indigo-900 disabled:opacity-50"
            >
              <Navigation className="h-3 w-3 text-indigo-700" aria-hidden="true" />
              <span>{preset.label}</span>
            </button>
          ))}
        </div>

        {formOpen && renderNodeForm()}

        {activeNodes.length > 0 && (
          <div className="border-t border-slate-100 pt-2.5">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-slate-600">
              <span>Últimos acessos formados na Rede IAI Atlas</span>
              <span>Autor: {authorName}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {activeNodes.slice(0, 4).map((node) => {
                const mapsHref = buildVerifiedGoogleMapsUrl({
                  uri: node.googleMapsUri,
                  query: node.regionLabel ? `${node.title} ${node.regionLabel}` : node.title,
                  latitude: node.latitude,
                  longitude: node.longitude,
                  placeId: node.placeId,
                });
                return (
                  <div
                    key={node.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-slate-900">{node.title}</div>
                      <div className="truncate text-[11px] text-slate-500">
                        {getNodeKindLabel(node.nodeKind)} · {node.accessCategory}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onFocusNodeOnMap(node)}
                        className="rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-50"
                      >
                        Mapa
                      </button>
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Abrir ${node.title} no Google Maps`}
                        className="inline-flex items-center justify-center rounded border border-slate-200 bg-white p-1.5 text-blue-700 hover:bg-blue-50"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  // Dedicated full-screen Workspace view (`activeTab === 'atlas'`)
  return (
    <div className="flex-1 overflow-y-auto bg-slate-50">
      {HAS_GOOGLE_MAPS_KEY && <AtlasPlacesBridge onReady={setPlacesLib} />}

      <div
        className={`mx-auto max-w-7xl ${
          isMobile ? 'px-3.5 py-4 space-y-4' : 'px-4 py-6 sm:px-6 lg:px-8 space-y-6'
        }`}
      >
        {/* Header operacional conciso (zero marketing) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Compass className="h-5 w-5 text-indigo-700 shrink-0" aria-hidden="true" />
              <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900">
                IAI Atlas · Rede de Acesso ao Google Maps
              </h1>
            </div>
            <p className="mt-1 text-xs text-slate-600 tabular-nums">
              Consulte a IAI Atlas com Google Maps Grounding e forme nós compartilhados com links e rotas verificadas · {activeNodes.length} nós ativos
              {activeRegionText ? ` · Região: ${activeRegionText}` : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRequestLocation}
              disabled={isLocating}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <Crosshair className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>
                {isLocating
                  ? 'Localizando...'
                  : userLocation
                    ? `GPS ${userLocation.latitude.toFixed(4)}, ${userLocation.longitude.toFixed(4)}`
                    : 'Ativar GPS'}
              </span>
            </button>

            {onOpenGpsMap && (
              <button
                type="button"
                onClick={onOpenGpsMap}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Abrir Mapa GPS Interativo</span>
              </button>
            )}
          </div>
        </div>

        {!authUid && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <span>
              Você está em sessão local. Os pontos salvos ficam no aparelho; entre com sua conta para sincronizar e compartilhar na Rede IAI Atlas entre usuários.
            </span>
            {onOpenAuthModal && (
              <button
                type="button"
                onClick={() => onOpenAuthModal('login')}
                className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
              >
                Entrar / Sincronizar
              </button>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Coluna Esquerda: Interação Conversacional com IAI Atlas + Grounding Google Maps */}
          <section className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
            <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Interagir com a IAI Atlas
                  </h2>
                  <p className="text-[11px] text-slate-600">
                    Respostas ancoradas no Google Maps em tempo real com coordenadas GPS
                  </p>
                </div>
                <span className="text-[11px] font-medium text-indigo-700 tabular-nums">
                  Google Maps Grounding
                </span>
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {ATLAS_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    disabled={isLoading}
                    onClick={() => onAskAtlas(preset.prompt)}
                    className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-900 disabled:opacity-50"
                  >
                    <Navigation className="h-3 w-3 text-indigo-700" aria-hidden="true" />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[420px] min-h-[240px] overflow-y-auto p-4 space-y-3 bg-slate-50/40">
              {messages.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs text-slate-700 space-y-2">
                  <div className="font-semibold text-slate-900">
                    Pronto para articular com a IAI Atlas
                  </div>
                  <p className="leading-relaxed text-slate-600">
                    Pergunte sobre rotas, polos de serviços, unidades de atendimento ou corredores estratégicos. Cada local real encontrado pelo Google Maps pode ser aberto direto no Google Maps, focado no Mapa GPS ou publicado na Rede Atlas compartilhada.
                  </p>
                </div>
              ) : (
                messages.slice(-8).map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[95%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          isUser
                            ? 'bg-slate-900 text-white'
                            : 'border border-slate-200 bg-white text-slate-900'
                        }`}
                      >
                        <div className="mb-1 flex items-center justify-between gap-3 text-[11px] opacity-75">
                          <span className="font-semibold">
                            {isUser ? authorName : 'IAI Atlas'}
                          </span>
                        </div>
                        {msg.error ? (
                          <p className="text-red-700">{msg.error}</p>
                        ) : (
                          <div className="whitespace-pre-wrap">{msg.content}</div>
                        )}

                        {!isUser && msg.groundingLinks && msg.groundingLinks.length > 0 && (
                          <div className="mt-2.5 border-t border-slate-100 pt-2 space-y-1.5">
                            <div className="text-[11px] font-semibold text-slate-700">
                              Links verificados no Google Maps ({msg.groundingLinks.length})
                            </div>
                            {msg.groundingLinks.map((link, idx) => (
                              <div
                                key={`${link.uri}-${idx}`}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 space-y-1.5"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <a
                                    href={link.uri}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline min-w-0"
                                  >
                                    <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span className="truncate">{link.title}</span>
                                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  </a>

                                  <div className="flex flex-wrap items-center gap-1">
                                    {link.source === 'maps' && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => onOpenGpsQuery(link.title)}
                                          className="inline-flex min-h-[26px] items-center gap-1 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-800 hover:bg-slate-100"
                                        >
                                          <RouteIcon className="h-3 w-3 text-blue-700" aria-hidden="true" />
                                          <span>Ver no Mapa</span>
                                        </button>
                                        <button
                                          type="button"
                                          disabled={resolvingPlace || Boolean(nodeAddedMap[link.uri])}
                                          onClick={() =>
                                            void handlePromoteGroundingLink(
                                              link,
                                              msg.content.split('\n')[0]
                                            )
                                          }
                                          className="inline-flex min-h-[26px] items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-100 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                                        >
                                          {nodeAddedMap[link.uri] ? (
                                            <>
                                              <Check className="h-3 w-3" aria-hidden="true" />
                                              <span>Na Rede</span>
                                            </>
                                          ) : (
                                            <>
                                              <Share2 className="h-3 w-3" aria-hidden="true" />
                                              <span>Na Rede Atlas</span>
                                            </>
                                          )}
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      disabled={Boolean(savedLinkMap[link.uri])}
                                      onClick={() => handleSaveGroundingLink(link)}
                                      className="inline-flex min-h-[26px] items-center gap-1 rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100 disabled:text-emerald-700"
                                    >
                                      <BookmarkPlus className="h-3 w-3" aria-hidden="true" />
                                      <span>{savedLinkMap[link.uri] ? 'Salvo' : 'Hub'}</span>
                                    </button>
                                  </div>
                                </div>
                                {link.snippets && link.snippets.length > 0 && (
                                  <p className="text-[11px] text-slate-600">{link.snippets[0]}</p>
                                )}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              {isLoading && (
                <div className="rounded-xl border border-slate-200 bg-white p-3 text-xs text-slate-600 animate-pulse">
                  IAI Atlas consultando Google Maps em tempo real...
                </div>
              )}
              <div ref={chatScrollRef} />
            </div>

            <form
              onSubmit={handleSendAtlasPrompt}
              className="border-t border-slate-200 bg-white p-3 flex items-end gap-2"
            >
              <label htmlFor="atlas-prompt-input" className="sr-only">
                Enviar pergunta para a IAI Atlas
              </label>
              <textarea
                id="atlas-prompt-input"
                rows={2}
                value={atlasPrompt}
                onChange={(e) => setAtlasPrompt(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendAtlasPrompt();
                  }
                }}
                placeholder="Pergunte à IAI Atlas sobre locais, corredores ou pontos para formar na Rede Google Maps..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:bg-white focus:outline-none resize-none"
              />
              <button
                type="submit"
                disabled={!atlasPrompt.trim() || isLoading}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-indigo-700 px-3.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:bg-slate-300 shrink-0"
              >
                <Send className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Consultar</span>
              </button>
            </form>

            {recentMapsGroundingLinks.length > 0 && (
              <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
                <div className="text-[11px] font-semibold text-slate-700">
                  Descobertas recentes no Google Maps prontas para integrar à rede
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentMapsGroundingLinks.slice(0, 6).map(({ link, promptHint }) => (
                    <button
                      key={link.uri}
                      type="button"
                      disabled={resolvingPlace || Boolean(nodeAddedMap[link.uri])}
                      onClick={() => void handlePromoteGroundingLink(link, promptHint)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 text-[11px] font-medium text-indigo-900 hover:bg-indigo-50 disabled:border-emerald-200 disabled:bg-emerald-50 disabled:text-emerald-800"
                    >
                      {nodeAddedMap[link.uri] ? (
                        <Check className="h-3 w-3 shrink-0" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3 w-3 shrink-0" aria-hidden="true" />
                      )}
                      <span className="max-w-[180px] truncate">{link.title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Coluna Direita: Formação e Diretório da Rede de Acesso ao Google Maps */}
          <section className="lg:col-span-6 space-y-4">
            {renderNodeForm()}

            <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Nós ativos na Rede de Acesso ao Google Maps ({filteredNodes.length})
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={kindFilter}
                    onChange={(e) => setKindFilter(e.target.value)}
                    aria-label="Filtrar por tipo de nó"
                    className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-800"
                  >
                    <option value="todos">Todos os tipos</option>
                    {ATLAS_NODE_KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value)}
                    aria-label="Filtrar por área de acesso"
                    className="min-h-[34px] rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px] text-slate-800"
                  >
                    <option value="todas">Todas as áreas</option>
                    {ATLAS_ACCESS_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchFilter}
                  onChange={(e) => setSearchFilter(e.target.value)}
                  placeholder="Filtrar pontos, rotas ou regiões na Rede IAI Atlas..."
                  aria-label="Filtrar nós da Rede IAI Atlas"
                  className="w-full min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs text-slate-900 focus:border-indigo-600 focus:bg-white focus:outline-none"
                />
              </div>

              {filteredNodes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  Nenhum ponto registrado com estes filtros ainda. Consulte a IAI Atlas ao lado ou publique o primeiro nó da Rede de Acesso ao Google Maps.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto pr-0.5">
                  {filteredNodes.map(({ node, distanceKm }) => {
                    const isMine = Boolean(authUid && node.authorId === authUid) || (!authUid && node.authorId === 'local');
                    const mapsHref = buildVerifiedGoogleMapsUrl({
                      uri: node.googleMapsUri,
                      query: node.regionLabel ? `${node.title} ${node.regionLabel}` : node.title,
                      latitude: node.latitude,
                      longitude: node.longitude,
                      placeId: node.placeId,
                    });

                    return (
                      <article
                        key={node.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900">
                              {node.title}
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                              {getNodeKindLabel(node.nodeKind)} · {node.accessCategory}
                              {distanceKm != null ? ` · ${distanceKm.toFixed(1)} km` : ''}
                              {node.regionLabel ? ` · ${node.regionLabel}` : ''}
                            </div>
                          </div>
                          <span className="text-[11px] text-slate-500 shrink-0">
                            {node.authorName}
                          </span>
                        </div>

                        <p className="text-xs text-slate-700 leading-relaxed">{node.notes}</p>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <a
                              href={mapsHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-md bg-blue-700 px-2.5 text-[11px] font-semibold text-white hover:bg-blue-800"
                            >
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              <span>Abrir no Google Maps</span>
                            </a>

                            <button
                              type="button"
                              onClick={() => onFocusNodeOnMap(node)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-indigo-200 bg-white px-2.5 text-[11px] font-semibold text-indigo-800 hover:bg-indigo-50"
                            >
                              <MapPin className="h-3 w-3" aria-hidden="true" />
                              <span>Ver no Mapa GPS</span>
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                onAskAtlas(
                                  `Analise o ponto da Rede IAI Atlas "${node.title}" (${node.accessCategory}${
                                    node.regionLabel ? `, ${node.regionLabel}` : ''
                                  }) e sugira acessos, vias e serviços próximos verificados no Google Maps.`
                                )
                              }
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                              <Compass className="h-3 w-3 text-indigo-700" aria-hidden="true" />
                              <span>IAI Atlas</span>
                            </button>
                          </div>

                          {isMine && (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => onCloseNode(node.id)}
                                className="inline-flex min-h-[28px] items-center rounded border border-slate-200 bg-white px-2 text-[11px] font-medium text-slate-600 hover:bg-slate-100"
                              >
                                Encerrar
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteNode(node.id)}
                                aria-label={`Excluir ponto ${node.title}`}
                                className="inline-flex min-h-[28px] items-center rounded border border-red-200 bg-red-50 px-2 text-[11px] font-medium text-red-700 hover:bg-red-100"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
