import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

interface PatternLockPadProps {
  status?: 'idle' | 'error' | 'verified';
  disabled?: boolean;
  onComplete: (nodes: number[]) => void;
}

const GRID_SIZE = 264;
const PADDING = 42;
const STEP = (GRID_SIZE - PADDING * 2) / 2;

interface NodePoint {
  id: number;
  row: number;
  col: number;
  x: number;
  y: number;
}

const NODES: NodePoint[] = Array.from({ length: 9 }, (_, index) => {
  const row = Math.floor(index / 3);
  const col = index % 3;
  return {
    id: index + 1,
    row,
    col,
    x: PADDING + col * STEP,
    y: PADDING + row * STEP,
  };
});

function getIntermediateNode(a: NodePoint, b: NodePoint): NodePoint | null {
  const dRow = Math.abs(a.row - b.row);
  const dCol = Math.abs(a.col - b.col);
  if ((dRow === 2 && dCol === 0) || (dRow === 0 && dCol === 2) || (dRow === 2 && dCol === 2)) {
    const midRow = (a.row + b.row) / 2;
    const midCol = (a.col + b.col) / 2;
    return NODES.find((n) => n.row === midRow && n.col === midCol) ?? null;
  }
  return null;
}

export function PatternLockPad({
  status = 'idle',
  disabled = false,
  onComplete,
}: PatternLockPadProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [isDrawing, setIsDrawing] = useState(false);
  const [pointerPos, setPointerPos] = useState<{ x: number; y: number } | null>(null);
  const selectedRef = useRef<number[]>([]);
  const statusRef = useRef(status);
  statusRef.current = status;

  useEffect(() => {
    if (status === 'idle' && !isDrawing) {
      selectedRef.current = [];
      setSelected([]);
    }
  }, [status, isDrawing]);

  const toLocalCoords = useCallback((clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    const scaleX = GRID_SIZE / rect.width;
    const scaleY = GRID_SIZE / rect.height;
    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    };
  }, []);

  const hitTestNode = useCallback((x: number, y: number): NodePoint | null => {
    const hitRadius = 26;
    for (const node of NODES) {
      const dx = x - node.x;
      const dy = y - node.y;
      if (dx * dx + dy * dy <= hitRadius * hitRadius) {
        return node;
      }
    }
    return null;
  }, []);

  const appendNode = useCallback((node: NodePoint) => {
    const current = selectedRef.current;
    if (current.includes(node.id)) return;

    const next = [...current];
    if (next.length > 0) {
      const prevNode = NODES.find((n) => n.id === next[next.length - 1]);
      if (prevNode) {
        const mid = getIntermediateNode(prevNode, node);
        if (mid && !next.includes(mid.id)) {
          next.push(mid.id);
        }
      }
    }
    next.push(node.id);
    selectedRef.current = next;
    setSelected(next);
  }, []);

  const handlePointerDown = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (disabled) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt) return;

    selectedRef.current = [];
    setSelected([]);
    setIsDrawing(true);
    setPointerPos(pt);

    const hit = hitTestNode(pt.x, pt.y);
    if (hit) {
      appendNode(hit);
    }
  };

  const handlePointerMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!isDrawing || disabled) return;
    const pt = toLocalCoords(e.clientX, e.clientY);
    if (!pt) return;
    setPointerPos(pt);

    const hit = hitTestNode(pt.x, pt.y);
    if (hit) {
      appendNode(hit);
    }
  };

  const finishStroke = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    setPointerPos(null);
    const finalNodes = selectedRef.current;
    if (finalNodes.length > 0) {
      onComplete(finalNodes);
    }
    setTimeout(() => {
      if (statusRef.current !== 'verified') {
        selectedRef.current = [];
        setSelected([]);
      }
    }, 360);
  };

  const strokeColor =
    status === 'error'
      ? '#dc2626'
      : status === 'verified'
        ? '#059669'
        : '#1d4ed8';

  const nodeActiveBg =
    status === 'error'
      ? '#fee2e2'
      : status === 'verified'
        ? '#d1fae5'
        : '#dbeafe';

  const polylinePoints = selected
    .map((id) => {
      const n = NODES.find((item) => item.id === id);
      return n ? `${n.x},${n.y}` : '';
    })
    .filter(Boolean);

  const lastNode =
    selected.length > 0 ? NODES.find((n) => n.id === selected[selected.length - 1]) : null;

  return (
    <div className="flex flex-col items-center">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${GRID_SIZE} ${GRID_SIZE}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishStroke}
        onPointerCancel={finishStroke}
        role="application"
        aria-label="Grade de padrão 3 por 3 para desbloqueio"
        className={`h-60 w-60 select-none touch-none rounded-xl border bg-slate-50 transition-colors ${
          status === 'error'
            ? 'border-red-300'
            : status === 'verified'
              ? 'border-emerald-300'
              : 'border-slate-200'
        } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-crosshair'}`}
      >
        {polylinePoints.length > 1 && (
          <polyline
            points={polylinePoints.join(' ')}
            fill="none"
            stroke={strokeColor}
            strokeWidth={4}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={0.85}
          />
        )}

        {isDrawing && lastNode && pointerPos && (
          <line
            x1={lastNode.x}
            y1={lastNode.y}
            x2={pointerPos.x}
            y2={pointerPos.y}
            stroke={strokeColor}
            strokeWidth={3}
            strokeLinecap="round"
            opacity={0.45}
          />
        )}

        {NODES.map((node) => {
          const orderIndex = selected.indexOf(node.id);
          const isActive = orderIndex !== -1;
          return (
            <g key={node.id}>
              <circle
                cx={node.x}
                cy={node.y}
                r={isActive ? 20 : 16}
                fill={isActive ? nodeActiveBg : '#ffffff'}
                stroke={isActive ? strokeColor : '#cbd5e1'}
                strokeWidth={isActive ? 2 : 1.5}
              />
              <circle
                cx={node.x}
                cy={node.y}
                r={isActive ? 7 : 5}
                fill={isActive ? strokeColor : '#64748b'}
              />
            </g>
          );
        })}
      </svg>

      <div className="mt-2.5 flex items-center gap-3 text-xs text-slate-500 tabular-nums">
        <span>
          {selected.length > 0
            ? `${selected.length} ${selected.length === 1 ? 'ponto ligado' : 'pontos ligados'}`
            : 'Arraste ligando pelo menos 4 pontos'}
        </span>
      </div>
    </div>
  );
}
