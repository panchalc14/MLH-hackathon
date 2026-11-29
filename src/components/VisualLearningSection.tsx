import {
  Download,
  GitBranch,
  ListTree,
  Network,
  Sparkles,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import mermaid from 'mermaid';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApiErrorInfo,
  DiagramType,
  LearningProfile,
  VisualLearningResponse,
} from '../types/study';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

interface VisualLearningSectionProps {
  profile: LearningProfile;
  notes: string;
  topicTitle: string;
  diagramType: DiagramType;
  onChangeDiagramType: (type: DiagramType, topicOverride?: string) => void;
  data: VisualLearningResponse | null;
  isLoading: boolean;
  error: ApiErrorInfo | null;
  onGenerate: (type: DiagramType, topicOverride?: string) => void;
  onGoToDashboard: () => void;
}

let mermaidInitialized = false;

function ensureMermaidInit() {
  if (mermaidInitialized) return;
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: {
      primaryColor: '#EEF2FF',
      primaryTextColor: '#1E1B4B',
      primaryBorderColor: '#6366F1',
      lineColor: '#4F46E5',
      secondaryColor: '#EFF6FF',
      tertiaryColor: '#F8FAFC',
      fontFamily: 'DM Sans, ui-sans-serif, system-ui, sans-serif',
      fontSize: '14px',
    },
    flowchart: {
      htmlLabels: false,
      curve: 'basis',
      padding: 16,
      nodeSpacing: 40,
      rankSpacing: 46,
    },
  });
  mermaidInitialized = true;
}

function sanitizeLabelForFlowchart(text: string): string {
  return text
    .replace(/["`<>[\]{}()#;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 64);
}

function sanitizeLabelForMindmap(text: string): string {
  return text
    .replace(/["`<>[\]{}():;#]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 56);
}

function buildMermaidSource(data: VisualLearningResponse): string | null {
  if (data.diagramType === 'flowchart' && data.flowchart?.nodes?.length) {
    const idMap = new Map<string, string>();
    const lines: string[] = ['flowchart TD'];

    data.flowchart.nodes.forEach((node, idx) => {
      const safeId = `n${idx + 1}`;
      idMap.set(node.id, safeId);
      const label = sanitizeLabelForFlowchart(node.label) || `Step ${idx + 1}`;

      if (node.kind === 'start' || node.kind === 'end') {
        lines.push(`  ${safeId}(["${label}"])`);
      } else if (node.kind === 'decision') {
        lines.push(`  ${safeId}{"${label}"}`);
      } else {
        lines.push(`  ${safeId}["${label}"]`);
      }
    });

    const edges = data.flowchart.edges ?? [];
    if (edges.length > 0) {
      edges.forEach((edge) => {
        const fromId = idMap.get(edge.from);
        const toId = idMap.get(edge.to);
        if (!fromId || !toId) return;
        const edgeLabel = edge.label ? sanitizeLabelForFlowchart(edge.label) : '';
        if (edgeLabel) {
          lines.push(`  ${fromId} -->|"${edgeLabel}"| ${toId}`);
        } else {
          lines.push(`  ${fromId} --> ${toId}`);
        }
      });
    } else {
      for (let i = 0; i < data.flowchart.nodes.length - 1; i++) {
        lines.push(`  n${i + 1} --> n${i + 2}`);
      }
    }

    return lines.join('\n');
  }

  if (data.diagramType === 'mindmap' && data.mindmap?.branches?.length) {
    const rootLabel =
      sanitizeLabelForMindmap(data.mindmap.centralTopic || data.title) || 'Main Topic';
    const lines: string[] = ['mindmap', `  root((${rootLabel}))`];

    data.mindmap.branches.forEach((branch) => {
      const branchLabel = sanitizeLabelForMindmap(branch.title) || 'Concept';
      lines.push(`    ${branchLabel}`);
      (branch.subtopics || []).forEach((sub) => {
        const subLabel = sanitizeLabelForMindmap(sub);
        if (subLabel) {
          lines.push(`      ${subLabel}`);
        }
      });
    });

    return lines.join('\n');
  }

  return null;
}

function sanitizeSvgToNode(svgText: string): SVGElement | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) return null;

  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') return null;

  // Strip any script or foreignObject elements and inline event handlers
  svg.querySelectorAll('script, foreignObject').forEach((el) => el.remove());
  const allElements = svg.querySelectorAll('*');
  allElements.forEach((el) => {
    Array.from(el.attributes).forEach((attr) => {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on') || val.startsWith('javascript:')) {
        el.removeAttribute(attr.name);
      }
    });
  });

  svg.setAttribute('style', 'max-width: 100%; height: auto;');
  return document.importNode(svg, true) as unknown as SVGElement;
}

export function VisualLearningSection({
  profile,
  notes,
  topicTitle,
  diagramType,
  onChangeDiagramType,
  data,
  isLoading,
  error,
  onGenerate,
  onGoToDashboard,
}: VisualLearningSectionProps) {
  const [topicInput, setTopicInput] = useState(topicTitle || '');
  const [viewMode, setViewMode] = useState<'diagram' | 'outline'>('diagram');
  const [renderFailed, setRenderFailed] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [renderedSvgString, setRenderedSvgString] = useState<string | null>(null);
  const svgContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!topicInput && topicTitle) {
      setTopicInput(topicTitle);
    }
  }, [topicTitle, topicInput]);

  const mermaidSource = useMemo(() => {
    if (!data || data.needsMoreInfo) return null;
    return buildMermaidSource(data);
  }, [data]);

  useEffect(() => {
    let cancelled = false;
    setRenderFailed(false);
    setRenderedSvgString(null);
    setZoom(1);

    if (!mermaidSource) return;

    const renderDiagram = async () => {
      try {
        ensureMermaidInit();
        const uniqueId = `smartstudy-diagram-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const { svg } = await mermaid.render(uniqueId, mermaidSource);
        if (cancelled) return;

        const cleanNode = sanitizeSvgToNode(svg);
        if (!cleanNode) {
          setRenderFailed(true);
          return;
        }

        setRenderedSvgString(new XMLSerializer().serializeToString(cleanNode));
        if (svgContainerRef.current) {
          svgContainerRef.current.replaceChildren(cleanNode);
        }
      } catch {
        if (!cancelled) {
          setRenderFailed(true);
        }
      }
    };

    renderDiagram();

    return () => {
      cancelled = true;
    };
  }, [mermaidSource]);

  useEffect(() => {
    if (viewMode === 'diagram' && renderedSvgString && svgContainerRef.current) {
      const cleanNode = sanitizeSvgToNode(renderedSvgString);
      if (cleanNode) {
        svgContainerRef.current.replaceChildren(cleanNode);
      }
    }
  }, [viewMode, renderedSvgString]);

  const handleDownloadSvg = () => {
    if (!renderedSvgString) return;
    const blob = new Blob([renderedSvgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(data?.title || 'smartstudy-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const canGenerate = notes.trim().length > 0 || topicInput.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
              <span>{profile.educationLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.subject}</span>
              <span aria-hidden="true">·</span>
              <span className="text-indigo-700">{profile.preferredLanguage}</span>
            </div>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">Visual Learning</h1>
            <p className="mt-1 text-sm text-slate-600">
              Convert your notes or any concept into a clear step-by-step Flowchart or Mind Map.
            </p>
          </div>

          {/* Flowchart / Mind Map Switch */}
          <div
            className="inline-flex rounded-xl bg-slate-100 p-1 self-start sm:self-center shrink-0"
            role="group"
            aria-label="Diagram type"
          >
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onChangeDiagramType('flowchart', topicInput.trim())}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 ${
                diagramType === 'flowchart'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Flowchart</span>
            </button>
            <button
              type="button"
              disabled={isLoading}
              onClick={() => onChangeDiagramType('mindmap', topicInput.trim())}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-60 ${
                diagramType === 'mindmap'
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Network className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mind Map</span>
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex-1">
            <label htmlFor="visual-topic-input" className="sr-only">
              Topic for diagram
            </label>
            <input
              id="visual-topic-input"
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              maxLength={250}
              placeholder={
                notes.trim()
                  ? 'Optional focus topic (or leave blank to visualize your pasted notes)'
                  : 'Enter a topic (or paste notes on the Dashboard)'
              }
              className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
            />
          </div>

          <button
            type="button"
            onClick={() => onGenerate(diagramType, topicInput.trim())}
            disabled={isLoading || !canGenerate}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>
              Generate {diagramType === 'flowchart' ? 'Flowchart' : 'Mind Map'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          retryDisabled={isLoading}
          onRetry={canGenerate ? () => onGenerate(diagramType, topicInput.trim()) : undefined}
        />
      )}

      {isLoading && (
        <LoadingState
          title={`Designing your ${diagramType === 'flowchart' ? 'Flowchart' : 'Mind Map'}...`}
          subtitle={`Organizing relationships cleanly in ${profile.preferredLanguage}.`}
        />
      )}

      {!isLoading && !error && data?.needsMoreInfo && (
        <ClarificationBanner
          message={
            data.clarificationMessage ||
            'Please provide slightly more detail in your notes or topic so we can build an accurate diagram.'
          }
          onGoToNotes={onGoToDashboard}
        />
      )}

      {/* Empty State */}
      {!isLoading && !error && !data && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
            <GitBranch className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {canGenerate
              ? `Ready to generate your ${diagramType === 'flowchart' ? 'Flowchart' : 'Mind Map'}`
              : 'Add notes or a topic to visualize'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {canGenerate
              ? 'Click the Generate button above to see your study material transformed into a clean visual diagram.'
              : 'Paste study notes on the Dashboard or enter a topic above to generate a visual Flowchart or Mind Map.'}
          </p>
          {!canGenerate && (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              <span>Go to Notes Input</span>
            </button>
          )}
        </div>
      )}

      {/* Rendered Diagram & Text Fallback */}
      {!isLoading && data && !data.needsMoreInfo && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-indigo-700">
                {data.diagramType === 'flowchart' ? 'Process Flowchart' : 'Concept Mind Map'}
              </p>
              <h2 className="mt-0.5 text-xl font-bold text-slate-900">{data.title}</h2>
              {data.summary && <p className="mt-1 text-sm text-slate-600">{data.summary}</p>}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!renderFailed && (
                <div
                  className="inline-flex rounded-xl bg-slate-100 p-1"
                  role="group"
                  aria-label="Diagram view mode"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('diagram')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'diagram'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Diagram
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('outline')}
                    className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'outline'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Text Outline</span>
                  </button>
                </div>
              )}

              {viewMode === 'diagram' && !renderFailed && (
                <>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                    aria-label="Zoom out diagram"
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                    aria-label="Zoom in diagram"
                    className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                  {renderedSvgString && (
                    <button
                      type="button"
                      onClick={handleDownloadSvg}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>SVG</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Diagram Canvas */}
          {viewMode === 'diagram' && !renderFailed ? (
            <div className="overflow-auto rounded-xl border border-slate-100 bg-slate-50/70 p-6 min-h-[280px] flex items-center justify-center">
              <div
                ref={svgContainerRef}
                className="transition-transform duration-150 origin-center"
                style={{ transform: `scale(${zoom})` }}
              />
            </div>
          ) : (
            /* Readable Text-Based Structured Fallback / Outline */
            <div className="space-y-4 rounded-xl border border-slate-100 bg-slate-50/70 p-5">
              {renderFailed && (
                <p className="text-xs font-medium text-amber-800">
                  Displaying structured text view for maximum readability.
                </p>
              )}

              {data.diagramType === 'flowchart' && data.flowchart && (
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-slate-900">Step-by-Step Flow</h3>
                  <ol className="space-y-2.5">
                    {data.flowchart.nodes.map((node, idx) => {
                      const outgoing = (data.flowchart?.edges || []).filter(
                        (e) => e.from === node.id
                      );
                      return (
                        <li
                          key={node.id}
                          className="rounded-xl border border-slate-200 bg-white p-3.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {node.label}
                            </span>
                          </div>
                          {outgoing.length > 0 && (
                            <div className="mt-2 pl-8 text-xs text-slate-600">
                              {outgoing.map((edge, eIdx) => {
                                const targetNode = data.flowchart?.nodes.find(
                                  (n) => n.id === edge.to
                                );
                                return (
                                  <div key={eIdx}>
                                    → {edge.label ? `[${edge.label}] ` : ''}
                                    {targetNode?.label || edge.to}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ol>
                </div>
              )}

              {data.diagramType === 'mindmap' && data.mindmap && (
                <div className="space-y-4">
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-3">
                    <p className="text-xs font-semibold text-indigo-700">Central Concept</p>
                    <p className="text-base font-bold text-indigo-950">
                      {data.mindmap.centralTopic}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {data.mindmap.branches.map((branch) => (
                      <div
                        key={branch.id}
                        className="rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <h4 className="text-sm font-bold text-slate-900">{branch.title}</h4>
                        <ul className="mt-2 space-y-1.5">
                          {branch.subtopics.map((sub, sIdx) => (
                            <li
                              key={sIdx}
                              className="flex items-start gap-2 text-xs text-slate-700"
                            >
                              <span
                                className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-indigo-500"
                                aria-hidden="true"
                              />
                              <span>{sub}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {data.supplementaryNote && (
            <p className="text-xs leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-700">Source note:</span>{' '}
              {data.supplementaryNote}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
