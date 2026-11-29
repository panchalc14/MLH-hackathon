import { GoogleGenAI, ThinkingLevel, Type } from "@google/genai";
import type {
  DependencyEdge,
  DependencyMapResponse,
  DependencyNode,
  DiagramType,
  EducationLevel,
  ExamType,
  FlashcardsResponse,
  GeneratedNotesResponse,
  LearningProfile,
  PreferredLanguage,
  QuizMode,
  QuizResponse,
  Subject,
  TopicExplanationResponse,
  VisualLearningResponse,
} from "../src/types/study.ts";

const GEMINI_MODEL = "gemini-4-hydrogen";
const API_KEY_PLACEHOLDERS = new Set([
  "your_api_key_here",
  "my_gemini_api_key",
]);

export function isGeminiApiKeyConfigured(): boolean {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  return Boolean(apiKey && !API_KEY_PLACEHOLDERS.has(apiKey.toLowerCase()));
}

function getAIClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!isGeminiApiKeyConfigured() || !apiKey) {
    const err = new Error(
      "Gemini API key is not configured on the server. Add your key to GEMINI_API_KEY in the root .env file.",
    ) as Error & { statusCode?: number; code?: string };
    err.statusCode = 500;
    err.code = "MISSING_API_KEY";
    throw err;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function getProfileInstruction(profile: LearningProfile): string {
  const languageRules: Record<PreferredLanguage, string> = {
    English:
      "Write ALL generated content (titles, questions, answers, options, explanations, summaries, diagram node labels) in clear, natural English.",
    Hindi:
      "Write ALL generated content (titles, questions, answers, options, explanations, summaries, diagram node labels) in clear Hindi using Devanagari script (हिंदी). Keep standard scientific/technical terms in brackets alongside Hindi if helpful for accuracy.",
    Hinglish:
      'Write ALL generated content (titles, questions, answers, options, explanations, summaries, diagram node labels) in natural Hinglish (Hindi + English mixed naturally, written strictly in Roman script — do NOT use Devanagari script). Example tone: "Photosynthesis ek process hai jisme plants sunlight ki help se apna food banate hain."',
  };

  let levelTone = "";
  const level = profile.educationLevel;
  if (["Class 1", "Class 2", "Class 3", "Class 4", "Class 5"].includes(level)) {
    levelTone = `The learner is in ${level}. Use very simple everyday words, short sentences, encouraging tone, and relatable daily-life examples (like home, school, nature, food, games). Avoid heavy jargon.`;
  } else if (["Class 6", "Class 7", "Class 8"].includes(level)) {
    levelTone = `The learner is in ${level}. Use clear middle-school level language, intuitive explanations, and concrete examples.`;
  } else if (["Class 9", "Class 10", "Class 11", "Class 12"].includes(level)) {
    levelTone = `The learner is in ${level} preparing for ${profile.examType}. Use accurate school/board-level terminology, crisp definitions, and exam-relevant clarity.`;
  } else {
    levelTone = `The learner is at ${level} level preparing for ${profile.examType}. Use precise academic/conceptual terminology, structured reasoning, and exam-appropriate rigor.`;
  }

  let examTuning = "";
  switch (profile.examType) {
    case "UPSC":
      examTuning =
        "Focus on conceptual depth, cause-effect linkages, analytical nuance, and civil-services exam perspective.";
      break;
    case "NEET":
    case "JEE":
      examTuning =
        "Emphasize conceptual precision, mechanisms, key laws/formulas, edge cases, and competitive entrance exam application.";
      break;
    case "SSC":
      examTuning =
        "Emphasize crisp factual clarity, key terms, dates/rules, and quick-recall accuracy.";
      break;
    default:
      examTuning = `Align style and difficulty with ${profile.examType}.`;
  }

  return `
STUDENT LEARNING PROFILE:
- Education Level: ${profile.educationLevel}
- Exam Type: ${profile.examType}
- Subject: ${profile.subject}
- Preferred Language: ${profile.preferredLanguage}

ADAPTATION RULES:
1. ${levelTone}
2. ${examTuning}
3. ${languageRules[profile.preferredLanguage]}
4. GROUNDING & ACCURACY: Use the student's pasted notes as the PRIMARY source of truth. Do NOT invent facts or claim something came from the notes when it is not present in the notes. If brief supplementary context is genuinely needed to make a concept clear, explicitly mark it as supplementary and never mix it up as part of the source notes.
5. INSUFFICIENT INPUT CHECK: If the pasted notes (or topic) are too short, vague, gibberish, or lack enough meaningful information to create accurate study material, set "needsMoreInfo": true and write a friendly, helpful "clarificationMessage" in ${profile.preferredLanguage} asking the student to paste a bit more detail. Do NOT fabricate study content from empty or nonsensical text.
`.trim();
}

export interface GeminiErrorDetails {
  status: number;
  code: string;
  message: string;
  limitType?: string;
  retryAfterSeconds?: number;
  isHardQuota: boolean;
}

function parseRetryDelaySeconds(rawDelay: unknown): number | undefined {
  if (typeof rawDelay !== "string") return undefined;
  const match = /^(\d+(?:\.\d+)?)s$/i.exec(rawDelay.trim());
  if (!match) return undefined;
  const secs = Math.ceil(Number(match[1]));
  return Number.isFinite(secs) && secs > 0 ? secs : undefined;
}

function formatQuotaMetricLabel(
  metric: string,
  quotaId?: string,
): string | undefined {
  const combined = `${metric} ${quotaId || ""}`.toLowerCase();
  if (!combined.trim()) return undefined;
  if (combined.includes("perday") || combined.includes("daily")) {
    return "Daily project quota";
  }
  if (
    combined.includes("tokensperminute") ||
    combined.includes("tpm") ||
    combined.includes("input_token")
  ) {
    return "Tokens per minute (TPM)";
  }
  if (
    combined.includes("requestsperminute") ||
    combined.includes("rpm") ||
    combined.includes("perminute")
  ) {
    return "Requests per minute (RPM)";
  }
  if (combined.includes("concurrent")) {
    return "Concurrent requests limit";
  }
  return metric || quotaId;
}

export function parseGeminiErrorDetails(error: unknown): GeminiErrorDetails {
  const errObj = error as {
    statusCode?: number;
    status?: number;
    code?: string;
    message?: string;
  };
  const rawMessage =
    errObj?.message ||
    "An unexpected error occurred while contacting Gemini AI.";
  const statusFromErr = errObj?.statusCode || errObj?.status;

  if (errObj?.code === "MISSING_API_KEY") {
    return {
      status: 500,
      code: "MISSING_API_KEY",
      message: rawMessage,
      isHardQuota: false,
    };
  }

  let apiPayload: {
    error?: {
      code?: number;
      status?: string;
      message?: string;
      details?: Array<Record<string, unknown>>;
    };
  } | null = null;

  try {
    const trimmed = rawMessage.trim();
    const braceIdx = trimmed.indexOf("{");
    if (braceIdx !== -1) {
      apiPayload = JSON.parse(trimmed.slice(braceIdx));
    }
  } catch {
    // Message is plain text
  }

  const innerMsg = apiPayload?.error?.message || rawMessage;
  const innerStatus = apiPayload?.error?.status || "";
  const innerCode = apiPayload?.error?.code || statusFromErr;
  const details = Array.isArray(apiPayload?.error?.details)
    ? apiPayload!.error!.details
    : [];

  if (
    innerMsg.includes("API_KEY_INVALID") ||
    innerStatus === "PERMISSION_DENIED" ||
    innerCode === 403
  ) {
    return {
      status: 403,
      code: "API_KEY_INVALID",
      message:
        "Your Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in the root .env file.",
      isHardQuota: false,
    };
  }

  if (
    innerStatus === "RESOURCE_EXHAUSTED" ||
    innerCode === 429 ||
    rawMessage.includes("429")
  ) {
    let retryAfterSeconds: number | undefined;
    let limitType: string | undefined;
    let isHardQuota = false;

    for (const detail of details) {
      const typeStr = String(detail["@type"] || "");
      if (typeStr.includes("RetryInfo")) {
        const parsedDelay = parseRetryDelaySeconds(detail["retryDelay"]);
        if (parsedDelay !== undefined) {
          retryAfterSeconds = parsedDelay;
        }
      }
      if (
        typeStr.includes("QuotaFailure") &&
        Array.isArray(detail["violations"])
      ) {
        const firstViolation = detail["violations"][0] as
          | Record<string, unknown>
          | undefined;
        if (firstViolation) {
          const metric = String(firstViolation["quotaMetric"] || "");
          const quotaId = String(firstViolation["quotaId"] || "");
          limitType = formatQuotaMetricLabel(metric, quotaId);
          const lower =
            `${metric} ${quotaId} ${String(firstViolation["description"] || "")}`.toLowerCase();
          if (
            lower.includes("perday") ||
            lower.includes("daily") ||
            lower.includes("limit: 0")
          ) {
            isHardQuota = true;
          }
        }
      }
    }

    if (retryAfterSeconds === undefined) {
      const textDelayMatch = /retry in\s+(\d+(?:\.\d+)?)s/i.exec(innerMsg);
      if (textDelayMatch) {
        retryAfterSeconds = Math.ceil(Number(textDelayMatch[1]));
      }
    }

    if (!limitType) {
      const lowerMsg = innerMsg.toLowerCase();
      if (
        lowerMsg.includes("per day") ||
        lowerMsg.includes("daily") ||
        lowerMsg.includes("limit: 0")
      ) {
        limitType = "Daily / project quota";
        isHardQuota = true;
      } else if (lowerMsg.includes("token")) {
        limitType = "Tokens per minute (TPM)";
      } else if (lowerMsg.includes("minute") || lowerMsg.includes("rate")) {
        limitType = "Requests per minute (RPM)";
      }
    }

    if (innerMsg.toLowerCase().includes("limit: 0")) {
      isHardQuota = true;
    }

    let friendlyMessage = isHardQuota
      ? "The Gemini API project quota is currently unavailable or exhausted."
      : "You have reached the Gemini API request limit.";

    if (retryAfterSeconds !== undefined) {
      let waitLabel: string;
      if (retryAfterSeconds >= 3600) {
        const hours = Math.round(retryAfterSeconds / 3600);
        waitLabel = `about ${hours} hour${hours === 1 ? "" : "s"}`;
      } else if (retryAfterSeconds >= 120) {
        const mins = Math.ceil(retryAfterSeconds / 60);
        waitLabel = `about ${mins} minute${mins === 1 ? "" : "s"}`;
      } else {
        waitLabel = `${retryAfterSeconds} second${retryAfterSeconds === 1 ? "" : "s"}`;
      }
      friendlyMessage += ` Please wait ${waitLabel} before trying again.`;
    } else if (!isHardQuota) {
      friendlyMessage +=
        " Please wait a moment before sending another request.";
    } else {
      friendlyMessage +=
        " Please check your Gemini API quota and billing settings in Google AI Studio.";
    }

    return {
      status: 429,
      code: isHardQuota ? "QUOTA_EXHAUSTED" : "RATE_LIMITED",
      message: friendlyMessage,
      limitType,
      retryAfterSeconds,
      isHardQuota,
    };
  }

  if (innerStatus === "NOT_FOUND" || innerCode === 404) {
    return {
      status: 502,
      code: "MODEL_NOT_FOUND",
      message:
        "The configured AI model is currently unavailable for this request.",
      isHardQuota: false,
    };
  }

  if (rawMessage.includes("JSON") || rawMessage.includes("empty response")) {
    return {
      status: 502,
      code: "MALFORMED_AI_RESPONSE",
      message:
        "The AI response could not be formatted cleanly. Please try again.",
      isHardQuota: false,
    };
  }

  return {
    status: 500,
    code: "AI_GENERATION_FAILED",
    message: "Could not generate study material right now. Please try again.",
    isHardQuota: false,
  };
}

async function generateWithRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 1,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: unknown) {
      lastError = error;
      const details = parseGeminiErrorDetails(error);

      // Never retry when project/daily quota is exhausted or API specifies a wait > 2s
      if (details.isHardQuota) {
        break;
      }
      if (details.status === 429) {
        if (
          details.retryAfterSeconds !== undefined &&
          details.retryAfterSeconds > 2
        ) {
          break;
        }
        if (attempt >= maxRetries) {
          break;
        }
        const waitMs = details.retryAfterSeconds
          ? details.retryAfterSeconds * 1000
          : 1200;
        await new Promise((resolve) => setTimeout(resolve, waitMs));
        continue;
      }

      const msg = error instanceof Error ? error.message : String(error);
      const isTransientServiceErr =
        msg.includes("503") ||
        msg.includes("500") ||
        msg.includes("UNAVAILABLE") ||
        msg.includes("ECONNRESET") ||
        msg.includes("fetch failed");

      if (!isTransientServiceErr || attempt >= maxRetries) {
        break;
      }

      await new Promise((resolve) =>
        setTimeout(resolve, 600 * Math.pow(2, attempt)),
      );
    }
  }
  throw lastError;
}

function parseJsonSafe<T>(raw: string | undefined, fallbackMsg: string): T {
  if (!raw || !raw.trim()) {
    throw new Error(fallbackMsg);
  }
  const cleaned = raw
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  return JSON.parse(cleaned) as T;
}

export async function generateFlashcards(params: {
  notes: string;
  topicTitle?: string;
  profile: LearningProfile;
}): Promise<FlashcardsResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);

  const prompt = `
${profilePrompt}

TASK: Generate study flashcards strictly from the student's notes below.
- Generate between 4 and 10 flashcards depending on the length and richness of the notes (fewer for short notes, up to 10 for rich notes).
- Each flashcard must have a clear question on the front, a concise accurate answer on the back, and a short helpful explanation.
- Set sourceStatus to "from_notes" if the card is directly grounded in the pasted notes, or "supplementary" if it adds helpful clarifying context.
- Also extract 3 to 5 concise study topic names found in the notes into "suggestedTopics" so the student can explore them further.

${params.topicTitle ? `Topic Title: ${params.topicTitle}\n` : ""}
STUDENT NOTES:
"""
${params.notes}
"""
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, a careful, student-friendly tutor. Return strictly valid JSON matching the schema.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            topicSummary: { type: Type.STRING },
            suggestedTopics: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            supplementaryNote: { type: Type.STRING },
            cards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  question: { type: Type.STRING },
                  answer: { type: Type.STRING },
                  explanation: { type: Type.STRING },
                  sourceStatus: {
                    type: Type.STRING,
                    enum: ["from_notes", "supplementary"],
                  },
                },
                required: [
                  "id",
                  "question",
                  "answer",
                  "explanation",
                  "sourceStatus",
                ],
              },
            },
          },
          required: ["needsMoreInfo", "cards"],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<FlashcardsResponse>(
    response.text,
    "The AI returned an empty response while generating flashcards.",
  );

  if (!Array.isArray(parsed.cards)) {
    parsed.cards = [];
  }
  parsed.cards = parsed.cards
    .filter((c) => c && c.question?.trim() && c.answer?.trim())
    .map((c, idx) => ({
      id: c.id || `fc-${idx + 1}`,
      question: c.question.trim(),
      answer: c.answer.trim(),
      explanation: (c.explanation || "").trim(),
      sourceStatus:
        c.sourceStatus === "supplementary" ? "supplementary" : "from_notes",
    }));

  if (!parsed.needsMoreInfo && parsed.cards.length === 0) {
    return {
      needsMoreInfo: true,
      clarificationMessage:
        parsed.clarificationMessage ||
        "Your notes look a little brief. Please add a few more sentences or key facts so I can build accurate flashcards.",
      cards: [],
    };
  }

  return parsed;
}

function toConceptSlug(label: string, fallbackIndex: number): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return slug || `concept-${fallbackIndex + 1}`;
}

export async function generateQuiz(params: {
  notes: string;
  topicTitle?: string;
  questionCount: 5 | 10;
  focusConcepts?: string[];
  quizMode?: QuizMode;
  profile: LearningProfile;
}): Promise<QuizResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);
  const quizMode: QuizMode = params.quizMode ?? "standard";
  const focusList = (params.focusConcepts ?? [])
    .map((c) => c.trim())
    .filter(Boolean)
    .slice(0, 8);

  let modeInstruction = "";
  if (quizMode === "targeted" && focusList.length > 0) {
    modeInstruction = `\nTARGETED GAP PRACTICE: Focus the questions primarily on these concepts where the student needs practice: ${focusList.join(", ")}. Include clear step-by-step explanations.`;
  } else if (quizMode === "reassessment") {
    modeInstruction = `\nFRESH REASSESSMENT MODE: Create a fresh set of questions testing genuine understanding (not rote wording),${
      focusList.length > 0
        ? ` including coverage of: ${focusList.join(", ")},`
        : ""
    } so the student can measure improvement.`;
  }

  const prompt = `
${profilePrompt}

TASK: Generate a multiple-choice practice quiz of EXACTLY ${params.questionCount} questions based primarily on the student's notes below.${modeInstruction}
- Every question MUST have a short concept tag:
  - "conceptLabel": a concise 2-5 word concept name in ${params.profile.preferredLanguage} (e.g., "Stomata & Gas Exchange" or "Second Normal Form").
  - "conceptId": a short lowercase hyphenated slug matching the concept (e.g., "stomata-gas-exchange" or "second-normal-form"). Reuse the exact same conceptId/conceptLabel if two questions test the same concept.
- Every question MUST have exactly 4 distinct options.
- "correctIndex" MUST be an integer from 0 to 3 pointing to the single best answer.
- Provide a clear, concise "explanation" for why the correct answer is right (and why it matches the notes).
- Never reveal the answer inside the question text itself.
- If the notes are way too short or unclear to generate ${params.questionCount} meaningful non-repetitive questions without inventing unrelated facts, set "needsMoreInfo": true and provide a helpful "clarificationMessage" explaining what additional notes are needed.

${params.topicTitle ? `Topic Title: ${params.topicTitle}\n` : ""}
STUDENT NOTES:
"""
${params.notes}
"""
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, creating fair, concept-tagged multiple-choice practice questions grounded in the provided notes.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            quizTitle: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  conceptId: { type: Type.STRING },
                  conceptLabel: { type: Type.STRING },
                  question: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  explanation: { type: Type.STRING },
                  sourceStatus: {
                    type: Type.STRING,
                    enum: ["from_notes", "supplementary"],
                  },
                },
                required: [
                  "id",
                  "conceptId",
                  "conceptLabel",
                  "question",
                  "options",
                  "correctIndex",
                  "explanation",
                  "sourceStatus",
                ],
              },
            },
          },
          required: ["needsMoreInfo", "questions"],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<QuizResponse>(
    response.text,
    "The AI returned an empty response while generating the quiz.",
  );

  if (!Array.isArray(parsed.questions)) {
    parsed.questions = [];
  }

  parsed.questions = parsed.questions
    .filter(
      (q) =>
        q &&
        q.question?.trim() &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3,
    )
    .slice(0, params.questionCount)
    .map((q, idx) => {
      const label =
        String(q.conceptLabel || "").trim() ||
        params.topicTitle?.trim() ||
        `Concept ${idx + 1}`;
      const cid = toConceptSlug(String(q.conceptId || label), idx);
      return {
        id: q.id || `q-${idx + 1}`,
        conceptId: cid,
        conceptLabel: label,
        question: q.question.trim(),
        options: [
          String(q.options[0]).trim(),
          String(q.options[1]).trim(),
          String(q.options[2]).trim(),
          String(q.options[3]).trim(),
        ],
        correctIndex: q.correctIndex,
        explanation: (q.explanation || "").trim(),
        sourceStatus:
          q.sourceStatus === "supplementary" ? "supplementary" : "from_notes",
      };
    });

  if (!parsed.needsMoreInfo && parsed.questions.length === 0) {
    return {
      needsMoreInfo: true,
      clarificationMessage:
        parsed.clarificationMessage ||
        "Please provide slightly more detailed notes so I can generate accurate multiple-choice questions.",
      quizMode,
      questions: [],
    };
  }

  return {
    ...parsed,
    quizMode,
  };
}

export async function explainTopic(params: {
  topic: string;
  notes?: string;
  simplifyMore?: boolean;
  profile: LearningProfile;
}): Promise<TopicExplanationResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);

  const simplifyInstruction = params.simplifyMore
    ? 'IMPORTANT: The student clicked "Explain Again More Simply". Break the explanation down into even simpler, bite-sized words, shorter sentences, and crystal-clear everyday analogies that anyone can immediately grasp.'
    : "Make the explanation well-structured, clear, and tailored to the student profile.";

  const notesContext = params.notes?.trim()
    ? `PRIMARY SOURCE NOTES (use these as the primary source whenever relevant to the topic; clearly note in "supplementaryNote" if any extra background details are added beyond these notes):\n"""\n${params.notes.trim()}\n"""`
    : 'No background notes were provided; explain the requested topic accurately according to the student profile, and mention in "supplementaryNote" that this explanation is general curriculum guidance since no notes were attached.';

  const prompt = `
${profilePrompt}

TASK: Explain the topic "${params.topic}" to the student.
${simplifyInstruction}

Requirements:
- Overview: Simple, clear introduction tailored to ${params.profile.educationLevel}.
- Steps: Break difficult ideas into 3 to 6 easy, numbered steps.
- Real-life examples: 2 to 3 relatable real-life examples.
- Key points: 3 to 5 essential points to remember for exams/revision.
- Summary: A brief 2-3 sentence takeaway at the end.
- If the topic text is completely unclear or nonsensical, set "needsMoreInfo": true and ask politely in "clarificationMessage".

${notesContext}
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, a patient teacher who explains concepts clearly without inventing facts from student notes.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            topicTitle: { type: Type.STRING },
            overview: { type: Type.STRING },
            steps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  stepNumber: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
                required: ["stepNumber", "title", "description"],
              },
            },
            realLifeExamples: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            keyPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            summary: { type: Type.STRING },
            supplementaryNote: { type: Type.STRING },
          },
          required: [
            "needsMoreInfo",
            "topicTitle",
            "overview",
            "steps",
            "realLifeExamples",
            "keyPoints",
            "summary",
          ],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<TopicExplanationResponse>(
    response.text,
    "The AI returned an empty response while explaining the topic.",
  );

  return {
    needsMoreInfo: Boolean(parsed.needsMoreInfo),
    clarificationMessage: parsed.clarificationMessage,
    topicTitle: parsed.topicTitle || params.topic,
    overview: parsed.overview || "",
    steps: Array.isArray(parsed.steps) ? parsed.steps : [],
    realLifeExamples: Array.isArray(parsed.realLifeExamples)
      ? parsed.realLifeExamples
      : [],
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints : [],
    summary: parsed.summary || "",
    supplementaryNote: parsed.supplementaryNote,
  };
}

export async function generateVisualDiagram(params: {
  diagramType: DiagramType;
  topic?: string;
  notes?: string;
  profile: LearningProfile;
}): Promise<VisualLearningResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);

  const isFlowchart = params.diagramType === "flowchart";

  const typeInstructions = isFlowchart
    ? `
Create a clean, step-by-step FLOWCHART showing the process or sequence clearly.
- Keep it clean and readable: 5 to 9 nodes total.
- Each node needs a short, crisp "id" using only letters and numbers (like "n1", "n2", "n3") and a concise readable "label" (max 6-8 words per node) in ${params.profile.preferredLanguage}.
- Provide "kind" for each node ("start", "process", "decision", or "end").
- Provide directed "edges" connecting the node IDs ("from", "to", and optional short "label" like "Yes"/"No" for decision branches).
- Populate the "flowchart" object and omit "mindmap".
`
    : `
Create a clean, readable MIND MAP showing the main concept at the center and related concepts branching out.
- Set "centralTopic" (short, 2-5 words) in ${params.profile.preferredLanguage}.
- Create 3 to 6 main "branches", each with a short "id", a concise "title" (2-5 words), and 2 to 4 short "subtopics" (2-6 words each) in ${params.profile.preferredLanguage}.
- Keep labels concise so the diagram stays uncluttered and easy to read.
- Populate the "mindmap" object and omit "flowchart".
`;

  const sourceBlock = [
    params.topic?.trim() ? `Selected Topic: ${params.topic.trim()}` : "",
    params.notes?.trim()
      ? `Student Notes:\n"""\n${params.notes.trim()}\n"""`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const prompt = `
${profilePrompt}

TASK: Convert the provided notes/topic into a clean, easy-to-understand ${
    isFlowchart ? "Flowchart" : "Mind Map"
  } for visual learning.
${typeInstructions}

${sourceBlock}
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, designing clear, uncluttered educational diagrams strictly grounded in the provided notes and topic.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            diagramType: { type: Type.STRING, enum: ["flowchart", "mindmap"] },
            title: { type: Type.STRING },
            summary: { type: Type.STRING },
            supplementaryNote: { type: Type.STRING },
            flowchart: {
              type: Type.OBJECT,
              properties: {
                nodes: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      label: { type: Type.STRING },
                      kind: {
                        type: Type.STRING,
                        enum: ["start", "process", "decision", "end"],
                      },
                    },
                    required: ["id", "label"],
                  },
                },
                edges: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      from: { type: Type.STRING },
                      to: { type: Type.STRING },
                      label: { type: Type.STRING },
                    },
                    required: ["from", "to"],
                  },
                },
              },
              required: ["nodes", "edges"],
            },
            mindmap: {
              type: Type.OBJECT,
              properties: {
                centralTopic: { type: Type.STRING },
                branches: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      id: { type: Type.STRING },
                      title: { type: Type.STRING },
                      subtopics: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                    },
                    required: ["id", "title", "subtopics"],
                  },
                },
              },
              required: ["centralTopic", "branches"],
            },
          },
          required: ["needsMoreInfo", "diagramType", "title", "summary"],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<VisualLearningResponse>(
    response.text,
    "The AI returned an empty response while generating the visual diagram.",
  );

  parsed.diagramType = params.diagramType;
  return parsed;
}

function formatGeneratedNotesText(
  data: Omit<GeneratedNotesResponse, "formattedText">,
): string {
  const sections: string[] = [];
  if (data.topicTitle) {
    sections.push(data.topicTitle);
  }
  if (data.introduction) {
    sections.push(`1. Introduction\n${data.introduction}`);
  }
  if (data.importantDefinitions.length > 0) {
    const defs = data.importantDefinitions
      .map((d) => `- ${d.term}: ${d.definition}`)
      .join("\n");
    sections.push(`2. Important Definitions\n${defs}`);
  }
  if (data.conceptExplanation) {
    sections.push(`3. Concept Explanation\n${data.conceptExplanation}`);
  }
  if (data.keyPoints.length > 0) {
    const pts = data.keyPoints.map((p) => `- ${p}`).join("\n");
    sections.push(`4. Key Points\n${pts}`);
  }
  if (data.examples.length > 0) {
    const exs = data.examples.map((e) => `- ${e}`).join("\n");
    sections.push(`5. Examples\n${exs}`);
  }
  if (data.summary) {
    sections.push(`6. Summary\n${data.summary}`);
  }
  if (data.importantQuestions.length > 0) {
    const qs = data.importantQuestions
      .map((q, idx) => `${idx + 1}. ${q}`)
      .join("\n");
    sections.push(`7. Important Questions\n${qs}`);
  }
  if (data.accuracyNote) {
    sections.push(`Accuracy & Source Note\n${data.accuracyNote}`);
  }
  return sections.join("\n\n").trim();
}

export async function generateStudyNotes(params: {
  topic: string;
  profile: LearningProfile;
}): Promise<GeneratedNotesResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);

  const prompt = `
${profilePrompt}

TASK: Generate comprehensive, well-structured study notes for the topic "${params.topic}" based strictly on your established curriculum knowledge for ${params.profile.educationLevel} (${params.profile.subject}, ${params.profile.examType}).

REQUIRED STRUCTURE (fill every section clearly in ${params.profile.preferredLanguage}):
1. Introduction: Clear, level-appropriate introduction to the topic.
2. Important definitions: 3 to 6 key terms and concise definitions.
3. Concept explanation: Clear, thorough explanation broken into digestible paragraphs tailored to ${params.profile.educationLevel}.
4. Key points: 4 to 7 essential bullet points for revision.
5. Examples: 2 to 4 concrete, relatable examples.
6. Summary: Concise 2-4 sentence wrap-up.
7. Important questions: 3 to 5 practice/exam questions students should prepare for.

ACCURACY & HONESTY RULES:
- Do NOT invent facts, statistics, fake numbers, or fabricated references/citations.
- Only include established, verifiable curriculum concepts.
- In "accuracyNote", clearly distinguish established curriculum facts from any uncertain, debated, or supplementary context (and note if anything depends on specific syllabus textbooks).
- If "${params.topic}" is completely vague, gibberish, or not a recognizable study topic, set "needsMoreInfo": true, write a helpful "clarificationMessage" in ${params.profile.preferredLanguage}, set string fields ("introduction", "conceptExplanation", "summary", "accuracyNote") to "" and array fields to [].
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, an accurate educator creating structured study notes without inventing facts, statistics, or references. Return valid JSON matching the schema and populate every required section whenever needsMoreInfo is false.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            topicTitle: { type: Type.STRING },
            introduction: { type: Type.STRING },
            importantDefinitions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  term: { type: Type.STRING },
                  definition: { type: Type.STRING },
                },
                required: ["term", "definition"],
              },
            },
            conceptExplanation: { type: Type.STRING },
            keyPoints: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            examples: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            summary: { type: Type.STRING },
            importantQuestions: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            accuracyNote: { type: Type.STRING },
          },
          required: [
            "needsMoreInfo",
            "topicTitle",
            "introduction",
            "importantDefinitions",
            "conceptExplanation",
            "keyPoints",
            "examples",
            "summary",
            "importantQuestions",
            "accuracyNote",
          ],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<Omit<GeneratedNotesResponse, "formattedText">>(
    response.text,
    "The AI returned an empty response while generating study notes.",
  );

  const normalized: Omit<GeneratedNotesResponse, "formattedText"> = {
    needsMoreInfo: Boolean(parsed.needsMoreInfo),
    clarificationMessage:
      typeof parsed.clarificationMessage === "string"
        ? parsed.clarificationMessage.trim()
        : undefined,
    topicTitle:
      String(parsed.topicTitle ?? params.topic).trim() || params.topic,
    introduction: String(parsed.introduction ?? "").trim(),
    importantDefinitions: Array.isArray(parsed.importantDefinitions)
      ? parsed.importantDefinitions
          .filter((d) => d && d.term != null && d.definition != null)
          .map((d) => ({
            term: String(d.term).trim(),
            definition: String(d.definition).trim(),
          }))
          .filter((d) => d.term.length > 0 && d.definition.length > 0)
      : [],
    conceptExplanation: String(parsed.conceptExplanation ?? "").trim(),
    keyPoints: Array.isArray(parsed.keyPoints)
      ? parsed.keyPoints.map((p) => String(p ?? "").trim()).filter(Boolean)
      : [],
    examples: Array.isArray(parsed.examples)
      ? parsed.examples.map((e) => String(e ?? "").trim()).filter(Boolean)
      : [],
    summary: String(parsed.summary ?? "").trim(),
    importantQuestions: Array.isArray(parsed.importantQuestions)
      ? parsed.importantQuestions
          .map((q) => String(q ?? "").trim())
          .filter(Boolean)
      : [],
    accuracyNote: String(parsed.accuracyNote ?? "").trim(),
  };

  if (
    !normalized.needsMoreInfo &&
    !normalized.introduction &&
    !normalized.conceptExplanation
  ) {
    return {
      ...normalized,
      needsMoreInfo: true,
      clarificationMessage:
        normalized.clarificationMessage ||
        "Could not generate structured notes for that input. Please enter a clearer study topic.",
      formattedText: "",
    };
  }

  return {
    ...normalized,
    formattedText: normalized.needsMoreInfo
      ? ""
      : formatGeneratedNotesText(normalized),
  };
}

function validateAndOrderDependencyGraphServer(
  rawNodes: DependencyNode[],
  rawEdges: DependencyEdge[],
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
    if (!n || !String(n.label ?? "").trim()) continue;
    const cleanId =
      String(n.id || `c${i + 1}`)
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 32) || `c${i + 1}`;
    if (seenIds.has(cleanId)) continue;
    seenIds.add(cleanId);
    nodes.push({
      id: cleanId,
      label: String(n.label).trim().slice(0, 72),
      isMainTopic: Boolean(n.isMainTopic),
      reason: String(n.reason ?? "").trim(),
    });
  }

  const nodeIds = new Set(nodes.map((n) => n.id));
  const candidateEdges: DependencyEdge[] = [];
  const edgeKeys = new Set<string>();

  for (const edge of rawEdges) {
    if (!edge || !edge.from || !edge.to) continue;
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) continue;
    if (edge.from === edge.to) continue;
    const key = `${edge.from}->${edge.to}`;
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    candidateEdges.push({
      from: edge.from,
      to: edge.to,
      reason: edge.reason ? String(edge.reason).trim() : undefined,
    });
  }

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
    if (hasPath(edge.to, edge.from)) {
      removedCycleCount += 1;
      continue;
    }
    acyclicEdges.push(edge);
    adj.get(edge.from)?.push(edge.to);
  }

  const inDegree = new Map<string, number>();
  for (const n of nodes) inDegree.set(n.id, 0);
  for (const e of acyclicEdges) {
    inDegree.set(e.to, (inDegree.get(e.to) ?? 0) + 1);
  }

  const queue: string[] = nodes
    .filter((n) => (inDegree.get(n.id) ?? 0) === 0)
    .map((n) => n.id);
  const learningOrder: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    learningOrder.push(curr);
    for (const nxt of adj.get(curr) ?? []) {
      const nextDeg = (inDegree.get(nxt) ?? 0) - 1;
      inDegree.set(nxt, nextDeg);
      if (nextDeg === 0) queue.push(nxt);
    }
  }

  for (const n of nodes) {
    if (!learningOrder.includes(n.id)) learningOrder.push(n.id);
  }

  const validationNote =
    removedCycleCount > 0
      ? `Validated acyclic prerequisite graph (${removedCycleCount} circular link${removedCycleCount === 1 ? "" : "s"} removed). AI-suggested prerequisites—verify against your syllabus.`
      : "Validated acyclic prerequisite graph. AI-suggested prerequisites—verify against your syllabus.";

  return {
    nodes,
    edges: acyclicEdges,
    learningOrder,
    removedCycleCount,
    validationNote,
  };
}

export async function generateDependencyMap(params: {
  topic?: string;
  notes?: string;
  weakConcepts?: string[];
  profile: LearningProfile;
}): Promise<DependencyMapResponse> {
  const ai = getAIClient();
  const profilePrompt = getProfileInstruction(params.profile);
  const weakList = (params.weakConcepts ?? [])
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 8);

  const contextParts = [
    params.topic?.trim() ? `Main Topic: ${params.topic.trim()}` : "",
    weakList.length > 0
      ? `Student Weak/Tested Concepts to include if relevant: ${weakList.join(", ")}`
      : "",
    params.notes?.trim()
      ? `Student Study Material:\n"""\n${params.notes.trim().slice(0, 12000)}\n"""`
      : "",
  ]
    .filter(Boolean)
    .join("\n\n");

  const prompt = `
${profilePrompt}

TASK: Build a prerequisite Knowledge Dependency Map showing the suggested learning order from foundational prerequisites up to the main topic.
Example for Derivatives: Functions -> Limits -> Continuity -> Derivatives.

REQUIREMENTS:
- Include 4 to 8 concise concept nodes total (each with a short alphanumeric id like "n1", "n2", a 2-5 word "label" in ${params.profile.preferredLanguage}, "isMainTopic": boolean, and a 1-sentence "reason" why it helps).
- Mark the target/final concept(s) as "isMainTopic": true and prerequisite concepts as "isMainTopic": false.
- Provide directed "edges" where "from" is a prerequisite that MUST be learned BEFORE "to".
- Ensure the graph is strictly acyclic (a directed acyclic graph with NO loops/cycles).
- Keep labels clear and aligned with ${params.profile.educationLevel} (${params.profile.subject}).
- If the topic/notes are completely vague or gibberish, set "needsMoreInfo": true and explain in "clarificationMessage".

${contextParts}
`.trim();

  const response = await generateWithRetry(() =>
    ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        systemInstruction:
          "You are SmartStudy AI, designing acyclic prerequisite learning maps. Return valid JSON matching the schema.",
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            needsMoreInfo: { type: Type.BOOLEAN },
            clarificationMessage: { type: Type.STRING },
            mainTopic: { type: Type.STRING },
            summary: { type: Type.STRING },
            nodes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  id: { type: Type.STRING },
                  label: { type: Type.STRING },
                  isMainTopic: { type: Type.BOOLEAN },
                  reason: { type: Type.STRING },
                },
                required: ["id", "label", "isMainTopic", "reason"],
              },
            },
            edges: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  from: { type: Type.STRING },
                  to: { type: Type.STRING },
                  reason: { type: Type.STRING },
                },
                required: ["from", "to"],
              },
            },
          },
          required: ["needsMoreInfo", "mainTopic", "summary", "nodes", "edges"],
        },
      },
    }),
  );

  const parsed = parseJsonSafe<{
    needsMoreInfo?: boolean;
    clarificationMessage?: string;
    mainTopic?: string;
    summary?: string;
    nodes?: DependencyNode[];
    edges?: DependencyEdge[];
  }>(
    response.text,
    "The AI returned an empty response while generating the dependency map.",
  );

  if (parsed.needsMoreInfo) {
    return {
      needsMoreInfo: true,
      clarificationMessage:
        parsed.clarificationMessage ||
        "Please provide a clearer topic or study notes to build a prerequisite concept map.",
      mainTopic: String(parsed.mainTopic || params.topic || "").trim(),
      summary: "",
      isAiSuggested: true,
      nodes: [],
      edges: [],
      learningOrder: [],
      removedCycleCount: 0,
      validationNote: "AI-suggested prerequisites require clearer input.",
    };
  }

  const validated = validateAndOrderDependencyGraphServer(
    Array.isArray(parsed.nodes) ? parsed.nodes.slice(0, 10) : [],
    Array.isArray(parsed.edges) ? parsed.edges : [],
  );

  if (validated.nodes.length === 0) {
    return {
      needsMoreInfo: true,
      clarificationMessage:
        "Could not identify enough distinct concepts to build a dependency map. Please add a topic or a few sentences of notes.",
      mainTopic: String(params.topic || "").trim(),
      summary: "",
      isAiSuggested: true,
      nodes: [],
      edges: [],
      learningOrder: [],
      removedCycleCount: 0,
      validationNote: "Insufficient concepts extracted.",
    };
  }

  return {
    needsMoreInfo: false,
    mainTopic: String(
      parsed.mainTopic ||
        params.topic ||
        validated.nodes[validated.nodes.length - 1]?.label ||
        "Topic",
    ).trim(),
    summary: String(parsed.summary || "").trim(),
    isAiSuggested: true,
    nodes: validated.nodes,
    edges: validated.edges,
    learningOrder: validated.learningOrder,
    removedCycleCount: validated.removedCycleCount,
    validationNote: validated.validationNote,
  };
}

export function validateProfile(raw: unknown): LearningProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;

  const validLevels: EducationLevel[] = [
    "Class 1",
    "Class 2",
    "Class 3",
    "Class 4",
    "Class 5",
    "Class 6",
    "Class 7",
    "Class 8",
    "Class 9",
    "Class 10",
    "Class 11",
    "Class 12",
    "College",
    "Undergraduate",
    "Postgraduate",
    "Other",
  ];
  const validExams: ExamType[] = [
    "School Examination",
    "College Examination",
    "University Examination",
    "UPSC",
    "SSC",
    "NEET",
    "JEE",
    "Other",
  ];
  const validSubjects: Subject[] = [
    "Mathematics",
    "Science",
    "English",
    "History",
    "Geography",
    "Computer Science",
    "Biology",
    "Physics",
    "Chemistry",
    "Other",
  ];
  const validLanguages: PreferredLanguage[] = ["English", "Hindi", "Hinglish"];

  if (
    !validLevels.includes(p.educationLevel as EducationLevel) ||
    !validExams.includes(p.examType as ExamType) ||
    !validSubjects.includes(p.subject as Subject) ||
    !validLanguages.includes(p.preferredLanguage as PreferredLanguage)
  ) {
    return null;
  }

  return {
    educationLevel: p.educationLevel as EducationLevel,
    examType: p.examType as ExamType,
    subject: p.subject as Subject,
    preferredLanguage: p.preferredLanguage as PreferredLanguage,
  };
}
