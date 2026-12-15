import type { TopologyEdge, TopologyNode } from '@/data/researchLogs';
import './WireframeTopology.css';

export interface WireframeTopologyProps {
  nodes: TopologyNode[];
  edges: TopologyEdge[];
  label: string;
}

function accentColor(accent?: TopologyNode['accent']): string {
  switch (accent) {
    case 'magenta':
      return 'var(--prism-magenta)';
    case 'cyan':
      return 'var(--prism-cyan)';
    case 'violet':
      return 'var(--prism-violet)';
    default:
      return 'var(--ink-primary)';
  }
}

export default function WireframeTopology({ nodes, edges, label }: WireframeTopologyProps) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));

  return (
    <div className="ov-topology-frame" aria-label={label}>
      <div className="ov-topology-label ov-mono">
        <span className="ov-crosshair" aria-hidden="true" />
        <span>{label}</span>
      </div>
      <svg
        viewBox="0 0 280 156"
        className="ov-topology-svg"
        role="img"
        aria-label={label}
      >
        {edges.map((edge, idx) => {
          const from = nodeMap.get(edge.from);
          const to = nodeMap.get(edge.to);
          if (!from || !to) return null;
          return (
            <line
              key={`${edge.from}-${edge.to}-${idx}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke="var(--grid-hairline-strong)"
              strokeWidth="1"
              strokeDasharray={edge.dashed ? '3 3' : undefined}
            />
          );
        })}

        {nodes.map((node) => {
          const stroke = accentColor(node.accent);
          return (
            <g key={node.id}>
              <circle
                cx={node.x}
                cy={node.y}
                r="4"
                fill="var(--bg-void)"
                stroke={stroke}
                strokeWidth="1.2"
              />
              <text
                x={node.x}
                y={node.y - 10}
                textAnchor="middle"
                fill="var(--ink-muted)"
                fontSize="8"
                fontFamily="var(--font-mono)"
                letterSpacing="0.06em"
              >
                {node.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
