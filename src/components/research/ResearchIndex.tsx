import { useEffect, useRef, useState } from 'react';
import { RESEARCH_LOGS, type ResearchLog } from '@/data/researchLogs';
import { getDictionary } from '@/i18n';
import { scrambleText } from '@/motion/hexScramble';
import { useViewportState } from '@/motion/viewportStore';
import WireframeTopology from './WireframeTopology';
import './ResearchIndex.css';

export interface ResearchIndexProps {
  logs?: ResearchLog[];
}

export default function ResearchIndex({ logs = RESEARCH_LOGS }: ResearchIndexProps) {
  const { locale, reducedMotion } = useViewportState();
  const dict = getDictionary(locale);
  const [activeIndex, setActiveIndex] = useState(0);
  const titleRefs = useRef<Array<HTMLHeadingElement | null>>([]);
  const cancelRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cancelRef.current?.();
    };
  }, []);

  const triggerScramble = (idx: number, title: string) => {
    setActiveIndex(idx);
    cancelRef.current?.();
    const el = titleRefs.current[idx] ?? null;
    cancelRef.current = scrambleText(el, title, { reducedMotion });
  };

  const activeLog = logs[activeIndex] ?? logs[0];

  return (
    <section id="research-index" className="ov-research ov-shell" aria-label={dict.research.sectionTitle}>
      <header className="ov-section-header">
        <span className="ov-section-code">{dict.research.sectionCode}</span>
        <h2 className="ov-section-title">{dict.research.sectionTitle}</h2>
        <p className="ov-section-sub">{dict.research.sectionSubtitle}</p>
      </header>

      <div className="ov-research-layout">
        <ul className="ov-research-list">
          {logs.map((log, idx) => {
            const localizedTitle = log.title[locale];
            return (
              <li key={log.slug} className="ov-research-row">
                <a
                  href={`/logs/${log.slug}`}
                  className="ov-research-link"
                  onMouseEnter={() => triggerScramble(idx, localizedTitle)}
                  onFocus={() => triggerScramble(idx, localizedTitle)}
                >
                  <span className="ov-research-idx">{log.index}</span>
                  <span className="ov-research-meta">
                    {log.year} // {log.tag}
                  </span>
                  <div className="ov-research-content">
                    <h3
                      ref={(el) => {
                        titleRefs.current[idx] = el;
                      }}
                      className="ov-research-title"
                    >
                      {localizedTitle}
                    </h3>
                    <p className="ov-research-abstract">{log.abstract[locale]}</p>
                  </div>
                  <span className="ov-research-cta">{dict.research.readLog}</span>
                </a>
              </li>
            );
          })}
        </ul>

        {activeLog && (
          <aside className="ov-research-aside" aria-live="polite">
            <WireframeTopology
              nodes={activeLog.topology.nodes}
              edges={activeLog.topology.edges}
              label={`${dict.research.topologyLabel} // ${activeLog.index}`}
            />
            <p className="ov-topology-digest ov-mono">
              {activeLog.severity} · {activeLog.digest}
            </p>
          </aside>
        )}
      </div>
    </section>
  );
}
