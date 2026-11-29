import type {
  ConceptMasteryStatus,
  ConceptPerformance,
  DependencyEdge,
  DependencyMapResponse,
  DependencyNode,
  LearningDnaSummary,
  MistakeMemoryEntry,
  MistakeMemorySummary,
  QuestionAttemptRecord,
  QuizSessionSummary,
} from '../types/study';

const HISTORY_STORAGE_KEY = 'smartstudy_learn_improve_prove_v1';

export interface PersistedStudyHistory {
  attempts: QuestionAttemptRecord[];
  sessions: QuizSessionSummary[];
}

export function slugifyConceptId(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return slug || 'general-concept';
}

export function classifyConceptMastery(accuracy: number): ConceptMasteryStatus {
  if (accuracy >= 80) return 'strong';
  if (accuracy >= 50) return 'practice';
  return 'revisit';
}

export function getMasteryLabel(status: ConceptMasteryStatus): string {
  switch (status) {
    case 'strong':
      return 'Strong for now';
    case 'practice':
      return 'Needs practice';
    case 'revisit':
      return 'Revisit';
  }
}

export function loadStudyHistory(): PersistedStudyHistory {
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return { attempts: [], sessions: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedStudyHistory>;
    return {
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
    };
  } catch {
    return { attempts: [], sessions: [] };
  }
}

export function saveStudyHistory(history: PersistedStudyHistory): void {
  try {
    // Keep up to the most recent 250 attempts and 60 sessions to prevent unbounded storage growth
    const trimmed: PersistedStudyHistory = {
      attempts: history.attempts.slice(-250),
      sessions: history.sessions.slice(-60),
    };
    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStudyHistoryStorage(): void {
  try {
    window.localStorage.removeItem(HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors
  }
}

export function computeLearningDna(
  attempts: QuestionAttemptRecord[],
  sessions: QuizSessionSummary[]
): LearningDnaSummary {
  const totalQuestionsAttempted = attempts.length;
  const totalCorrect = attempts.filter((a) => a.isCorrect).length;
  const overallScore =
    totalQuestionsAttempted > 0
      ? Math.round((totalCorrect / totalQuestionsAttempted) * 100)
      : 0;
  const isOverallPreliminary = totalQuestionsAttempted < 4;

  const conceptMap = new Map<
    string,
    {
      conceptId: string;
      conceptLabel: string;
      totalAttempts: number;
      correctAttempts: number;
      incorrectAttempts: number;
      lastAttemptAt: string;
    }
  >();

  for (const attempt of attempts) {
    const cid = slugifyConceptId(attempt.conceptId || attempt.conceptLabel);
    const existing = conceptMap.get(cid);
    if (!existing) {
      conceptMap.set(cid, {
        conceptId: cid,
        conceptLabel: attempt.conceptLabel || attempt.conceptId || 'General Concept',
        totalAttempts: 1,
        correctAttempts: attempt.isCorrect ? 1 : 0,
        incorrectAttempts: attempt.isCorrect ? 0 : 1,
        lastAttemptAt: attempt.timestamp,
      });
    } else {
      existing.totalAttempts += 1;
      if (attempt.isCorrect) {
        existing.correctAttempts += 1;
      } else {
        existing.incorrectAttempts += 1;
      }
      if (attempt.timestamp > existing.lastAttemptAt) {
        existing.lastAttemptAt = attempt.timestamp;
      }
      if (attempt.conceptLabel && attempt.conceptLabel.length > existing.conceptLabel.length) {
        existing.conceptLabel = attempt.conceptLabel;
      }
    }
  }

  const allConcepts: ConceptPerformance[] = Array.from(conceptMap.values())
    .map((c) => {
      const accuracy = Math.round((c.correctAttempts / c.totalAttempts) * 100);
      return {
        ...c,
        accuracy,
        status: classifyConceptMastery(accuracy),
        isPreliminary: c.totalAttempts < 2,
      };
    })
    .sort((a, b) => {
      if (a.accuracy !== b.accuracy) return a.accuracy - b.accuracy;
      return b.incorrectAttempts - a.incorrectAttempts;
    });

  const strongConcepts = allConcepts.filter((c) => c.status === 'strong');
  const practiceConcepts = allConcepts.filter((c) => c.status === 'practice');
  const revisitConcepts = allConcepts.filter((c) => c.status === 'revisit');

  // Recent performance trend (deterministic comparison of latest vs previous session, or recent vs earlier attempts)
  let recentTrendDirection: LearningDnaSummary['recentTrendDirection'] = 'insufficient';
  let recentTrendDelta: number | null = null;
  let recentTrendLabel = 'Complete at least 2 quizzes or 6 questions to see your trend';

  if (sessions.length >= 2) {
    const prev = sessions[sessions.length - 2];
    const latest = sessions[sessions.length - 1];
    const delta = latest.percentage - prev.percentage;
    recentTrendDelta = delta;
    if (delta >= 5) {
      recentTrendDirection = 'improving';
      recentTrendLabel = `+${delta}% vs previous quiz (${prev.percentage}% -> ${latest.percentage}%)`;
    } else if (delta <= -5) {
      recentTrendDirection = 'declining';
      recentTrendLabel = `${delta}% vs previous quiz (${prev.percentage}% -> ${latest.percentage}%)`;
    } else {
      recentTrendDirection = 'steady';
      recentTrendLabel = `Steady (${prev.percentage}% -> ${latest.percentage}%)`;
    }
  } else if (attempts.length >= 6) {
    const mid = Math.floor(attempts.length / 2);
    const earlier = attempts.slice(0, mid);
    const recent = attempts.slice(mid);
    const earlierAcc = Math.round(
      (earlier.filter((a) => a.isCorrect).length / earlier.length) * 100
    );
    const recentAcc = Math.round(
      (recent.filter((a) => a.isCorrect).length / recent.length) * 100
    );
    const delta = recentAcc - earlierAcc;
    recentTrendDelta = delta;
    if (delta >= 5) {
      recentTrendDirection = 'improving';
      recentTrendLabel = `+${delta}% in recent questions (${earlierAcc}% -> ${recentAcc}%)`;
    } else if (delta <= -5) {
      recentTrendDirection = 'declining';
      recentTrendLabel = `${delta}% in recent questions (${earlierAcc}% -> ${recentAcc}%)`;
    } else {
      recentTrendDirection = 'steady';
      recentTrendLabel = `Steady (${earlierAcc}% -> ${recentAcc}%)`;
    }
  }

  return {
    overallScore,
    totalQuestionsAttempted,
    totalCorrect,
    isOverallPreliminary,
    recentTrendLabel,
    recentTrendDirection,
    recentTrendDelta,
    strongConcepts,
    practiceConcepts,
    revisitConcepts,
    allConcepts,
  };
}

export function computeMistakeMemory(
  attempts: QuestionAttemptRecord[],
  dna: LearningDnaSummary,
  dependencyMap: DependencyMapResponse | null
): MistakeMemorySummary {
  const incorrectCountMap = new Map<string, number>();
  for (const attempt of attempts) {
    const cid = slugifyConceptId(attempt.conceptId || attempt.conceptLabel);
    if (!attempt.isCorrect) {
      incorrectCountMap.set(cid, (incorrectCountMap.get(cid) ?? 0) + 1);
    }
  }

  const wrongAttempts: MistakeMemoryEntry[] = attempts
    .filter((a) => !a.isCorrect)
    .map((a) => {
      const cid = slugifyConceptId(a.conceptId || a.conceptLabel);
      return {
        ...a,
        conceptId: cid,
        incorrectCountForConcept: incorrectCountMap.get(cid) ?? 1,
      };
    })
    .reverse(); // Newest first

  const repeatedMistakes = wrongAttempts.filter((w) => w.incorrectCountForConcept >= 2);
  const recentMistakes = wrongAttempts;

  const frequentlyMissedConcepts = dna.allConcepts
    .filter((c) => c.incorrectAttempts > 0)
    .sort((a, b) => {
      if (b.incorrectAttempts !== a.incorrectAttempts) {
        return b.incorrectAttempts - a.incorrectAttempts;
      }
      return a.accuracy - b.accuracy;
    });

  // Map prerequisite names if a validated Dependency Map is available
  const findPrerequisitesForConcept = (conceptLabel: string): string[] => {
    if (!dependencyMap || dependencyMap.needsMoreInfo) return [];
    const targetLower = conceptLabel.toLowerCase();
    const matchedNode = dependencyMap.nodes.find(
      (n) =>
        n.label.toLowerCase() === targetLower ||
        n.label.toLowerCase().includes(targetLower) ||
        targetLower.includes(n.label.toLowerCase())
    );
    if (!matchedNode) return [];

    const incomingIds = dependencyMap.edges
      .filter((e) => e.to === matchedNode.id)
      .map((e) => e.from);

    return dependencyMap.nodes
      .filter((n) => incomingIds.includes(n.id))
      .map((n) => n.label);
  };

  const weakConcepts = dna.allConcepts.filter((c) => c.status !== 'strong');
  const recommendedRevision = weakConcepts.map((c) => {
    const prereqs = findPrerequisitesForConcept(c.conceptLabel);
    const priority: 'high' | 'medium' =
      c.status === 'revisit' || c.incorrectAttempts >= 2 ? 'high' : 'medium';

    let reason = '';
    if (c.status === 'revisit') {
      reason = `${c.accuracy}% accuracy (${c.incorrectAttempts} missed out of ${c.totalAttempts}). Review core idea and examples before retrying.`;
    } else {
      reason = `${c.accuracy}% accuracy (${c.incorrectAttempts} missed out of ${c.totalAttempts}). Practice a few targeted questions to cross 80%.`;
    }

    return {
      conceptId: c.conceptId,
      conceptLabel: c.conceptLabel,
      reason,
      priority,
      prerequisiteNames: prereqs,
    };
  });

  return {
    frequentlyMissedConcepts,
    repeatedMistakes,
    recentMistakes,
    recommendedRevision,
  };
}

/**
 * Validates AI-generated dependency graph structure:
 * - Removes invalid or self-referencing edges
 * - Detects and breaks circular dependencies deterministically
 * - Computes a topological Recommended Learning Order
 */
export function validateAndOrderDependencyGraph(
  rawNodes: DependencyNode[],
  rawEdges: DependencyEdge[]
): {
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  learningOrder: string[];
  removedCycleCount: number;
  validationNote: string;
} {
  const seenIds = new Set<string>();
  const nodes: DependencyNode[] = [];

  for (let i = 0; i < rawNodes.length; i++) {
    const n = rawNodes[i];
    if (!n || !n.label?.trim()) continue;
    const cleanId = (n.id || `c${i + 1}`)
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 32) || `c${i + 1}`;
    if (seenIds.has(cleanId)) continue;
    seenIds.add(cleanId);
    nodes.push({
      id: cleanId,
      label: n.label.trim().slice(0, 72),
      isMainTopic: Boolean(n.isMainTopic),
      reason: (n.reason || '').trim(),
    });
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const candidateEdges: DependencyEdge[] = [];
  const edgeKeys = new Set<string>();

  for (const edge of rawEdges) {
    if (!edge || !edge.from || !edge.to) continue;
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    if (edge.from === edge.to) continue; // Remove self-loop
    const key = `${edge.from}->${edge.to}`;
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    candidateEdges.push({
      from: edge.from,
      to: edge.to,
      reason: edge.reason ? String(edge.reason).trim() : undefined,
    });
  }

  // DFS cycle breaking: only keep edges that do not create a cycle in the DAG
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);

  const hasPath = (start: string, target: string): boolean => {
    const visited = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
      const curr = stack.pop()!;
      if (curr === target) return true;
      if (visited.has(curr)) continue;
      visited.add(curr);
      for (const nxt of adj.get(curr) ?? []) {
        if (!visited.has(nxt)) stack.push(nxt);
      }
    }
    return false;
  };

  const acyclicEdges: DependencyEdge[] = [];
  let removedCycleCount = 0;

  for (const edge of candidateEdges) {
    // Adding edge.from -> edge.to creates a cycle iff edge.to can already reach edge.from
    if (hasPath(edge.to, edge.from)) {
      removedCycleCount += 1;
      continue;
    }
    acyclicEdges.push(edge);
    adj.get(edge.from)?.push(edge.to);
  }

  // Kahn's algorithm for deterministic topological learning order
  const inDegree = new Map<string, number>();
  for (const n of nodes) inDegree.set(n.id, 0);
  for (const e of acyclicEdges) {
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  const queue: string[] = nodes
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .map((n) => n.id);
  const orderedIds: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    orderedIds.push(curr);
    for (const nxt of adj.get(curr) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) {
        queue.push(nxt);
      }
    }
  }

  // Append any disconnected nodes safely
  for (const n of nodes) {
    if (!orderedIds.includes(n.id)) {
      orderedIds.push(n.id);
    }
  }

  const validationNote =
    removedCycleCount > 0
      ? `Validated acyclic prerequisite graph (${removedCycleCount} circular link${removedCycleCount === 1 ? '' : 's'} removed automatically). AI-suggested prerequisite order—review against your syllabus.`
      : 'Validated acyclic prerequisite graph. AI-suggested prerequisite order—review against your syllabus.';

  return {
    nodes,
    edges: acyclicEdges,
    learningOrder: orderedIds,
    removedCycleCount,
    validationNote,
  };
}

export function matchConceptStatusForNode(
  nodeLabel: string,
  dna: LearningDnaSummary
): ConceptPerformance | null {
  const cleanNode = nodeLabel.toLowerCase().trim();
  const nodeSlug = slugifyConceptId(nodeLabel);

  const exact = dna.allConcepts.find(
    (c) => c.conceptId === nodeSlug || c.conceptLabel.toLowerCase().trim() === cleanNode
  );
  if (exact) return exact;

  // Fallback token overlap match (>= 4 char tokens)
  const nodeTokens = cleanNode.split(/[^a-z0-9]+/).filter((t) => t.length >= 4);
  if (nodeTokens.length === 0) return null;

  return (
    dna.allConcepts.find((c) => {
      const cLower = c.conceptLabel.toLowerCase();
      return (
        cLower.includes(cleanNode) ||
        cleanNode.includes(cLower) ||
        nodeTokens.some((tok) => cLower.includes(tok))
      );
    }) ?? null
  );
}

export interface ImprovementComparison {
  hasBaselineAndFollowup: boolean;
  initialSession: QuizSessionSummary | null;
  latestSession: QuizSessionSummary | null;
  scoreDelta: number | null;
  reassessmentCount: number;
}

export function computeImprovementComparison(
  sessions: QuizSessionSummary[]
): ImprovementComparison {
  if (sessions.length === 0) {
    return {
      hasBaselineAndFollowup: false,
      initialSession: null,
      latestSession: null,
      scoreDelta: null,
      reassessmentCount: 0,
    };
  }

  const initialSession = sessions[0];
  const latestSession = sessions.length >= 2 ? sessions[sessions.length - 1] : null;
  const reassessmentCount = sessions.filter((s) => s.quizMode === 'reassessment').length;
  const scoreDelta = latestSession ? latestSession.percentage - initialSession.percentage : null;

  return {
    hasBaselineAndFollowup: Boolean(latestSession),
    initialSession,
    latestSession,
    scoreDelta,
    reassessmentCount,
  };
}
