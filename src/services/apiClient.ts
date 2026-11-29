import type {
  ApiErrorInfo,
  DependencyMapResponse,
  DiagramType,
  DocumentExtractionResponse,
  FlashcardsResponse,
  GeneratedNotesResponse,
  LearningProfile,
  QuizMode,
  QuizResponse,
  TopicExplanationResponse,
  VisualLearningResponse,
} from '../types/study';

export class ApiClientError extends Error {
  status: number;
  code?: string;
  limitType?: string;
  retryAfterSeconds?: number;

  constructor(
    message: string,
    status: number,
    extra?: { code?: string; limitType?: string; retryAfterSeconds?: number }
  ) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = extra?.code;
    this.limitType = extra?.limitType;
    this.retryAfterSeconds = extra?.retryAfterSeconds;
  }

  toErrorInfo(): ApiErrorInfo {
    return {
      message: this.message,
      code: this.code,
      limitType: this.limitType,
      retryAfterSeconds: this.retryAfterSeconds,
    };
  }
}

export function toApiErrorInfo(err: unknown, fallbackMessage: string): ApiErrorInfo {
  if (err instanceof ApiClientError) {
    return err.toErrorInfo();
  }
  if (err instanceof Error) {
    return { message: err.message || fallbackMessage };
  }
  return { message: fallbackMessage };
}

async function parseErrorAndThrow(response: Response): Promise<never> {
  let data: Record<string, unknown> = {};
  try {
    data = (await response.json()) as Record<string, unknown>;
  } catch {
    // Non-JSON response
  }

  const message =
    typeof data.error === 'string' && data.error.trim()
      ? data.error
      : `Request failed with status ${response.status}. Please try again.`;

  throw new ApiClientError(message, response.status, {
    code: typeof data.code === 'string' ? data.code : undefined,
    limitType: typeof data.limitType === 'string' ? data.limitType : undefined,
    retryAfterSeconds:
      typeof data.retryAfterSeconds === 'number' && Number.isFinite(data.retryAfterSeconds)
        ? data.retryAfterSeconds
        : undefined,
  });
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    await parseErrorAndThrow(response);
  }

  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<{
  status: string;
  aiReady: boolean;
  maxUploadSizeMb: number;
  supportedExtensions: string[];
}> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    await parseErrorAndThrow(response);
  }
  return (await response.json()) as {
    status: string;
    aiReady: boolean;
    maxUploadSizeMb: number;
    supportedExtensions: string[];
  };
}

export async function uploadDocumentForExtraction(
  file: File
): Promise<DocumentExtractionResponse> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await fetch('/api/upload/extract', {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    await parseErrorAndThrow(response);
  }

  return (await response.json()) as DocumentExtractionResponse;
}

export function fetchGeneratedNotes(params: {
  topic: string;
  profile: LearningProfile;
}): Promise<GeneratedNotesResponse> {
  return postJson<GeneratedNotesResponse>('/api/ai/notes', params);
}

export function fetchFlashcards(params: {
  notes: string;
  topicTitle?: string;
  profile: LearningProfile;
}): Promise<FlashcardsResponse> {
  return postJson<FlashcardsResponse>('/api/ai/flashcards', params);
}

export function fetchQuiz(params: {
  notes: string;
  topicTitle?: string;
  questionCount: 5 | 10;
  focusConcepts?: string[];
  quizMode?: QuizMode;
  profile: LearningProfile;
}): Promise<QuizResponse> {
  return postJson<QuizResponse>('/api/ai/quiz', params);
}

export function fetchDependencyMap(params: {
  topic?: string;
  notes?: string;
  weakConcepts?: string[];
  profile: LearningProfile;
}): Promise<DependencyMapResponse> {
  return postJson<DependencyMapResponse>('/api/ai/dependency-map', params);
}

export function fetchTopicExplanation(params: {
  topic: string;
  notes?: string;
  simplifyMore?: boolean;
  profile: LearningProfile;
}): Promise<TopicExplanationResponse> {
  return postJson<TopicExplanationResponse>('/api/ai/explain', params);
}

export function fetchVisualDiagram(params: {
  diagramType: DiagramType;
  topic?: string;
  notes?: string;
  profile: LearningProfile;
}): Promise<VisualLearningResponse> {
  return postJson<VisualLearningResponse>('/api/ai/visual', params);
}
