import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Brain,
  CheckCircle2,
  GitBranch,
  History,
  Info,
  Lightbulb,
  ListTree,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import mermaid from 'mermaid';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ApiErrorInfo,
  ConceptPerformance,
  DependencyMapResponse,
  DiagramType,
  LearningDnaSummary,
  LearningProfile,
  MistakeMemorySummary,
  QuizMode,
  QuizSessionSummary,
  TopicExplanationResponse,
  VisualLearningResponse,
} from '../types/study';
import {
  computeImprovementComparison,
  getMasteryLabel,
  matchConceptStatusForNode,
} from '../utils/learningAnalytics';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

export type LipTab = 'dna' | 'map' | 'mistakes' | 'improve';

interface LearnImproveProveSectionProps {
  profile: LearningProfile;
  notes: string;
  topicTitle: string;
  dna: LearningDnaSummary;
  mistakeMemory: MistakeMemorySummary;
  sessions: QuizSessionSummary[];
  // Knowledge Dependency Map
  dependencyMap: DependencyMapResponse | null;
  dependencyMapLoading: boolean;
  dependencyMapError: ApiErrorInfo | null;
  onGenerateDependencyMap: (topicOverride?: string) => void;
  // Personalized Learning (Module 4)
  explainData: TopicExplanationResponse | null;
  explainLoading: boolean;
  explainError: ApiErrorInfo | null;
  onExplainConcept: (concept: string, simplifyMore?: boolean) => void;
  visualData: VisualLearningResponse | null;
  visualLoading: boolean;
  visualError: ApiErrorInfo | null;
  onGenerateConceptVisual: (type: DiagramType, concept: string) => void;
  // Practice & Reassessment
  quizLoading: boolean;
  onStartTargetedQuiz: (mode: QuizMode, focusConcepts: string[]) => void;
  onGoToDashboard: () => void;
  onClearHistory: () => void;
}

let lipMermaidReady = false;

function initMermaidForLip() {
  if (lipMermaidReady) return;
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
      fontSize: '13px',
    },
    flowchart: {
      htmlLabels: false,
      curve: 'basis',
      padding: 14,
      nodeSpacing: 36,
      rankSpacing: 44,
    },
  });
  lipMermaidReady = true;
}

function cleanMermaidLabel(text: string): string {
  return text
    .replace(/["`<>[\]{}()#;]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 56);
}

function sanitizeSvgToElement(svgText: string): SVGElement | null {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgText, 'image/svg+xml');
  if (doc.querySelector('parsererror')) return null;

  const svg = doc.documentElement;
  if (!svg || svg.tagName.toLowerCase() !== 'svg') return null;

  svg.querySelectorAll('script, foreignObject').forEach((el) => el.remove());
  svg.querySelectorAll('*').forEach((el) => {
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

function buildDependencyMermaid(
  map: DependencyMapResponse,
  dna: LearningDnaSummary
): string | null {
  if (!map.nodes.length) return null;
  const idMap = new Map<string, string>();
  const lines: string[] = [
    'flowchart LR',
    '  classDef strong fill:#ECFDF5,stroke:#059669,color:#064E3B',
    '  classDef practice fill:#FFFBEB,stroke:#D97706,color:#78350F',
    '  classDef revisit fill:#FFF1F2,stroke:#E11D48,color:#881337',
    '  classDef untested fill:#EEF2FF,stroke:#6366F1,color:#1E1B4B',
  ];

  map.nodes.forEach((node, idx) => {
    const safeId = `d${idx + 1}`;
    idMap.set(node.id, safeId);
    const matched = matchConceptStatusForNode(node.label, dna);
    const statusSuffix = matched ? ` (${matched.accuracy}%)` : '';
    const label = cleanMermaidLabel(`${node.label}${statusSuffix}`) || `Concept ${idx + 1}`;

    if (node.isMainTopic) {
      lines.push(`  ${safeId}(["${label}"])`);
    } else {
      lines.push(`  ${safeId}["${label}"]`);
    }

    const cls = matched ? matched.status : 'untested';
    lines.push(`  class ${safeId} ${cls}`);
  });

  if (map.edges.length > 0) {
    map.edges.forEach((edge) => {
      const f = idMap.get(edge.from);
      const t = idMap.get(edge.to);
      if (f && t && f !== t) {
        lines.push(`  ${f} --> ${t}`);
      }
    });
  } else {
    for (let i = 0; i < map.learningOrder.length - 1; i++) {
      const f = idMap.get(map.learningOrder[i]);
      const t = idMap.get(map.learningOrder[i + 1]);
      if (f && t && f !== t) {
        lines.push(`  ${f} --> ${t}`);
      }
    }
  }

  return lines.join('\n');
}

function buildConceptVisualMermaid(data: VisualLearningResponse): string | null {
  if (data.diagramType === 'flowchart' && data.flowchart?.nodes?.length) {
    const idMap = new Map<string, string>();
    const lines: string[] = ['flowchart TD'];
    data.flowchart.nodes.forEach((node, idx) => {
      const safeId = `v${idx + 1}`;
      idMap.set(node.id, safeId);
      const label = cleanMermaidLabel(node.label) || `Step ${idx + 1}`;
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
      edges.forEach((e) => {
        const f = idMap.get(e.from);
        const t = idMap.get(e.to);
        if (!f || !t) return;
        const lbl = e.label ? cleanMermaidLabel(e.label) : '';
        lines.push(lbl ? `  ${f} -->|"${lbl}"| ${t}` : `  ${f} --> ${t}`);
      });
    }
    return lines.join('\n');
  }
  if (data.diagramType === 'mindmap' && data.mindmap?.branches?.length) {
    const root = cleanMermaidLabel(data.mindmap.centralTopic || data.title) || 'Concept';
    const lines: string[] = ['mindmap', `  root((${root}))`];
    data.mindmap.branches.forEach((b) => {
      lines.push(`    ${cleanMermaidLabel(b.title) || 'Branch'}`);
      (b.subtopics || []).forEach((s) => {
        const sub = cleanMermaidLabel(s);
        if (sub) lines.push(`      ${sub}`);
      });
    });
    return lines.join('\n');
  }
  return null;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function LearnImproveProveSection({
  profile,
  notes,
  topicTitle,
  dna,
  mistakeMemory,
  sessions,
  dependencyMap,
  dependencyMapLoading,
  dependencyMapError,
  onGenerateDependencyMap,
  explainData,
  explainLoading,
  explainError,
  onExplainConcept,
  visualData,
  visualLoading,
  visualError,
  onGenerateConceptVisual,
  quizLoading,
  onStartTargetedQuiz,
  onGoToDashboard,
  onClearHistory,
}: LearnImproveProveSectionProps) {
  const [activeTab, setActiveTab] = useState<LipTab>('dna');
  const [mapTopicInput, setMapTopicInput] = useState(topicTitle || '');
  const [mapViewMode, setMapViewMode] = useState<'diagram' | 'roadmap'>('diagram');
  const [mapRenderFailed, setMapRenderFailed] = useState(false);
  const [mapSvgString, setMapSvgString] = useState<string | null>(null);
  const [mapZoom, setMapZoom] = useState(1);
  const mapSvgRef = useRef<HTMLDivElement | null>(null);

  const [selectedConcept, setSelectedConcept] = useState<string>('');
  const [conceptVisualFailed, setConceptVisualFailed] = useState(false);
  const [conceptVisualSvg, setConceptVisualSvg] = useState<string | null>(null);
  const conceptVisualRef = useRef<HTMLDivElement | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);

  useEffect(() => {
    if (!mapTopicInput && topicTitle) {
      setMapTopicInput(topicTitle);
    }
  }, [topicTitle, mapTopicInput]);

  const weakConcepts = useMemo(
    () => [...dna.revisitConcepts, ...dna.practiceConcepts],
    [dna.revisitConcepts, dna.practiceConcepts]
  );

  const weakConceptLabels = useMemo(
    () => weakConcepts.map((c) => c.conceptLabel).slice(0, 6),
    [weakConcepts]
  );

  // Pick a sensible default concept for Module 4 (weakest concept or prerequisite)
  useEffect(() => {
    if (!selectedConcept) {
      if (weakConcepts.length > 0) {
        setSelectedConcept(weakConcepts[0].conceptLabel);
      } else if (dependencyMap && !dependencyMap.needsMoreInfo && dependencyMap.nodes.length > 0) {
        setSelectedConcept(dependencyMap.nodes[0].label);
      } else if (topicTitle.trim()) {
        setSelectedConcept(topicTitle.trim());
      }
    }
  }, [selectedConcept, weakConcepts, dependencyMap, topicTitle]);

  const improvement = useMemo(() => computeImprovementComparison(sessions), [sessions]);

  // Render Dependency Map Mermaid SVG
  const dependencyMermaidSrc = useMemo(() => {
    if (!dependencyMap || dependencyMap.needsMoreInfo) return null;
    return buildDependencyMermaid(dependencyMap, dna);
  }, [dependencyMap, dna]);

  useEffect(() => {
    let cancelled = false;
    setMapRenderFailed(false);
    setMapSvgString(null);
    setMapZoom(1);

    if (!dependencyMermaidSrc) return;

    (async () => {
      try {
        initMermaidForLip();
        const uid = `lip-map-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const { svg } = await mermaid.render(uid, dependencyMermaidSrc);
        if (cancelled) return;
        const cleanNode = sanitizeSvgToElement(svg);
        if (!cleanNode) {
          setMapRenderFailed(true);
          return;
        }
        setMapSvgString(new XMLSerializer().serializeToString(cleanNode));
        if (mapSvgRef.current) {
          mapSvgRef.current.replaceChildren(cleanNode);
        }
      } catch {
        if (!cancelled) setMapRenderFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [dependencyMermaidSrc]);

  useEffect(() => {
    if (activeTab === 'map' && mapViewMode === 'diagram' && mapSvgString && mapSvgRef.current) {
      const cleanNode = sanitizeSvgToElement(mapSvgString);
      if (cleanNode) mapSvgRef.current.replaceChildren(cleanNode);
    }
  }, [activeTab, mapViewMode, mapSvgString]);

  // Render Inline Concept Visual SVG (Module 4)
  const conceptVisualSrc = useMemo(() => {
    if (!visualData || visualData.needsMoreInfo) return null;
    return buildConceptVisualMermaid(visualData);
  }, [visualData]);

  useEffect(() => {
    let cancelled = false;
    setConceptVisualFailed(false);
    setConceptVisualSvg(null);
    if (!conceptVisualSrc) return;

    (async () => {
      try {
        initMermaidForLip();
        const uid = `lip-vis-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
        const { svg } = await mermaid.render(uid, conceptVisualSrc);
        if (cancelled) return;
        const cleanNode = sanitizeSvgToElement(svg);
        if (!cleanNode) {
          setConceptVisualFailed(true);
          return;
        }
        setConceptVisualSvg(new XMLSerializer().serializeToString(cleanNode));
        if (conceptVisualRef.current) {
          conceptVisualRef.current.replaceChildren(cleanNode);
        }
      } catch {
        if (!cancelled) setConceptVisualFailed(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conceptVisualSrc]);

  useEffect(() => {
    if (activeTab === 'improve' && conceptVisualSvg && conceptVisualRef.current) {
      const cleanNode = sanitizeSvgToElement(conceptVisualSvg);
      if (cleanNode) conceptVisualRef.current.replaceChildren(cleanNode);
    }
  }, [activeTab, conceptVisualSvg]);

  const handleLearnSpecificConcept = (conceptName: string) => {
    setSelectedConcept(conceptName);
    setActiveTab('improve');
  };

  const hasNotes = notes.trim().length > 0;
  const canBuildMap = hasNotes || mapTopicInput.trim().length > 0;

  // Ordered nodes for Dependency Map roadmap
  const orderedMapNodes = useMemo(() => {
    if (!dependencyMap || dependencyMap.needsMoreInfo) return [];
    const byId = new Map(dependencyMap.nodes.map((n) => [n.id, n]));
    return dependencyMap.learningOrder.map((id) => byId.get(id)).filter((n): n is NonNullable<typeof n> => Boolean(n));
  }, [dependencyMap]);

  // Recommend prerequisite concepts for currently selected weak concept (Module 4)
  const selectedConceptPrereqs = useMemo(() => {
    if (!dependencyMap || dependencyMap.needsMoreInfo || !selectedConcept.trim()) return [];
    const targetLower = selectedConcept.toLowerCase().trim();
    const matched = dependencyMap.nodes.find(
      (n) =>
        n.label.toLowerCase() === targetLower ||
        n.label.toLowerCase().includes(targetLower) ||
        targetLower.includes(n.label.toLowerCase())
    );
    if (!matched) return [];
    const incoming = dependencyMap.edges.filter((e) => e.to === matched.id).map((e) => e.from);
    return dependencyMap.nodes.filter((n) => incoming.includes(n.id));
  }, [dependencyMap, selectedConcept]);

  return (
    <div className="space-y-6">
      {/* Header & Overall Metrics */}
      <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-blue-50/50 p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-700">
              <span>Signature Learning Loop</span>
              <span aria-hidden="true">·</span>
              <span>{profile.educationLevel}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.subject}</span>
              <span aria-hidden="true">·</span>
              <span>{profile.preferredLanguage}</span>
            </div>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Learn, Improve &amp; Prove
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              Discover what you know, track recurring mistakes, learn prerequisite concepts in order, practice weak spots, and prove your improvement with a fresh reassessment.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {dna.totalQuestionsAttempted > 0 && !confirmClear && (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset History</span>
              </button>
            )}
            {confirmClear && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs">
                <span className="font-medium text-rose-900">Clear attempts?</span>
                <button
                  type="button"
                  onClick={() => {
                    onClearHistory();
                    setConfirmClear(false);
                  }}
                  className="font-bold text-rose-700 hover:underline"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="font-medium text-slate-600 hover:underline"
                >
                  Cancel
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={quizLoading || !hasNotes}
              onClick={() =>
                onStartTargetedQuiz(
                  dna.totalQuestionsAttempted > 0 ? 'reassessment' : 'standard',
                  weakConceptLabels
                )
              }
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>
                {dna.totalQuestionsAttempted > 0 ? 'Take Fresh Reassessment' : 'Start Initial Quiz'}
              </span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Overall Assessment Score</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {dna.totalQuestionsAttempted > 0 ? `${dna.overallScore}%` : '—'}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {dna.totalQuestionsAttempted > 0
                ? `${dna.totalCorrect} / ${dna.totalQuestionsAttempted} correct${dna.isOverallPreliminary ? ' · Preliminary' : ''}`
                : 'Take a quiz to measure'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Questions Attempted</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {dna.totalQuestionsAttempted}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              Across {sessions.length} completed {sessions.length === 1 ? 'quiz' : 'quizzes'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Recent Performance Trend</p>
            <div className="mt-1 flex items-center gap-1.5">
              {dna.recentTrendDirection === 'improving' && (
                <TrendingUp className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
              )}
              {dna.recentTrendDirection === 'declining' && (
                <TrendingDown className="h-5 w-5 text-rose-600 shrink-0" aria-hidden="true" />
              )}
              <p className="text-sm font-bold text-slate-900 tabular-nums leading-snug">
                {dna.recentTrendDelta !== null
                  ? `${dna.recentTrendDelta > 0 ? '+' : ''}${dna.recentTrendDelta}%`
                  : dna.recentTrendDirection === 'steady'
                    ? 'Steady'
                    : 'Pending'}
              </p>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 line-clamp-2">{dna.recentTrendLabel}</p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-slate-500">Concepts to Strengthen</p>
            <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
              {weakConcepts.length}
            </p>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {dna.revisitConcepts.length} revisit · {dna.practiceConcepts.length} practice
            </p>
          </div>
        </div>
      </section>

      {/* Module Switcher */}
      <div
        className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-200/70 p-1"
        role="tablist"
        aria-label="Learn, Improve & Prove modules"
      >
        {(
          [
            { id: 'dna', label: '1. Learning DNA', icon: Brain },
            { id: 'map', label: '2. Knowledge Dependency Map', icon: GitBranch },
            { id: 'mistakes', label: '3. Mistake Memory', icon: History },
            { id: 'improve', label: '4. Improve & Prove', icon: Target },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* MODULE 1: LEARNING DNA */}
      {activeTab === 'dna' && (
        <section className="space-y-5">
          <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600" aria-hidden="true" />
            <span>
              <strong className="font-semibold text-slate-800">Prototype Performance Summary:</strong>{' '}
              Calculated deterministically from your quiz answers (80%+ Strong for now · 50–79% Needs practice · Below 50% Revisit). This is a concept-accuracy tracker—not a psychological profile or scientific learning-style test.
            </span>
          </div>

          {dna.totalQuestionsAttempted === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Brain className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">No quiz attempts recorded yet</h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                {hasNotes
                  ? 'Take an initial Practice Quiz on your notes so SmartStudy AI can map your Strong, Practice, and Revisit concepts automatically.'
                  : 'Add study notes or generate notes with AI on the Dashboard, then take a Practice Quiz to populate your Learning DNA.'}
              </p>
              <div className="mt-5">
                {hasNotes ? (
                  <button
                    type="button"
                    disabled={quizLoading}
                    onClick={() => onStartTargetedQuiz('standard', [])}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Start Initial 5-Question Quiz</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToDashboard}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <span>Go to Dashboard</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {dna.isOverallPreliminary && (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-amber-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">Preliminary result (low sample size):</strong>{' '}
                    You have answered {dna.totalQuestionsAttempted} question{dna.totalQuestionsAttempted === 1 ? '' : 's'} so far. Answer at least 4+ questions (and 2+ per concept) for more reliable concept-level confidence.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
                {/* Revisit (<50%) */}
                <ConceptColumn
                  title="Concepts to Revisit"
                  subtitle="Below 50% accuracy"
                  emptyText="No concepts below 50% right now."
                  concepts={dna.revisitConcepts}
                  tone="rose"
                  onLearnConcept={handleLearnSpecificConcept}
                />

                {/* Needs Practice (50-79%) */}
                <ConceptColumn
                  title="Concepts Needing Practice"
                  subtitle="50–79% accuracy"
                  emptyText="No concepts in the 50–79% band."
                  concepts={dna.practiceConcepts}
                  tone="amber"
                  onLearnConcept={handleLearnSpecificConcept}
                />

                {/* Strong (80%+) */}
                <ConceptColumn
                  title="Strong Concepts"
                  subtitle="80% or above (Strong for now)"
                  emptyText="No concepts at 80%+ yet—keep practicing!"
                  concepts={dna.strongConcepts}
                  tone="emerald"
                  onLearnConcept={handleLearnSpecificConcept}
                />
              </div>
            </>
          )}
        </section>
      )}

      {/* MODULE 2: KNOWLEDGE DEPENDENCY MAP */}
      {activeTab === 'map' && (
        <section className="space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">Knowledge Dependency Map</h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  See prerequisite concepts, learning sequence, and your current status on each concept.
                </p>
              </div>
              <span className="text-xs font-medium text-indigo-700">
                AI-suggested prerequisite order · Cycle-validated
              </span>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={mapTopicInput}
                onChange={(e) => setMapTopicInput(e.target.value)}
                maxLength={250}
                placeholder="e.g., Derivatives, Photosynthesis, or DBMS Normalization"
                aria-label="Topic for Knowledge Dependency Map"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
              <button
                type="button"
                disabled={dependencyMapLoading || !canBuildMap}
                onClick={() => onGenerateDependencyMap(mapTopicInput.trim())}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <GitBranch className="h-4 w-4" aria-hidden="true" />
                <span>
                  {dependencyMapLoading
                    ? 'Building Map...'
                    : dependencyMap
                      ? 'Rebuild Dependency Map'
                      : 'Build Concept Map'}
                </span>
              </button>
            </div>
          </div>

          {dependencyMapError && (
            <ErrorBanner
              error={dependencyMapError}
              retryDisabled={dependencyMapLoading}
              onRetry={canBuildMap ? () => onGenerateDependencyMap(mapTopicInput.trim()) : undefined}
            />
          )}

          {dependencyMapLoading && (
            <LoadingState
              title="Mapping prerequisite concepts..."
              subtitle="Checking dependencies and validating an acyclic learning order."
            />
          )}

          {!dependencyMapLoading && !dependencyMapError && dependencyMap?.needsMoreInfo && (
            <ClarificationBanner
              message={
                dependencyMap.clarificationMessage ||
                'Please enter a topic or add study notes so we can map prerequisite concepts.'
              }
              onGoToNotes={onGoToDashboard}
            />
          )}

          {!dependencyMapLoading && !dependencyMapError && !dependencyMap && (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                <GitBranch className="h-6 w-6" aria-hidden="true" />
              </div>
              <h3 className="mt-4 text-lg font-bold text-slate-900">
                Visualize what to learn first
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                Click &ldquo;Build Concept Map&rdquo; above to see prerequisite concepts leading up to your main topic—with circular dependencies automatically checked and your quiz accuracy overlaid.
              </p>
            </div>
          )}

          {!dependencyMapLoading && dependencyMap && !dependencyMap.needsMoreInfo && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-indigo-700">
                    AI-Suggested Prerequisite Graph · Main Topic: {dependencyMap.mainTopic}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">{dependencyMap.summary}</p>
                  <p className="mt-1 text-xs text-slate-500">{dependencyMap.validationNote}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!mapRenderFailed && (
                    <div
                      className="inline-flex rounded-xl bg-slate-100 p-1"
                      role="group"
                      aria-label="Dependency map view"
                    >
                      <button
                        type="button"
                        onClick={() => setMapViewMode('diagram')}
                        className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          mapViewMode === 'diagram'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Diagram
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapViewMode('roadmap')}
                        className={`inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                          mapViewMode === 'roadmap'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        <ListTree className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Text Roadmap</span>
                      </button>
                    </div>
                  )}
                  {mapViewMode === 'diagram' && !mapRenderFailed && (
                    <>
                      <button
                        type="button"
                        onClick={() => setMapZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                        aria-label="Zoom out dependency map"
                        className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                      >
                        <ZoomOut className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setMapZoom((z) => Math.min(1.75, Number((z + 0.15).toFixed(2))))}
                        aria-label="Zoom in dependency map"
                        className="rounded-xl border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50"
                      >
                        <ZoomIn className="h-4 w-4" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Status Legend */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-600" aria-hidden="true" />
                  Strong for now (80%+)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
                  Needs practice (50–79%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-600" aria-hidden="true" />
                  Revisit (&lt;50%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-indigo-500" aria-hidden="true" />
                  Not yet tested
                </span>
              </div>

              {/* Mermaid Canvas OR Readable Text Roadmap */}
              {mapViewMode === 'diagram' && !mapRenderFailed ? (
                <div className="overflow-auto rounded-xl border border-slate-100 bg-slate-50/70 p-6 min-h-[240px] flex items-center justify-center">
                  <div
                    ref={mapSvgRef}
                    className="transition-transform duration-150 origin-center"
                    style={{ transform: `scale(${mapZoom})` }}
                  />
                </div>
              ) : (
                mapRenderFailed && (
                  <p className="text-xs font-medium text-amber-800">
                    Showing readable text-based learning roadmap.
                  </p>
                )
              )}

              {/* Recommended Learning Order + Student Status per Concept */}
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <h3 className="text-sm font-bold text-slate-900">
                  Recommended Learning Order (Suggested Prerequisites → Main Topic)
                </h3>
                <p className="text-xs font-medium text-indigo-700">
                  {orderedMapNodes.map((n) => n.label).join(' → ')}
                </p>

                <ol className="space-y-2.5">
                  {orderedMapNodes.map((node, idx) => {
                    const matched = matchConceptStatusForNode(node.label, dna);
                    const prereqEdges = dependencyMap.edges.filter((e) => e.to === node.id);
                    const prereqLabels = prereqEdges
                      .map((e) => dependencyMap.nodes.find((n) => n.id === e.from)?.label)
                      .filter(Boolean);

                    return (
                      <li
                        key={node.id}
                        className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-xs font-bold text-white tabular-nums">
                              {idx + 1}
                            </span>
                            <span className="text-sm font-bold text-slate-900">{node.label}</span>
                            {node.isMainTopic && (
                              <span className="text-xs font-semibold text-indigo-700">
                                · Main Topic
                              </span>
                            )}
                            <span
                              className={`text-xs font-semibold tabular-nums ${
                                matched
                                  ? matched.status === 'strong'
                                    ? 'text-emerald-700'
                                    : matched.status === 'practice'
                                      ? 'text-amber-700'
                                      : 'text-rose-700'
                                  : 'text-slate-500'
                              }`}
                            >
                              ·{' '}
                              {matched
                                ? `${getMasteryLabel(matched.status)} (${matched.accuracy}%)`
                                : 'Not yet tested'}
                            </span>
                          </div>
                          {node.reason && <p className="text-xs text-slate-600">{node.reason}</p>}
                          {prereqLabels.length > 0 && (
                            <p className="text-xs text-slate-500">
                              Builds on: {prereqLabels.join(', ')}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => handleLearnSpecificConcept(node.label)}
                          className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:border-indigo-300 hover:bg-indigo-50 whitespace-nowrap shrink-0 sm:self-center"
                        >
                          <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Learn Concept</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </div>
          )}
        </section>
      )}

      {/* MODULE 3: MISTAKE MEMORY */}
      {activeTab === 'mistakes' && (
        <section className="space-y-5">
          {dna.totalQuestionsAttempted === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <History className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-bold text-slate-900">Mistake Memory is empty</h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
                Every incorrect quiz answer is automatically logged here with its concept tag, your selected option, the correct answer, and revision advice.
              </p>
            </div>
          ) : (
            <>
              {/* Frequently Missed Concepts + Practice Weak CTA */}
              <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Frequently Missed Concepts &amp; Revision Plan
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Calculated deterministically from your recorded quiz answers (no extra AI calls needed).
                    </p>
                  </div>

                  {weakConceptLabels.length > 0 && (
                    <button
                      type="button"
                      disabled={quizLoading || !hasNotes}
                      onClick={() => onStartTargetedQuiz('targeted', weakConceptLabels)}
                      className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Practice Weak Concepts Again</span>
                    </button>
                  )}
                </div>

                {mistakeMemory.frequentlyMissedConcepts.length === 0 ? (
                  <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm font-medium text-emerald-900">
                    <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
                    <span>No mistakes recorded so far! Try a fresh reassessment to keep testing yourself.</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    {mistakeMemory.frequentlyMissedConcepts.map((c) => {
                      const rec = mistakeMemory.recommendedRevision.find(
                        (r) => r.conceptId === c.conceptId
                      );
                      return (
                        <div
                          key={c.conceptId}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="text-sm font-bold text-slate-900">{c.conceptLabel}</p>
                              <p className="text-xs text-slate-600 tabular-nums">
                                {c.incorrectAttempts} incorrect attempt
                                {c.incorrectAttempts === 1 ? '' : 's'} · {c.accuracy}% accuracy (
                                {c.correctAttempts}/{c.totalAttempts})
                              </p>
                            </div>
                            <span
                              className={`text-xs font-semibold shrink-0 ${
                                c.status === 'revisit'
                                  ? 'text-rose-700'
                                  : c.status === 'practice'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {getMasteryLabel(c.status)}
                            </span>
                          </div>
                          {rec && <p className="text-xs text-slate-600">{rec.reason}</p>}
                          {rec && rec.prerequisiteNames.length > 0 && (
                            <p className="text-xs font-medium text-indigo-700">
                              Recommended prerequisites first: {rec.prerequisiteNames.join(', ')}
                            </p>
                          )}
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => handleLearnSpecificConcept(c.conceptLabel)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:underline"
                            >
                              <span>Open Simple Explanation &amp; Visual</span>
                              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Recorded Mistakes Log */}
              {mistakeMemory.recentMistakes.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      Recorded Mistakes ({mistakeMemory.recentMistakes.length})
                    </h3>
                    {mistakeMemory.repeatedMistakes.length > 0 && (
                      <span className="text-xs font-semibold text-rose-700 tabular-nums">
                        {mistakeMemory.repeatedMistakes.length} repeated-concept mistakes
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {mistakeMemory.recentMistakes.slice(0, 20).map((entry) => (
                      <div key={entry.id} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-indigo-700">
                            {entry.conceptLabel}
                            {entry.incorrectCountForConcept >= 2 && (
                              <span className="text-rose-700">
                                {' '}
                                · Repeated ({entry.incorrectCountForConcept} misses)
                              </span>
                            )}
                          </span>
                          <span className="text-slate-500 tabular-nums">
                            {formatDateTime(entry.timestamp)}
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-slate-900">{entry.questionText}</p>
                        <p className="text-xs text-slate-600">
                          Your answer:{' '}
                          <span className="font-medium text-rose-700">{entry.selectedAnswer}</span>
                          {' · '}Correct answer:{' '}
                          <span className="font-semibold text-emerald-700">
                            {entry.correctAnswer}
                          </span>
                        </p>
                        {entry.explanation && (
                          <p className="text-xs leading-relaxed text-slate-600">
                            {entry.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* MODULE 4: PERSONALIZED LEARNING + PROVE IMPROVEMENT */}
      {activeTab === 'improve' && (
        <section className="space-y-6">
          {/* Step 5: Before vs After Reassessment Comparison */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Improve &amp; Prove Progress
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  Practice your weak concepts, then take a fresh reassessment to measure real improvement.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {weakConceptLabels.length > 0 && (
                  <button
                    type="button"
                    disabled={quizLoading || !hasNotes}
                    onClick={() => onStartTargetedQuiz('targeted', weakConceptLabels)}
                    className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 hover:bg-indigo-100 disabled:opacity-50"
                  >
                    <Target className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Practice Weak Concepts</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={quizLoading || !hasNotes}
                  onClick={() => onStartTargetedQuiz('reassessment', weakConceptLabels)}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <Award className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Take Fresh Reassessment</span>
                </button>
              </div>
            </div>

            {improvement.initialSession && (
              <div className="grid grid-cols-1 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">Initial Assessment</p>
                  <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {improvement.initialSession.percentage}%
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {improvement.initialSession.correctCount}/
                    {improvement.initialSession.totalQuestions} ·{' '}
                    {formatDateTime(improvement.initialSession.timestamp)}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">Latest Quiz / Reassessment</p>
                  <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                    {improvement.latestSession ? `${improvement.latestSession.percentage}%` : '—'}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {improvement.latestSession
                      ? `${improvement.latestSession.correctCount}/${improvement.latestSession.totalQuestions} · ${improvement.latestSession.quizMode}`
                      : 'Complete a second quiz to compare'}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-xs font-medium text-slate-500">Measured Change</p>
                  <p
                    className={`mt-1 text-xl font-bold tabular-nums ${
                      improvement.scoreDelta === null
                        ? 'text-slate-900'
                        : improvement.scoreDelta > 0
                          ? 'text-emerald-700'
                          : improvement.scoreDelta < 0
                            ? 'text-rose-700'
                            : 'text-slate-900'
                    }`}
                  >
                    {improvement.scoreDelta === null
                      ? 'Pending'
                      : `${improvement.scoreDelta > 0 ? '+' : ''}${improvement.scoreDelta}%`}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                    {improvement.reassessmentCount} reassessment
                    {improvement.reassessmentCount === 1 ? '' : 's'} completed
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Module 4: Personalized Learning for Selected Weak / Prerequisite Concept */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Personalized Concept Repair (Explanation, Examples &amp; Visual)
              </h3>
              <p className="mt-0.5 text-sm text-slate-600">
                Pick a weak concept or prerequisite below to get a tailored simple explanation, real-life examples, key points, and an optional visual diagram.
              </p>
            </div>

            {weakConcepts.length > 0 && (
              <div>
                <p className="text-xs font-medium text-slate-500">Your weak &amp; practice concepts:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {weakConcepts.map((c) => {
                    const active = selectedConcept === c.conceptLabel;
                    return (
                      <button
                        key={c.conceptId}
                        type="button"
                        onClick={() => setSelectedConcept(c.conceptLabel)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums ${
                          active
                            ? 'border-indigo-600 bg-indigo-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-200 hover:bg-indigo-50'
                        }`}
                      >
                        {c.conceptLabel} ({c.accuracy}%)
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {selectedConceptPrereqs.length > 0 && (
              <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-3.5 text-xs text-slate-700">
                <span className="font-semibold text-indigo-800">
                  Suggested prerequisite{selectedConceptPrereqs.length === 1 ? '' : 's'} before{' '}
                  {selectedConcept}:
                </span>{' '}
                {selectedConceptPrereqs.map((p, idx) => (
                  <span key={p.id}>
                    {idx > 0 && ', '}
                    <button
                      type="button"
                      onClick={() => setSelectedConcept(p.label)}
                      className="font-semibold text-indigo-700 underline hover:text-indigo-900"
                    >
                      {p.label}
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="text"
                value={selectedConcept}
                onChange={(e) => setSelectedConcept(e.target.value)}
                maxLength={250}
                placeholder="Enter a weak concept or prerequisite to study..."
                aria-label="Concept to explain or visualize"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              />
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={explainLoading || !selectedConcept.trim()}
                  onClick={() => onExplainConcept(selectedConcept.trim(), false)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 whitespace-nowrap"
                >
                  <Lightbulb className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{explainLoading ? 'Explaining...' : 'Explain Simply'}</span>
                </button>
                <button
                  type="button"
                  disabled={visualLoading || !selectedConcept.trim()}
                  onClick={() => onGenerateConceptVisual('flowchart', selectedConcept.trim())}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
                >
                  <GitBranch className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{visualLoading ? 'Drawing...' : 'Generate Visual'}</span>
                </button>
              </div>
            </div>

            {explainError && (
              <ErrorBanner
                error={explainError}
                retryDisabled={explainLoading}
                onRetry={
                  selectedConcept.trim()
                    ? () => onExplainConcept(selectedConcept.trim(), false)
                    : undefined
                }
              />
            )}

            {explainLoading && (
              <LoadingState
                title={`Explaining "${selectedConcept.trim()}" simply...`}
                subtitle={`Preparing steps, examples, and key points in ${profile.preferredLanguage}.`}
              />
            )}

            {!explainLoading && explainData && !explainData.needsMoreInfo && (
              <div className="space-y-4 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-indigo-700">Personalized Explanation</p>
                    <h4 className="text-lg font-bold text-slate-900">{explainData.topicTitle}</h4>
                  </div>
                  <button
                    type="button"
                    disabled={explainLoading}
                    onClick={() => onExplainConcept(explainData.topicTitle, true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-800 hover:bg-indigo-100"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Explain Even More Simply</span>
                  </button>
                </div>

                <p className="text-sm leading-relaxed text-slate-700">{explainData.overview}</p>

                {explainData.steps.length > 0 && (
                  <ol className="space-y-2">
                    {explainData.steps.map((s, idx) => (
                      <li key={idx} className="rounded-xl bg-slate-50 p-3.5 text-sm">
                        <span className="font-bold text-slate-900">
                          {s.stepNumber || idx + 1}. {s.title}:{' '}
                        </span>
                        <span className="text-slate-700">{s.description}</span>
                      </li>
                    ))}
                  </ol>
                )}

                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {explainData.realLifeExamples.length > 0 && (
                    <div className="rounded-xl border border-slate-200 p-4">
                      <p className="text-xs font-bold text-slate-900">Examples</p>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {explainData.realLifeExamples.map((ex, i) => (
                          <li key={i}>• {ex}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {explainData.keyPoints.length > 0 && (
                    <div className="rounded-xl border border-slate-200 p-4">
                      <p className="text-xs font-bold text-slate-900">Key Points to Remember</p>
                      <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-700">
                        {explainData.keyPoints.map((kp, i) => (
                          <li key={i} className="flex items-start gap-1.5">
                            <BookOpen className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                            <span>{kp}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            )}

            {visualError && (
              <ErrorBanner
                error={visualError}
                retryDisabled={visualLoading}
                onRetry={
                  selectedConcept.trim()
                    ? () => onGenerateConceptVisual('flowchart', selectedConcept.trim())
                    : undefined
                }
              />
            )}

            {visualLoading && (
              <LoadingState
                title={`Creating visual diagram for "${selectedConcept.trim()}"...`}
                subtitle={`Formatting nodes in ${profile.preferredLanguage}.`}
              />
            )}

            {!visualLoading && visualData && !visualData.needsMoreInfo && (
              <div className="space-y-3 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold text-indigo-700">
                  Concept Visual · {visualData.title}
                </p>
                {!conceptVisualFailed ? (
                  <div className="overflow-auto rounded-xl border border-slate-100 bg-slate-50/70 p-4 flex items-center justify-center">
                    <div ref={conceptVisualRef} />
                  </div>
                ) : (
                  visualData.flowchart && (
                    <ol className="space-y-1.5 text-xs text-slate-700">
                      {visualData.flowchart.nodes.map((n, idx) => (
                        <li key={n.id}>
                          {idx + 1}. {n.label}
                        </li>
                      ))}
                    </ol>
                  )
                )}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}

interface ConceptColumnProps {
  title: string;
  subtitle: string;
  emptyText: string;
  concepts: ConceptPerformance[];
  tone: 'rose' | 'amber' | 'emerald';
  onLearnConcept: (conceptLabel: string) => void;
}

function ConceptColumn({
  title,
  subtitle,
  emptyText,
  concepts,
  tone,
  onLearnConcept,
}: ConceptColumnProps) {
  const toneText =
    tone === 'rose' ? 'text-rose-700' : tone === 'amber' ? 'text-amber-700' : 'text-emerald-700';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
      <div className="border-b border-slate-100 pb-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900">{title}</h2>
          <span className={`text-xs font-bold tabular-nums ${toneText}`}>{concepts.length}</span>
        </div>
        <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
      </div>

      {concepts.length === 0 ? (
        <p className="text-xs text-slate-500 py-2">{emptyText}</p>
      ) : (
        <ul className="space-y-2.5">
          {concepts.map((c) => (
            <li
              key={c.conceptId}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-bold text-slate-900">{c.conceptLabel}</p>
                <span className={`text-xs font-bold shrink-0 tabular-nums ${toneText}`}>
                  {c.accuracy}%
                </span>
              </div>
              <p className="text-xs text-slate-600 tabular-nums">
                {c.correctAttempts}/{c.totalAttempts} correct · {getMasteryLabel(c.status)}
                {c.isPreliminary ? ' · Preliminary (low sample)' : ''}
              </p>
              {c.status !== 'strong' && (
                <button
                  type="button"
                  onClick={() => onLearnConcept(c.conceptLabel)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline"
                >
                  <span>Learn &amp; Practice</span>
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
