import {
  Accessibility,
  AlertCircle,
  Brain,
  CheckCircle2,
  Ear,
  Eye,
  Hand,
  MessageCircle,
  Mic,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Send,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { CommunicationComposerPrefill } from '../types';

type DisabilityProfileId = 'fisica' | 'auditiva' | 'visual' | 'atencao';
type TextScale = 'normal' | 'grande' | 'extra';

interface ActivitiesViewProps {
  onLaunchActivityInChat: (prompt: string) => void;
  onOpenCommunicationArea?: (prefill?: CommunicationComposerPrefill) => void;
}

interface BrowserSpeechRecognitionEvent {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
    };
  };
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const PROFILE_TABS: {
  id: DisabilityProfileId;
  label: string;
  subtitle: string;
}[] = [
  {
    id: 'fisica',
    label: 'Deficiência Física',
    subtitle: 'Varredura por tecla única, botões ampliados e voz',
  },
  {
    id: 'auditiva',
    label: 'Deficiência Auditiva',
    subtitle: 'Datilologia visual em Libras, desafios visuais e alertas luminosos',
  },
  {
    id: 'visual',
    label: 'Deficiência Visual',
    subtitle: 'Memória sonora por teclas, áudio-leitura e alto contraste',
  },
  {
    id: 'atencao',
    label: 'Déficit de Atenção',
    subtitle: 'Micro-passos guiados, respiração e foco seletivo',
  },
];

// 1) DADOS — DEFICIÊNCIA FÍSICA
const MOTOR_COMMUNICATION_ITEMS = [
  { id: 'agua', label: 'Preciso de água ou pausa', category: 'Cuidado pessoal' },
  { id: 'ajuda', label: 'Solicitar apoio próximo', category: 'Assistência' },
  { id: 'sim', label: 'Sim, concordo', category: 'Resposta rápida' },
  { id: 'nao', label: 'Não no momento', category: 'Resposta rápida' },
  { id: 'ler', label: 'Ler orientações em voz alta', category: 'Leitura' },
  { id: 'respira', label: 'Pausa de alongamento leve', category: 'Bem-estar' },
  { id: 'repetir', label: 'Por favor, repita devagar', category: 'Comunicação' },
  { id: 'conversa', label: 'Abrir exercício no chat', category: 'IAI Magnos' },
];

// 2) DADOS — DEFICIÊNCIA AUDITIVA (Libras / Datilologia visual descritiva)
interface SignLetterGuide {
  letter: string;
  handShape: string;
  fingerPattern: [boolean, boolean, boolean, boolean, boolean]; // polegar, indicador, medio, anelar, mindinho
  palmOrientation: string;
}

const LIBRAS_SIGN_MAP: Record<string, SignLetterGuide> = {
  A: {
    letter: 'A',
    handShape: 'Mão fechada com o polegar estendido ao lado do indicador.',
    fingerPattern: [true, false, false, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  B: {
    letter: 'B',
    handShape: 'Quatro dedos esticados unidos e polegar dobrado sobre a palma.',
    fingerPattern: [false, true, true, true, true],
    palmOrientation: 'Palma voltada para frente',
  },
  C: {
    letter: 'C',
    handShape: 'Dedos curvados juntos formando o contorno da letra C.',
    fingerPattern: [true, true, true, true, true],
    palmOrientation: 'Perfil lateral',
  },
  D: {
    letter: 'D',
    handShape: 'Indicador erguido; demais dedos unidos ao polegar formando círculo.',
    fingerPattern: [true, true, false, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  E: {
    letter: 'E',
    handShape: 'Todos os dedos curvados para dentro sem encostar totalmente na palma.',
    fingerPattern: [false, false, false, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  I: {
    letter: 'I',
    handShape: 'Apenas o dedo mínimo erguido; demais dedos fechados.',
    fingerPattern: [false, false, false, false, true],
    palmOrientation: 'Palma voltada para frente',
  },
  L: {
    letter: 'L',
    handShape: 'Polegar e indicador estendidos em ângulo reto formando L.',
    fingerPattern: [true, true, false, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  O: {
    letter: 'O',
    handShape: 'Pontas de todos os dedos unidas ao polegar em formato oval.',
    fingerPattern: [true, true, true, true, true],
    palmOrientation: 'Perfil lateral',
  },
  S: {
    letter: 'S',
    handShape: 'Punho fechado com o polegar cruzado sobre a frente dos dedos.',
    fingerPattern: [false, false, false, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  U: {
    letter: 'U',
    handShape: 'Indicador e dedo médio erguidos e unidos; demais fechados.',
    fingerPattern: [false, true, true, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
  V: {
    letter: 'V',
    handShape: 'Indicador e dedo médio erguidos e separados em formato de V.',
    fingerPattern: [false, true, true, false, false],
    palmOrientation: 'Palma voltada para frente',
  },
};

function getLibrasGuide(char: string): SignLetterGuide {
  const upper = char
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (LIBRAS_SIGN_MAP[upper]) {
    return LIBRAS_SIGN_MAP[upper];
  }
  return {
    letter: upper || 'A',
    handShape: `Sinal visual da letra "${upper}" em datilologia brasileira (Libras): posicione a mão na altura do ombro com movimento firme e visível.`,
    fingerPattern: [true, true, false, false, true],
    palmOrientation: 'Palma na altura do ombro',
  };
}

const LIBRAS_PRESET_WORDS = ['AJUDA', 'SAUDE', 'ESCOLA', 'LIVRO', 'CASA', 'SOL'];

const VISUAL_CHALLENGES = [
  {
    cue: 'Indicador e dedo médio erguidos e unidos',
    options: ['Letra U', 'Letra A', 'Letra L'],
    correct: 'Letra U',
  },
  {
    cue: 'Polegar e indicador abertos em ângulo reto (90°)',
    options: ['Letra S', 'Letra L', 'Letra I'],
    correct: 'Letra L',
  },
  {
    cue: 'Apenas o dedo mínimo erguido na vertical',
    options: ['Letra I', 'Letra B', 'Letra D'],
    correct: 'Letra I',
  },
  {
    cue: 'Quatro dedos esticados juntos com polegar dobrado na palma',
    options: ['Letra O', 'Letra B', 'Letra V'],
    correct: 'Letra B',
  },
];

// 3) DADOS — DEFICIÊNCIA VISUAL
const AUDIO_QUADRANTS = [
  { id: 0, keyLabel: '1', name: 'Norte · Dó', freq: 261.63 },
  { id: 1, keyLabel: '2', name: 'Leste · Mi', freq: 329.63 },
  { id: 2, keyLabel: '3', name: 'Sul · Sol', freq: 392.0 },
  { id: 3, keyLabel: '4', name: 'Oeste · Dó agudo', freq: 523.25 },
];

const GUIDED_READING_PASSAGES = [
  {
    title: 'Orientação de Rotina Segura',
    text: 'Organize seus objetos essenciais sempre nos mesmos pontos de referência da mesa. Use marcas táteis simples em frascos e teclas principais para ganhar autonomia no dia a dia.',
  },
  {
    title: 'Respiração Consciente em 3 Tempos',
    text: 'Inspire lentamente contando até quatro, mantenha o ar nos pulmões por dois segundos e solte devagar pela boca contando até seis. Repita três vezes com os ombros relaxados.',
  },
  {
    title: 'Direito à Acessibilidade no Brasil',
    text: 'A Lei Brasileira de Inclusão assegura atendimento prioritário, tecnologias assistivas, audiodescrição, Libras e adaptação razoável em escolas, serviços de saúde e trabalho.',
  },
];

// 4) DADOS — DÉFICIT DE ATENÇÃO
type ShapeKind = 'circulo' | 'quadrado' | 'triangulo' | 'estrela';

const ATTENTION_SHAPES: { kind: ShapeKind; label: string }[] = [
  { kind: 'circulo', label: 'Círculo' },
  { kind: 'quadrado', label: 'Quadrado' },
  { kind: 'triangulo', label: 'Triângulo' },
  { kind: 'estrela', label: 'Estrela' },
];

const DEFAULT_FOCUS_STEPS = [
  'Deixar apenas água e o material principal sobre a mesa',
  'Ler o objetivo da tarefa em voz baixa uma única vez',
  'Executar o primeiro bloco de 5 minutos sem trocar de aba',
  'Registrar o que foi concluído e fazer uma pausa de 2 minutos',
];

function buildShapeBoard(target: ShapeKind): ShapeKind[] {
  const pool: ShapeKind[] = [
    target,
    target,
    target,
    'circulo',
    'quadrado',
    'triangulo',
    'estrela',
    'circulo',
    'quadrado',
    'triangulo',
    'estrela',
    target,
  ];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  return pool;
}

export function ActivitiesView({
  onLaunchActivityInChat,
  onOpenCommunicationArea,
}: ActivitiesViewProps) {
  const [activeProfile, setActiveProfile] = useState<DisabilityProfileId>('fisica');
  const [textScale, setTextScale] = useState<TextScale>('normal');
  const [highContrast, setHighContrast] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState(
    'Central de atividades inclusivas pronta.'
  );

  const audioCtxRef = useRef<AudioContext | null>(null);

  const speakText = useCallback((text: string, rate = 1) => {
    setLiveAnnouncement(text);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'pt-BR';
      utterance.rate = rate;
      window.speechSynthesis.speak(utterance);
    } catch {
      // Silencioso caso síntese de voz esteja bloqueada no navegador
    }
  }, []);

  const stopSpeech = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  const playTone = useCallback((freq: number, durationMs = 260) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.14, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + durationMs / 1000);
    } catch {
      // Ignora erro caso navegador bloqueie áudio antes de gesto
    }
  }, []);

  useEffect(() => {
    return () => {
      stopSpeech();
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
      }
    };
  }, [stopSpeech]);

  // ========== ESTADO 1: DEFICIÊNCIA FÍSICA ==========
  const [scanRunning, setScanRunning] = useState(false);
  const [scanIndex, setScanIndex] = useState(0);
  const [scanIntervalSec, setScanIntervalSec] = useState(1.8);
  const [extraLargeMotorTargets, setExtraLargeMotorTargets] = useState(true);
  const [motorLog, setMotorLog] = useState<string[]>([]);
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<string | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const triggerMotorItem = useCallback(
    (index: number) => {
      const item = MOTOR_COMMUNICATION_ITEMS[index];
      if (!item) return;
      setMotorLog((prev) => [item.label, ...prev].slice(0, 5));
      if (autoSpeak) {
        speakText(item.label, 1);
      } else {
        setLiveAnnouncement(`Item acionado: ${item.label}`);
      }
      if (item.id === 'conversa') {
        onLaunchActivityInChat(
          'Crie uma sequência de exercícios físicos leves e comunicação por tecla única adaptada para pessoa com deficiência física ou mobilidade reduzida.'
        );
      }
    },
    [autoSpeak, onLaunchActivityInChat, speakText]
  );

  useEffect(() => {
    if (activeProfile !== 'fisica' || !scanRunning) return;
    const id = window.setInterval(() => {
      setScanIndex((prev) => (prev + 1) % MOTOR_COMMUNICATION_ITEMS.length);
    }, scanIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [activeProfile, scanIntervalSec, scanRunning]);

  useEffect(() => {
    if (activeProfile !== 'fisica') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.code === 'Enter') {
        if (!scanRunning && e.code === 'Space') {
          e.preventDefault();
          setScanRunning(true);
          setLiveAnnouncement('Varredura automática iniciada. Pressione Espaço para acionar.');
          return;
        }
        if (scanRunning) {
          e.preventDefault();
          triggerMotorItem(scanIndex);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProfile, scanIndex, scanRunning, triggerMotorItem]);

  const handleToggleVoiceCommand = () => {
    if (voiceListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setVoiceListening(false);
      return;
    }

    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceStatus(
        'Reconhecimento de voz não disponível neste navegador. Use a varredura por Espaço ou toque único.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = 'pt-BR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (event) => {
        const transcript = event.results[0]?.[0]?.transcript?.trim() ?? '';
        if (transcript) {
          setVoiceStatus(`Comando ouvido: "${transcript}"`);
          setMotorLog((prev) => [`Voz: ${transcript}`, ...prev].slice(0, 5));
          const lower = transcript.toLowerCase();
          const matchedIndex = MOTOR_COMMUNICATION_ITEMS.findIndex((it) =>
            lower.includes(it.id)
          );
          if (matchedIndex >= 0) {
            setScanIndex(matchedIndex);
            triggerMotorItem(matchedIndex);
          }
        }
      };
      rec.onerror = () => {
        setVoiceStatus('Não foi possível capturar áudio do microfone nesta janela.');
        setVoiceListening(false);
      };
      rec.onend = () => {
        setVoiceListening(false);
      };
      recognitionRef.current = rec;
      setVoiceListening(true);
      setVoiceStatus('Ouvindo em português... fale uma palavra como "água", "ajuda" ou "ler".');
      rec.start();
    } catch {
      setVoiceStatus('Microfone indisponível nesta janela.');
      setVoiceListening(false);
    }
  };

  // ========== ESTADO 2: DEFICIÊNCIA AUDITIVA ==========
  const [librasWord, setLibrasWord] = useState('AJUDA');
  const [librasStep, setLibrasStep] = useState(0);
  const [visualChallengeIdx, setVisualChallengeIdx] = useState(0);
  const [challengeFeedback, setChallengeFeedback] = useState<{
    ok: boolean;
    text: string;
  } | null>(null);
  const [challengeHits, setChallengeHits] = useState(0);
  const [visualAlertBanner, setVisualAlertBanner] = useState<string | null>(null);

  const wordChars = useMemo(() => {
    const clean = librasWord
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z]/g, '')
      .toUpperCase();
    return (clean || 'AJUDA').split('').slice(0, 12);
  }, [librasWord]);

  const safeLibrasStep = Math.min(librasStep, Math.max(0, wordChars.length - 1));
  const currentSignGuide = getLibrasGuide(wordChars[safeLibrasStep] ?? 'A');
  const currentChallenge = VISUAL_CHALLENGES[visualChallengeIdx % VISUAL_CHALLENGES.length];

  const triggerVisualAlert = (label: string) => {
    setVisualAlertBanner(`ALERTA VISUAL ATIVO: ${label}`);
    setLiveAnnouncement(`Alerta visual: ${label}`);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180]);
    }
  };

  // ========== ESTADO 3: DEFICIÊNCIA VISUAL ==========
  const [speechRate, setSpeechRate] = useState(1.0);
  const [audioSeq, setAudioSeq] = useState<number[]>([0, 2]);
  const [userSeqIndex, setUserSeqIndex] = useState(0);
  const [activeAudioPad, setActiveAudioPad] = useState<number | null>(null);
  const [isPlayingAudioSeq, setIsPlayingAudioSeq] = useState(false);
  const [audioRound, setAudioRound] = useState(1);
  const [audioFeedback, setAudioFeedback] = useState(
    'Pressione "Ouvir sequência" e depois repita usando as teclas 1, 2, 3 ou 4.'
  );
  const [passageIdx, setPassageIdx] = useState(0);

  const playSequence = useCallback(
    async (seq: number[]) => {
      setIsPlayingAudioSeq(true);
      setUserSeqIndex(0);
      setAudioFeedback('Escute a sequência sonora...');
      if (autoSpeak) {
        speakText(`Escute a sequência de ${seq.length} tons.`, speechRate);
      }
      for (let i = 0; i < seq.length; i++) {
        const padId = seq[i];
        const quad = AUDIO_QUADRANTS[padId];
        setActiveAudioPad(padId);
        playTone(quad.freq, 340);
        await new Promise((res) => window.setTimeout(res, 620));
        setActiveAudioPad(null);
        await new Promise((res) => window.setTimeout(res, 160));
      }
      setIsPlayingAudioSeq(false);
      setAudioFeedback('Sua vez: pressione as teclas 1, 2, 3 ou 4 na mesma ordem.');
      setLiveAnnouncement('Sua vez de repetir a sequência.');
    },
    [autoSpeak, playTone, speakText, speechRate]
  );

  const handleAudioPadPress = useCallback(
    (padId: number) => {
      if (isPlayingAudioSeq) return;
      const quad = AUDIO_QUADRANTS[padId];
      setActiveAudioPad(padId);
      playTone(quad.freq, 260);
      window.setTimeout(() => setActiveAudioPad(null), 220);

      const expected = audioSeq[userSeqIndex];
      if (padId === expected) {
        const nextIndex = userSeqIndex + 1;
        if (nextIndex >= audioSeq.length) {
          const nextRound = audioRound + 1;
          const nextSeq = [...audioSeq, Math.floor(Math.random() * 4)];
          setAudioRound(nextRound);
          setAudioSeq(nextSeq);
          setUserSeqIndex(0);
          const msg = `Excelente! Rodada ${audioRound} concluída. Avançando para ${nextSeq.length} tons.`;
          setAudioFeedback(msg);
          speakText(msg, speechRate);
        } else {
          setUserSeqIndex(nextIndex);
          setAudioFeedback(
            `Correto (${nextIndex} de ${audioSeq.length}): ${quad.name}.`
          );
        }
      } else {
        setUserSeqIndex(0);
        const msg = `Tom diferente do esperado. Você tocou ${quad.name}. Ouça novamente sem pressa.`;
        setAudioFeedback(msg);
        speakText(msg, speechRate);
      }
    },
    [audioRound, audioSeq, isPlayingAudioSeq, playTone, speakText, speechRate, userSeqIndex]
  );

  useEffect(() => {
    if (activeProfile !== 'visual') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === '1' || e.key === '2' || e.key === '3' || e.key === '4') {
        e.preventDefault();
        handleAudioPadPress(Number(e.key) - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeProfile, handleAudioPadPress]);

  // ========== ESTADO 4: DÉFICIT DE ATENÇÃO ==========
  const [focusModeTab, setFocusModeTab] = useState<'passos' | 'seletiva'>('passos');
  const [focusSteps, setFocusSteps] = useState<string[]>(DEFAULT_FOCUS_STEPS);
  const [currentFocusStep, setCurrentFocusStep] = useState(0);
  const [newStepInput, setNewStepInput] = useState('');
  const [focusMinutes, setFocusMinutes] = useState(5);
  const [secondsLeft, setSecondsLeft] = useState(5 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [hyperFocusView, setHyperFocusView] = useState(false);

  const [targetShape, setTargetShape] = useState<ShapeKind>('triangulo');
  const [shapeBoard, setShapeBoard] = useState<ShapeKind[]>(() =>
    buildShapeBoard('triangulo')
  );
  const [foundIndices, setFoundIndices] = useState<number[]>([]);
  const [shapeFeedback, setShapeFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          const doneMsg = 'Bloco de foco concluído! Faça uma breve respiração ou avance de passo.';
          setLiveAnnouncement(doneMsg);
          if (autoSpeak) speakText(doneMsg, 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoSpeak, speakText, timerRunning]);

  const handleSelectFocusDuration = (mins: number) => {
    setFocusMinutes(mins);
    setSecondsLeft(mins * 60);
    setTimerRunning(false);
  };

  const handleAddFocusStep = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newStepInput.trim();
    if (!trimmed) return;
    setFocusSteps((prev) => [...prev, trimmed].slice(0, 8));
    setNewStepInput('');
  };

  const totalTargetsOnBoard = useMemo(
    () => shapeBoard.filter((s) => s === targetShape).length,
    [shapeBoard, targetShape]
  );

  const handleTapShapeCell = (idx: number, shape: ShapeKind) => {
    if (foundIndices.includes(idx)) return;
    if (shape === targetShape) {
      const next = [...foundIndices, idx];
      setFoundIndices(next);
      if (next.length >= totalTargetsOnBoard) {
        setShapeFeedback('Todos os alvos encontrados! Iniciando nova rodada calma.');
        const nextPool = ATTENTION_SHAPES.filter((s) => s.kind !== targetShape);
        const picked = nextPool[Math.floor(Math.random() * nextPool.length)].kind;
        window.setTimeout(() => {
          setTargetShape(picked);
          setShapeBoard(buildShapeBoard(picked));
          setFoundIndices([]);
          setShapeFeedback(null);
        }, 900);
      } else {
        setShapeFeedback(
          `Alvo encontrado: ${next.length} de ${totalTargetsOnBoard}.`
        );
      }
    } else {
      const clickedLabel =
        ATTENTION_SHAPES.find((s) => s.kind === shape)?.label ?? shape;
      const targetLabel =
        ATTENTION_SHAPES.find((s) => s.kind === targetShape)?.label ?? targetShape;
      setShapeFeedback(
        `Esse item é ${clickedLabel}. Procure com calma por ${targetLabel}.`
      );
    }
  };

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Classes dinâmicas de acessibilidade
  const rootBg = highContrast ? 'bg-slate-950 text-amber-200' : 'bg-slate-50 text-slate-900';
  const cardSurface = highContrast
    ? 'border-amber-300 bg-slate-900 text-amber-100'
    : 'border-slate-200 bg-white text-slate-900';
  const mutedText = highContrast ? 'text-amber-200/80' : 'text-slate-500';
  const subSurface = highContrast
    ? 'border-amber-400/50 bg-slate-950 text-amber-100'
    : 'border-slate-200 bg-slate-50 text-slate-800';
  const bodySizeClass =
    textScale === 'extra' ? 'text-base sm:text-lg' : textScale === 'grande' ? 'text-sm sm:text-base' : 'text-xs sm:text-sm';
  const titleSizeClass =
    textScale === 'extra' ? 'text-2xl sm:text-3xl' : textScale === 'grande' ? 'text-xl sm:text-2xl' : 'text-lg sm:text-xl';

  return (
    <div className={`h-full overflow-y-auto px-4 py-6 sm:px-8 sm:py-8 ${rootBg}`}>
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      <div className="mx-auto max-w-6xl space-y-6">
        {/* Cabeçalho + Barra Universal de Acessibilidade */}
        <div
          className={`flex flex-wrap items-start justify-between gap-4 border-b pb-5 ${
            highContrast ? 'border-amber-400/40' : 'border-slate-200'
          }`}
        >
          <div>
            <h1 className={`${titleSizeClass} font-semibold tracking-tight`}>
              Atividades Inclusivas e Acessibilidade
            </h1>
            <p className={`mt-1 ${bodySizeClass} ${mutedText}`}>
              Práticas guiadas para deficiência física, auditiva, visual e déficit de atenção.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center gap-1 rounded-lg p-1 ${
                highContrast ? 'bg-slate-800 border border-amber-400/40' : 'bg-slate-200/70'
              }`}
              role="group"
              aria-label="Tamanho do texto"
            >
              {(
                [
                  { id: 'normal', label: 'Texto A' },
                  { id: 'grande', label: 'A+' },
                  { id: 'extra', label: 'A++' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setTextScale(opt.id)}
                  className={`min-h-[38px] rounded-md px-3 text-xs font-semibold whitespace-nowrap ${
                    textScale === opt.id
                      ? highContrast
                        ? 'bg-amber-300 text-slate-950'
                        : 'bg-white text-slate-900 shadow-sm'
                      : highContrast
                        ? 'text-amber-100 hover:bg-slate-700'
                        : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setHighContrast((prev) => !prev)}
              aria-pressed={highContrast}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap ${
                highContrast
                  ? 'border-amber-300 bg-amber-300 text-slate-950'
                  : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{highContrast ? 'Alto contraste ativo' : 'Alto contraste'}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !autoSpeak;
                setAutoSpeak(next);
                if (next) {
                  speakText('Leitura em voz alta ativada.', speechRate);
                } else {
                  stopSpeech();
                }
              }}
              aria-pressed={autoSpeak}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap ${
                autoSpeak
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : highContrast
                    ? 'border-amber-300 bg-slate-900 text-amber-100'
                    : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-100'
              }`}
            >
              {autoSpeak ? (
                <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{autoSpeak ? 'Voz automática ativa' : 'Ativar voz'}</span>
            </button>

            <button
              type="button"
              onClick={() => setReducedMotion((prev) => !prev)}
              aria-pressed={reducedMotion}
              className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold whitespace-nowrap ${
                reducedMotion
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : highContrast
                    ? 'border-amber-300 bg-slate-900 text-amber-100'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Accessibility className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{reducedMotion ? 'Movimento reduzido' : 'Reduzir movimento'}</span>
            </button>

            {onOpenCommunicationArea && (
              <button
                type="button"
                onClick={() => {
                  const currentTab =
                    PROFILE_TABS.find((t) => t.id === activeProfile) ?? PROFILE_TABS[0];
                  onOpenCommunicationArea({
                    area: 'atividades',
                    subject: `Atividade · ${currentTab.label}`,
                    message: `Gostaria de conversar ou tirar dúvidas na área de ${currentTab.label} (${currentTab.subtitle}).`,
                    referenceTab: 'Atividades',
                  });
                }}
                className={`inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border px-3.5 text-xs font-semibold whitespace-nowrap ${
                  highContrast
                    ? 'border-emerald-300 bg-emerald-900 text-emerald-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                }`}
              >
                <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Comunicar & WhatsApp</span>
              </button>
            )}
          </div>
        </div>

        {/* Seletor dos 4 Perfis */}
        <div
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
          role="tablist"
          aria-label="Selecionar atividade por perfil de acessibilidade"
        >
          {PROFILE_TABS.map((tab) => {
            const isSelected = activeProfile === tab.id;
            const Icon =
              tab.id === 'fisica'
                ? Hand
                : tab.id === 'auditiva'
                  ? Ear
                  : tab.id === 'visual'
                    ? Eye
                    : Brain;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => {
                  setActiveProfile(tab.id);
                  if (autoSpeak) {
                    speakText(`${tab.label}. ${tab.subtitle}`, speechRate);
                  } else {
                    setLiveAnnouncement(`${tab.label} selecionado.`);
                  }
                }}
                className={`flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left ${
                  reducedMotion ? '' : 'transition-colors'
                } focus-visible:outline-2 focus-visible:outline-blue-600 ${
                  isSelected
                    ? highContrast
                      ? 'border-amber-300 bg-amber-300 text-slate-950'
                      : 'border-blue-700 bg-blue-50/70 text-slate-950'
                    : cardSurface
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isSelected
                        ? highContrast
                          ? 'text-slate-950'
                          : 'text-blue-700'
                        : highContrast
                          ? 'text-amber-300'
                          : 'text-slate-500'
                    }`}
                    aria-hidden="true"
                  />
                  <span>{tab.label}</span>
                </div>
                <p
                  className={`text-xs leading-relaxed ${
                    isSelected && highContrast
                      ? 'text-slate-900'
                      : isSelected
                        ? 'text-slate-700'
                        : mutedText
                  }`}
                >
                  {tab.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* ATIVIDADE 1: DEFICIÊNCIA FÍSICA */}
        {activeProfile === 'fisica' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className={`lg:col-span-8 rounded-xl border p-5 sm:p-6 space-y-5 ${cardSurface}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold">
                    01. Painel por Tecla Única e Comando de Voz
                  </h2>
                  <p className={`mt-1 ${bodySizeClass} ${mutedText}`}>
                    Toque em qualquer cartão ou ative a varredura automática para acionar usando apenas a tecla Espaço.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setScanRunning((prev) => !prev)}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-xs font-semibold whitespace-nowrap ${
                    scanRunning
                      ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                      : highContrast
                        ? 'bg-amber-300 text-slate-950'
                        : 'bg-slate-900 text-white hover:bg-slate-800'
                  }`}
                >
                  {scanRunning ? (
                    <>
                      <Pause className="h-4 w-4" aria-hidden="true" />
                      <span>Pausar varredura</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" aria-hidden="true" />
                      <span>Iniciar varredura (Espaço)</span>
                    </>
                  )}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {MOTOR_COMMUNICATION_ITEMS.map((item, idx) => {
                  const isHighlighted = idx === scanIndex;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setScanIndex(idx);
                        triggerMotorItem(idx);
                      }}
                      className={`flex flex-col items-start justify-between rounded-xl border p-4 text-left ${
                        extraLargeMotorTargets ? 'min-h-[88px]' : 'min-h-[60px]'
                      } ${
                        isHighlighted
                          ? highContrast
                            ? 'border-4 border-amber-300 bg-slate-800 text-amber-200'
                            : 'border-2 border-blue-700 bg-blue-50 text-slate-950 shadow-sm'
                          : subSurface
                      }`}
                    >
                      <span className={`text-[11px] font-medium ${mutedText}`}>
                        {item.category}
                      </span>
                      <span className="mt-1 text-sm sm:text-base font-semibold">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => triggerMotorItem(scanIndex)}
                className={`flex w-full min-h-[60px] items-center justify-center gap-2 rounded-xl px-5 text-sm sm:text-base font-semibold ${
                  highContrast
                    ? 'bg-amber-300 text-slate-950 hover:bg-amber-200'
                    : 'bg-slate-900 text-white hover:bg-slate-800'
                }`}
              >
                <Hand className="h-5 w-5" aria-hidden="true" />
                <span>
                  Acionar item destacado: {MOTOR_COMMUNICATION_ITEMS[scanIndex]?.label}
                </span>
              </button>
            </section>

            <aside className={`lg:col-span-4 rounded-xl border p-5 space-y-5 ${cardSurface}`}>
              <div>
                <label
                  htmlFor="scan-speed-range"
                  className="flex items-center justify-between text-xs font-semibold"
                >
                  <span>Tempo por item na varredura</span>
                  <span className="font-mono tabular-nums">{scanIntervalSec.toFixed(1)} s</span>
                </label>
                <input
                  id="scan-speed-range"
                  type="range"
                  min={1.0}
                  max={3.5}
                  step={0.2}
                  value={scanIntervalSec}
                  onChange={(e) => setScanIntervalSec(Number(e.target.value))}
                  className="mt-2 w-full accent-blue-700"
                />
              </div>

              <button
                type="button"
                onClick={() => setExtraLargeMotorTargets((prev) => !prev)}
                aria-pressed={extraLargeMotorTargets}
                className={`flex w-full min-h-[44px] items-center justify-between rounded-lg border px-3.5 text-xs font-semibold ${subSurface}`}
              >
                <span>Botões extra grandes</span>
                <span>{extraLargeMotorTargets ? 'Ativado' : 'Padrão'}</span>
              </button>

              <div className="space-y-2 border-t border-slate-200/70 pt-4">
                <button
                  type="button"
                  onClick={handleToggleVoiceCommand}
                  className={`flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg border px-3.5 text-xs font-semibold ${
                    voiceListening
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : subSurface
                  }`}
                >
                  <Mic className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {voiceListening ? 'Parar comando por voz' : 'Usar comando por voz'}
                  </span>
                </button>
                {voiceStatus && (
                  <p className={`text-xs leading-relaxed ${mutedText}`}>{voiceStatus}</p>
                )}
              </div>

              <div className="space-y-2 border-t border-slate-200/70 pt-4">
                <div className="text-xs font-semibold">Últimos acionamentos</div>
                {motorLog.length === 0 ? (
                  <p className={`text-xs ${mutedText}`}>
                    Nenhum item acionado ainda nesta sessão.
                  </p>
                ) : (
                  <ul className="space-y-1.5 text-xs">
                    {motorLog.map((entry, idx) => (
                      <li key={`${entry}-${idx}`} className={`rounded-md border px-2.5 py-1.5 ${subSurface}`}>
                        {entry}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="button"
                onClick={() =>
                  onLaunchActivityInChat(
                    'Crie 3 atividades educativas e de autonomia diária adaptadas para pessoa com deficiência física ou mobilidade reduzida, com instruções curtas em português do Brasil.'
                  )
                }
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Gerar novas atividades no chat</span>
              </button>
            </aside>
          </div>
        )}

        {/* ATIVIDADE 2: DEFICIÊNCIA AUDITIVA */}
        {activeProfile === 'auditiva' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className={`lg:col-span-8 rounded-xl border p-5 sm:p-6 space-y-5 ${cardSurface}`}>
              <div>
                <h2 className="text-base sm:text-lg font-semibold">
                  02. Estúdio Visual em Libras e Comunicação Sem Áudio
                </h2>
                <p className={`mt-1 ${bodySizeClass} ${mutedText}`}>
                  Digite uma palavra para soletrar visualmente em datilologia (Libras) com confirmação luminosa.
                </p>
              </div>

              {visualAlertBanner && (
                <div
                  role="status"
                  className="flex items-center justify-between gap-3 rounded-xl border-2 border-blue-700 bg-blue-50 p-4 text-sm font-semibold text-blue-950"
                >
                  <div className="flex items-center gap-2">
                    <AlertCircle className="h-5 w-5 shrink-0 text-blue-700" aria-hidden="true" />
                    <span>{visualAlertBanner}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVisualAlertBanner(null)}
                    className="min-h-[36px] rounded-md border border-blue-200 bg-white px-3 text-xs font-semibold text-blue-900"
                  >
                    Confirmar leitura
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {LIBRAS_PRESET_WORDS.map((word) => (
                  <button
                    key={word}
                    type="button"
                    onClick={() => {
                      setLibrasWord(word);
                      setLibrasStep(0);
                    }}
                    className={`min-h-[38px] rounded-lg border px-3 text-xs font-semibold ${
                      librasWord.toUpperCase() === word
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : subSurface
                    }`}
                  >
                    {word}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-xl border p-4 sm:p-5 border-slate-200/80">
                <div className="sm:col-span-5 flex flex-col items-center justify-center rounded-xl border border-slate-200/70 bg-slate-900 p-5 text-white">
                  <svg
                    viewBox="0 0 120 120"
                    className="h-28 w-28"
                    aria-label={`Representação esquemática dos dedos para a letra ${currentSignGuide.letter}`}
                  >
                    <rect x="34" y="64" width="52" height="38" rx="14" fill="#1e293b" stroke="#93c5fd" strokeWidth="2.5" />
                    {currentSignGuide.fingerPattern.map((extended, fIdx) => {
                      const xPos = fIdx === 0 ? 22 : 38 + (fIdx - 1) * 12;
                      const yPos = fIdx === 0 ? (extended ? 56 : 74) : extended ? 20 : 52;
                      const height = fIdx === 0 ? 22 : extended ? 44 : 14;
                      const width = fIdx === 0 ? 12 : 9;
                      return (
                        <rect
                          key={fIdx}
                          x={xPos}
                          y={yPos}
                          width={width}
                          height={height}
                          rx="4.5"
                          fill={extended ? '#3b82f6' : '#475569'}
                          stroke="#e2e8f0"
                          strokeWidth="1.5"
                        />
                      );
                    })}
                  </svg>
                  <div className="mt-2 font-mono text-2xl font-bold tracking-wider tabular-nums">
                    {currentSignGuide.letter}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300 text-center">
                    {currentSignGuide.palmOrientation}
                  </div>
                </div>

                <div className="sm:col-span-7 space-y-3">
                  <div className="flex flex-wrap gap-1.5">
                    {wordChars.map((ch, idx) => (
                      <button
                        key={`${ch}-${idx}`}
                        type="button"
                        onClick={() => setLibrasStep(idx)}
                        className={`min-h-[38px] min-w-[38px] rounded-lg border font-mono text-sm font-bold tabular-nums ${
                          idx === safeLibrasStep
                            ? 'border-blue-700 bg-blue-700 text-white'
                            : subSurface
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                  <p className={`${bodySizeClass} font-medium leading-relaxed`}>
                    {currentSignGuide.handShape}
                  </p>
                  <div className="flex items-center justify-between pt-1">
                    <span className={`text-xs font-mono tabular-nums ${mutedText}`}>
                      Letra {safeLibrasStep + 1} de {wordChars.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setLibrasStep((prev) => (prev + 1) % wordChars.length)
                      }
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-semibold text-white hover:bg-slate-800"
                    >
                      <span>Próxima letra</span>
                      <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Desafio visual de leitura de sinais */}
              <div className={`rounded-xl border p-4 space-y-3 ${subSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">
                    Desafio visual de Libras
                  </span>
                  <span className="font-mono text-xs tabular-nums">
                    Acertos: {challengeHits}
                  </span>
                </div>
                <p className="text-sm font-medium">{currentChallenge.cue}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {currentChallenge.options.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => {
                        if (opt === currentChallenge.correct) {
                          setChallengeHits((prev) => prev + 1);
                          setChallengeFeedback({
                            ok: true,
                            text: `Correto: ${opt} corresponde exatamente ao sinal descrito.`,
                          });
                          window.setTimeout(() => {
                            setChallengeFeedback(null);
                            setVisualChallengeIdx((prev) => prev + 1);
                          }, 1000);
                        } else {
                          setChallengeFeedback({
                            ok: false,
                            text: `Você escolheu ${opt}. Observe a posição dos dedos e tente novamente.`,
                          });
                        }
                      }}
                      className="min-h-[44px] rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-900 hover:bg-slate-100"
                    >
                      {opt}
                    </button>
                  ))}
                </div>
                {challengeFeedback && (
                  <div
                    role="status"
                    className={`flex items-center gap-2 rounded-lg border p-2.5 text-xs font-medium ${
                      challengeFeedback.ok
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                        : 'border-amber-300 bg-amber-50 text-amber-950'
                    }`}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{challengeFeedback.text}</span>
                  </div>
                )}
              </div>
            </section>

            <aside className={`lg:col-span-4 rounded-xl border p-5 space-y-5 ${cardSurface}`}>
              <div>
                <label htmlFor="libras-word-input" className="block text-xs font-semibold">
                  Palavra para soletrar em Libras
                </label>
                <input
                  id="libras-word-input"
                  type="text"
                  maxLength={12}
                  value={librasWord}
                  onChange={(e) => {
                    setLibrasWord(e.target.value);
                    setLibrasStep(0);
                  }}
                  placeholder="Digite uma palavra"
                  className="mt-1.5 w-full min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="space-y-2 border-t border-slate-200/70 pt-4">
                <div className="text-xs font-semibold">
                  Simular alertas visuais e táteis (sem som)
                </div>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => triggerVisualAlert('Campainha da porta / visitante')}
                    className={`min-h-[42px] rounded-lg border px-3 text-xs font-semibold text-left ${subSurface}`}
                  >
                    Alertar: Campainha visual
                  </button>
                  <button
                    type="button"
                    onClick={() => triggerVisualAlert('Tempo de tarefa concluído')}
                    className={`min-h-[42px] rounded-lg border px-3 text-xs font-semibold text-left ${subSurface}`}
                  >
                    Alertar: Fim do tempo visual
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={() =>
                  onLaunchActivityInChat(
                    'Crie uma atividade bilíngue (Português escrito + roteiro visual para Libras) sobre situações cotidianas, sem depender de estímulos sonoros.'
                  )
                }
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Gerar atividade visual / Libras no chat</span>
              </button>
            </aside>
          </div>
        )}

        {/* ATIVIDADE 3: DEFICIÊNCIA VISUAL */}
        {activeProfile === 'visual' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className={`lg:col-span-8 rounded-xl border p-5 sm:p-6 space-y-5 ${cardSurface}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold">
                    03. Memória Auditiva e Leitor Falado (Teclas 1 a 4)
                  </h2>
                  <p className={`mt-1 ${bodySizeClass} ${mutedText}`}>
                    Ouça a sequência de notas musicais e repita pelas teclas 1, 2, 3 e 4 ou tocando nos quadrantes.
                  </p>
                </div>
                <div className="font-mono text-xs font-semibold tabular-nums">
                  Rodada {audioRound} · {audioSeq.length} tons
                </div>
              </div>

              <div
                role="status"
                aria-live="polite"
                className={`rounded-xl border p-3.5 text-sm font-medium ${subSurface}`}
              >
                {audioFeedback}
              </div>

              <div className="grid grid-cols-2 gap-3">
                {AUDIO_QUADRANTS.map((quad) => {
                  const isLit = activeAudioPad === quad.id;
                  return (
                    <button
                      key={quad.id}
                      type="button"
                      disabled={isPlayingAudioSeq}
                      onClick={() => handleAudioPadPress(quad.id)}
                      className={`flex min-h-[104px] flex-col items-center justify-center gap-1 rounded-xl border-2 p-4 text-center ${
                        isLit
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : highContrast
                            ? 'border-amber-300 bg-slate-950 text-amber-100 hover:bg-slate-800'
                            : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span className="font-mono text-2xl font-bold tabular-nums">
                        {quad.keyLabel}
                      </span>
                      <span className="text-xs font-semibold">{quad.name}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isPlayingAudioSeq}
                  onClick={() => void playSequence(audioSeq)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                  <span>{isPlayingAudioSeq ? 'Reproduzindo...' : 'Ouvir sequência'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAudioSeq([0, 2]);
                    setAudioRound(1);
                    setUserSeqIndex(0);
                    setAudioFeedback('Sequência reiniciada com 2 tons. Clique em Ouvir sequência.');
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-4 text-xs font-semibold ${subSurface}`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Reiniciar jogo sonoro</span>
                </button>
              </div>

              {/* Leitor falado guiado */}
              <div className={`rounded-xl border p-4 space-y-3 ${subSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold">
                    {GUIDED_READING_PASSAGES[passageIdx].title}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        speakText(
                          `${GUIDED_READING_PASSAGES[passageIdx].title}. ${GUIDED_READING_PASSAGES[passageIdx].text}`,
                          speechRate
                        )
                      }
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ouvir texto</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPassageIdx((prev) => (prev + 1) % GUIDED_READING_PASSAGES.length)
                      }
                      className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-900"
                    >
                      <span>Próximo texto</span>
                    </button>
                  </div>
                </div>
                <p className={`${bodySizeClass} leading-relaxed`}>
                  {GUIDED_READING_PASSAGES[passageIdx].text}
                </p>
              </div>
            </section>

            <aside className={`lg:col-span-4 rounded-xl border p-5 space-y-5 ${cardSurface}`}>
              <div>
                <label
                  htmlFor="tts-rate-range"
                  className="flex items-center justify-between text-xs font-semibold"
                >
                  <span>Velocidade da fala</span>
                  <span className="font-mono tabular-nums">{speechRate.toFixed(1)}×</span>
                </label>
                <input
                  id="tts-rate-range"
                  type="range"
                  min={0.7}
                  max={1.5}
                  step={0.1}
                  value={speechRate}
                  onChange={(e) => setSpeechRate(Number(e.target.value))}
                  className="mt-2 w-full accent-blue-700"
                />
              </div>

              <div className="space-y-2 border-t border-slate-200/70 pt-4">
                <div className="text-xs font-semibold">Atalhos de teclado</div>
                <p className={`text-xs leading-relaxed ${mutedText}`}>
                  Teclas 1, 2, 3 e 4 acionam diretamente os 4 quadrantes sonoros sem precisar usar o mouse.
                </p>
              </div>

              <button
                type="button"
                onClick={stopSpeech}
                className={`flex w-full min-h-[42px] items-center justify-center gap-2 rounded-lg border px-4 text-xs font-semibold ${subSurface}`}
              >
                <VolumeX className="h-4 w-4" aria-hidden="true" />
                <span>Silenciar leitura</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onLaunchActivityInChat(
                    'Crie uma história interativa com audiodescrição detalhada (sons, texturas, orientações espaciais) e perguntas de compreensão para pessoa com deficiência visual.'
                  )
                }
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Gerar áudio-atividade no chat</span>
              </button>
            </aside>
          </div>
        )}

        {/* ATIVIDADE 4: DÉFICIT DE ATENÇÃO */}
        {activeProfile === 'atencao' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <section className={`lg:col-span-8 rounded-xl border p-5 sm:p-6 space-y-5 ${cardSurface}`}>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base sm:text-lg font-semibold">
                    04. Estação de Foco e Atenção Seletiva
                  </h2>
                  <p className={`mt-1 ${bodySizeClass} ${mutedText}`}>
                    Um único passo visível por vez, cronômetro gentil e treino visual sem distrações.
                  </p>
                </div>

                <div className="inline-flex rounded-lg bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => setFocusModeTab('passos')}
                    className={`min-h-[38px] rounded-md px-3 text-xs font-semibold ${
                      focusModeTab === 'passos'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Micro-passos
                  </button>
                  <button
                    type="button"
                    onClick={() => setFocusModeTab('seletiva')}
                    className={`min-h-[38px] rounded-md px-3 text-xs font-semibold ${
                      focusModeTab === 'seletiva'
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600'
                    }`}
                  >
                    Atenção Seletiva
                  </button>
                </div>
              </div>

              {focusModeTab === 'passos' ? (
                <div className="space-y-5">
                  <div className={`rounded-xl border p-5 text-center space-y-3 ${subSurface}`}>
                    <div className={`text-xs font-semibold ${mutedText}`}>
                      Tempo do bloco atual
                    </div>
                    <div className="font-mono text-4xl sm:text-5xl font-bold tracking-tight tabular-nums">
                      {formatTimer(secondsLeft)}
                    </div>
                    <div className="flex flex-wrap justify-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setTimerRunning((prev) => !prev)}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-slate-900 px-4 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        {timerRunning ? (
                          <>
                            <Pause className="h-4 w-4" aria-hidden="true" />
                            <span>Pausar</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-4 w-4" aria-hidden="true" />
                            <span>Iniciar foco</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTimerRunning(false);
                          setSecondsLeft(focusMinutes * 60);
                        }}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 text-xs font-semibold text-slate-800"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Reiniciar relógio</span>
                      </button>
                    </div>
                  </div>

                  {/* Cartão do passo único em destaque */}
                  <div className="rounded-xl border-2 border-blue-700 bg-blue-50/60 p-5 space-y-3 text-slate-950">
                    <div className="flex items-center justify-between text-xs font-semibold text-blue-800 tabular-nums">
                      <span>Passo atual em foco</span>
                      <span>
                        {Math.min(currentFocusStep + 1, focusSteps.length)} de {focusSteps.length}
                      </span>
                    </div>
                    <p className="text-base sm:text-lg font-semibold leading-snug">
                      {focusSteps[currentFocusStep] ?? 'Todos os passos concluídos!'}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          setCurrentFocusStep((prev) =>
                            prev + 1 < focusSteps.length ? prev + 1 : 0
                          )
                        }
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {currentFocusStep + 1 < focusSteps.length
                            ? 'Concluir passo e avançar'
                            : 'Reiniciar sequência'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {!hyperFocusView && (
                    <ol className="space-y-1.5">
                      {focusSteps.map((step, idx) => (
                        <li
                          key={`${step}-${idx}`}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                            idx === currentFocusStep
                              ? 'border-blue-600 bg-blue-50 text-blue-950 font-semibold'
                              : idx < currentFocusStep
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-900 line-through'
                                : subSurface
                          }`}
                        >
                          <span>
                            {idx + 1}. {step}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              ) : (
                <div className="space-y-4">
                  <div className={`rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3 ${subSurface}`}>
                    <div>
                      <div className={`text-xs ${mutedText}`}>Alvo desta rodada</div>
                      <div className="text-base font-bold">
                        Toque em todos os itens:{' '}
                        {ATTENTION_SHAPES.find((s) => s.kind === targetShape)?.label}
                      </div>
                    </div>
                    <div className="font-mono text-xs font-semibold tabular-nums">
                      Encontrados: {foundIndices.length} / {totalTargetsOnBoard}
                    </div>
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                    {shapeBoard.map((shape, idx) => {
                      const found = foundIndices.includes(idx);
                      const meta = ATTENTION_SHAPES.find((s) => s.kind === shape)!;
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleTapShapeCell(idx, shape)}
                          className={`flex min-h-[82px] flex-col items-center justify-center gap-1.5 rounded-xl border p-3 ${
                            found
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                              : highContrast
                                ? 'border-amber-300 bg-slate-950 text-amber-100 hover:bg-slate-800'
                                : 'border-slate-200 bg-white text-slate-900 hover:bg-slate-50'
                          }`}
                        >
                          <svg viewBox="0 0 40 40" className="h-7 w-7" aria-hidden="true">
                            {shape === 'circulo' && (
                              <circle cx="20" cy="20" r="14" fill="none" stroke="currentColor" strokeWidth="3" />
                            )}
                            {shape === 'quadrado' && (
                              <rect x="7" y="7" width="26" height="26" rx="2" fill="none" stroke="currentColor" strokeWidth="3" />
                            )}
                            {shape === 'triangulo' && (
                              <polygon points="20,6 34,33 6,33" fill="none" stroke="currentColor" strokeWidth="3" />
                            )}
                            {shape === 'estrela' && (
                              <polygon
                                points="20,5 24,15 35,15 26,22 29,33 20,26 11,33 14,22 5,15 16,15"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                              />
                            )}
                          </svg>
                          <span className="text-xs font-semibold">{meta.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {shapeFeedback && (
                    <div role="status" className={`rounded-lg border p-3 text-xs font-medium ${subSurface}`}>
                      {shapeFeedback}
                    </div>
                  )}
                </div>
              )}
            </section>

            <aside className={`lg:col-span-4 rounded-xl border p-5 space-y-5 ${cardSurface}`}>
              <div>
                <div className="text-xs font-semibold">Duração do bloco de foco</div>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {[3, 5, 10, 15].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => handleSelectFocusDuration(mins)}
                      className={`min-h-[38px] rounded-lg border font-mono text-xs font-semibold tabular-nums ${
                        focusMinutes === mins
                          ? 'border-blue-700 bg-blue-700 text-white'
                          : subSurface
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHyperFocusView((prev) => !prev)}
                aria-pressed={hyperFocusView}
                className={`flex w-full min-h-[42px] items-center justify-between rounded-lg border px-3.5 text-xs font-semibold ${subSurface}`}
              >
                <span>Ocultar lista (só passo atual)</span>
                <span>{hyperFocusView ? 'Ativado' : 'Mostrar lista'}</span>
              </button>

              <form onSubmit={handleAddFocusStep} className="space-y-2 border-t border-slate-200/70 pt-4">
                <label htmlFor="new-focus-step" className="block text-xs font-semibold">
                  Adicionar micro-passo próprio
                </label>
                <div className="flex gap-2">
                  <input
                    id="new-focus-step"
                    type="text"
                    maxLength={90}
                    value={newStepInput}
                    onChange={(e) => setNewStepInput(e.target.value)}
                    placeholder="Ex.: Ler 1 página..."
                    className="flex-1 min-h-[40px] rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Adicionar passo"
                    className="min-h-[40px] rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </form>

              <button
                type="button"
                onClick={() =>
                  onLaunchActivityInChat(
                    'Crie um plano prático em micro-passos de 5 minutos com pausas curtas e atividades de atenção sustentada para pessoa com TDAH ou déficit de atenção.'
                  )
                }
                className="flex w-full min-h-[44px] items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Gerar plano de foco no chat</span>
              </button>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
