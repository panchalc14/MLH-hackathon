export type EducationLevel =
  | 'Class 1'
  | 'Class 2'
  | 'Class 3'
  | 'Class 4'
  | 'Class 5'
  | 'Class 6'
  | 'Class 7'
  | 'Class 8'
  | 'Class 9'
  | 'Class 10'
  | 'Class 11'
  | 'Class 12'
  | 'College'
  | 'Undergraduate'
  | 'Postgraduate'
  | 'Other';

export type ExamType =
  | 'School Examination'
  | 'College Examination'
  | 'University Examination'
  | 'UPSC'
  | 'SSC'
  | 'NEET'
  | 'JEE'
  | 'Other';

export type Subject =
  | 'Mathematics'
  | 'Science'
  | 'English'
  | 'History'
  | 'Geography'
  | 'Computer Science'
  | 'Biology'
  | 'Physics'
  | 'Chemistry'
  | 'Other';

export type PreferredLanguage = 'English' | 'Hindi' | 'Hinglish';

export interface LearningProfile {
  educationLevel: EducationLevel;
  examType: ExamType;
  subject: Subject;
  preferredLanguage: PreferredLanguage;
  customNote?: string;
}

export type StudySection =
  | 'landing'
  | 'dashboard'
  | 'flashcards'
  | 'quiz'
  | 'explain'
  | 'visual'
  | 'learn-improve-prove';

export interface UploadedDocumentMeta {
  fileName: string;
  fileSize: number;
  extension: string;
  charCount: number;
  wordCount: number;
  unitLabel: string;
  unitCount?: number;
  wasTruncated: boolean;
  originalCharCount: number;
}

export interface DocumentExtractionResponse extends UploadedDocumentMeta {
  extractedText: string;
}

export interface ApiErrorInfo {
  message: string;
  code?: string;
  limitType?: string;
  retryAfterSeconds?: number;
}

export interface GeneratedNotesDefinition {
  term: string;
  definition: string;
}

export interface GeneratedNotesResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  topicTitle: string;
  introduction: string;
  importantDefinitions: GeneratedNotesDefinition[];
  conceptExplanation: string;
  keyPoints: string[];
  examples: string[];
  summary: string;
  importantQuestions: string[];
  accuracyNote: string;
  formattedText: string;
}

export interface FlashcardItem {
  id: string;
  question: string;
  answer: string;
  explanation: string;
  sourceStatus: 'from_notes' | 'supplementary';
}

export interface FlashcardsResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  topicSummary?: string;
  suggestedTopics?: string[];
  cards: FlashcardItem[];
  supplementaryNote?: string;
}

export type QuizMode = 'standard' | 'targeted' | 'reassessment';

export interface QuizQuestion {
  id: string;
  conceptId: string;
  conceptLabel: string;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  sourceStatus: 'from_notes' | 'supplementary';
}

export interface QuizResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  quizTitle?: string;
  quizMode?: QuizMode;
  questions: QuizQuestion[];
}

export type ConceptMasteryStatus = 'strong' | 'practice' | 'revisit';

export interface QuestionAttemptRecord {
  id: string;
  sessionId: string;
  questionId: string;
  questionText: string;
  conceptId: string;
  conceptLabel: string;
  selectedIndex: number;
  selectedAnswer: string;
  correctIndex: number;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
  timestamp: string;
  topicTitle: string;
  quizMode: QuizMode;
}

export interface QuizSessionSummary {
  id: string;
  topicTitle: string;
  quizMode: QuizMode;
  totalQuestions: number;
  correctCount: number;
  percentage: number;
  timestamp: string;
  conceptIds: string[];
}

export interface ConceptPerformance {
  conceptId: string;
  conceptLabel: string;
  totalAttempts: number;
  correctAttempts: number;
  incorrectAttempts: number;
  accuracy: number;
  status: ConceptMasteryStatus;
  isPreliminary: boolean;
  lastAttemptAt: string;
}

export interface LearningDnaSummary {
  overallScore: number;
  totalQuestionsAttempted: number;
  totalCorrect: number;
  isOverallPreliminary: boolean;
  recentTrendLabel: string;
  recentTrendDirection: 'improving' | 'declining' | 'steady' | 'insufficient';
  recentTrendDelta: number | null;
  strongConcepts: ConceptPerformance[];
  practiceConcepts: ConceptPerformance[];
  revisitConcepts: ConceptPerformance[];
  allConcepts: ConceptPerformance[];
}

export interface MistakeMemoryEntry extends QuestionAttemptRecord {
  incorrectCountForConcept: number;
}

export interface MistakeMemorySummary {
  frequentlyMissedConcepts: ConceptPerformance[];
  repeatedMistakes: MistakeMemoryEntry[];
  recentMistakes: MistakeMemoryEntry[];
  recommendedRevision: {
    conceptId: string;
    conceptLabel: string;
    reason: string;
    priority: 'high' | 'medium';
    prerequisiteNames: string[];
  }[];
}

export interface DependencyNode {
  id: string;
  label: string;
  isMainTopic: boolean;
  reason: string;
}

export interface DependencyEdge {
  from: string;
  to: string;
  reason?: string;
}

export interface DependencyMapResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  mainTopic: string;
  summary: string;
  isAiSuggested: boolean;
  nodes: DependencyNode[];
  edges: DependencyEdge[];
  learningOrder: string[];
  removedCycleCount: number;
  validationNote: string;
}

export interface ExplanationStep {
  stepNumber: number;
  title: string;
  description: string;
}

export interface TopicExplanationResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  topicTitle: string;
  overview: string;
  steps: ExplanationStep[];
  realLifeExamples: string[];
  keyPoints: string[];
  summary: string;
  supplementaryNote?: string;
}

export type DiagramType = 'flowchart' | 'mindmap';

export interface FlowchartNode {
  id: string;
  label: string;
  kind?: 'start' | 'process' | 'decision' | 'end';
}

export interface FlowchartEdge {
  from: string;
  to: string;
  label?: string;
}

export interface MindMapBranch {
  id: string;
  title: string;
  subtopics: string[];
}

export interface VisualLearningResponse {
  needsMoreInfo: boolean;
  clarificationMessage?: string;
  diagramType: DiagramType;
  title: string;
  summary: string;
  flowchart?: {
    nodes: FlowchartNode[];
    edges: FlowchartEdge[];
  };
  mindmap?: {
    centralTopic: string;
    branches: MindMapBranch[];
  };
  supplementaryNote?: string;
}
