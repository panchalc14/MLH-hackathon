import "dotenv/config";
import crypto from "crypto";
import express, {
  type NextFunction,
  type Request,
  type Response,
} from "express";
import multer from "multer";
import path from "path";
import { fileURLToPath } from "url";
import {
  DocumentExtractionError,
  extractDocumentText,
  MAX_EXTRACTED_CHARS,
  MAX_UPLOAD_SIZE_BYTES,
  MAX_UPLOAD_SIZE_MB,
  SUPPORTED_EXTENSIONS,
} from "./server/documentExtractor.ts";
import {
  explainTopic,
  generateDependencyMap,
  generateFlashcards,
  generateQuiz,
  generateStudyNotes,
  generateVisualDiagram,
  isGeminiApiKeyConfigured,
  parseGeminiErrorDetails,
  validateProfile,
} from "./server/geminiService.ts";
import type { QuizMode } from "./src/types/study.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_NOTES_LENGTH = MAX_EXTRACTED_CHARS;
const MAX_TOPIC_LENGTH = 300;

// Coalesce identical in-flight AI requests so accidental double-submits share one upstream call
const inFlightRequests = new Map<string, Promise<unknown>>();

function coalesceRequest<T>(
  keyParts: unknown,
  worker: () => Promise<T>,
): Promise<T> {
  const hash = crypto
    .createHash("sha256")
    .update(JSON.stringify(keyParts))
    .digest("hex");

  const existing = inFlightRequests.get(hash) as Promise<T> | undefined;
  if (existing) {
    return existing;
  }

  const promise = worker().finally(() => {
    inFlightRequests.delete(hash);
  });
  inFlightRequests.set(hash, promise);
  return promise;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_UPLOAD_SIZE_BYTES,
    files: 1,
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "512kb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({
      status: "ok",
      aiReady: isGeminiApiKeyConfigured(),
      maxUploadSizeMb: MAX_UPLOAD_SIZE_MB,
      supportedExtensions: SUPPORTED_EXTENSIONS,
    });
  });

  app.post(
    "/api/upload/extract",
    (req: Request, res: Response, next: NextFunction) => {
      upload.single("file")(req, res, async (uploadErr: unknown) => {
        if (uploadErr) {
          if (uploadErr instanceof multer.MulterError) {
            if (uploadErr.code === "LIMIT_FILE_SIZE") {
              res.status(413).json({
                error: `File size exceeds the ${MAX_UPLOAD_SIZE_MB} MB limit. Please choose a smaller document.`,
                code: "FILE_TOO_LARGE",
              });
              return;
            }
            res
              .status(400)
              .json({ error: uploadErr.message, code: uploadErr.code });
            return;
          }
          next(uploadErr);
          return;
        }

        if (!req.file) {
          res.status(400).json({
            error:
              "Please select a file (.pdf, .doc, .docx, .ppt, .pptx) to upload.",
            code: "NO_FILE_SELECTED",
          });
          return;
        }

        try {
          const result = await extractDocumentText({
            buffer: req.file.buffer,
            originalName: req.file.originalname,
            mimeType: req.file.mimetype,
          });
          res.json(result);
        } catch (err) {
          if (err instanceof DocumentExtractionError) {
            res
              .status(err.statusCode)
              .json({ error: err.message, code: err.code });
            return;
          }
          res.status(500).json({
            error:
              "Could not process the uploaded file. Please try another document or paste your notes.",
            code: "EXTRACTION_FAILED",
          });
        }
      });
    },
  );

  app.post("/api/ai/notes", async (req: Request, res: Response) => {
    try {
      const { topic, profile } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      if (typeof topic !== "string" || !topic.trim()) {
        res
          .status(400)
          .json({
            error: "Please enter a topic name to generate study notes.",
          });
        return;
      }
      if (topic.length > MAX_TOPIC_LENGTH) {
        res.status(400).json({ error: "Topic name is too long." });
        return;
      }
      const cleanTopic = topic.trim();

      const result = await coalesceRequest(
        ["notes", cleanTopic, validProfile],
        () =>
          generateStudyNotes({
            topic: cleanTopic,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  app.post("/api/ai/flashcards", async (req: Request, res: Response) => {
    try {
      const { notes, topicTitle, profile } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      if (typeof notes !== "string" || !notes.trim()) {
        res
          .status(400)
          .json({
            error:
              "Please paste your study notes before generating flashcards.",
          });
        return;
      }
      if (notes.length > MAX_NOTES_LENGTH) {
        res
          .status(400)
          .json({
            error: `Notes must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
          });
        return;
      }
      const cleanTopic =
        typeof topicTitle === "string"
          ? topicTitle.trim().slice(0, MAX_TOPIC_LENGTH)
          : undefined;
      const cleanNotes = notes.trim();

      const result = await coalesceRequest(
        ["flashcards", cleanNotes, cleanTopic, validProfile],
        () =>
          generateFlashcards({
            notes: cleanNotes,
            topicTitle: cleanTopic,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  app.post("/api/ai/quiz", async (req: Request, res: Response) => {
    try {
      const {
        notes,
        topicTitle,
        questionCount,
        focusConcepts,
        quizMode,
        profile,
      } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      if (typeof notes !== "string" || !notes.trim()) {
        res
          .status(400)
          .json({
            error:
              "Please paste your study notes before starting a practice quiz.",
          });
        return;
      }
      if (notes.length > MAX_NOTES_LENGTH) {
        res
          .status(400)
          .json({
            error: `Notes must be under ${MAX_NOTES_LENGTH.toLocaleString()} characters.`,
          });
        return;
      }
      const count: 5 | 10 = questionCount === 10 ? 10 : 5;
      const validMode: QuizMode =
        quizMode === "targeted" || quizMode === "reassessment"
          ? quizMode
          : "standard";
      const cleanFocus = Array.isArray(focusConcepts)
        ? focusConcepts
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 8)
        : undefined;
      const cleanTopic =
        typeof topicTitle === "string"
          ? topicTitle.trim().slice(0, MAX_TOPIC_LENGTH)
          : undefined;
      const cleanNotes = notes.trim();

      const result = await coalesceRequest(
        [
          "quiz",
          cleanNotes,
          cleanTopic,
          count,
          validMode,
          cleanFocus,
          validProfile,
        ],
        () =>
          generateQuiz({
            notes: cleanNotes,
            topicTitle: cleanTopic,
            questionCount: count,
            focusConcepts: cleanFocus,
            quizMode: validMode,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  app.post("/api/ai/explain", async (req: Request, res: Response) => {
    try {
      const { topic, notes, simplifyMore, profile } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      if (typeof topic !== "string" || !topic.trim()) {
        res
          .status(400)
          .json({ error: "Please enter a topic you would like explained." });
        return;
      }
      if (topic.length > MAX_TOPIC_LENGTH) {
        res.status(400).json({ error: "Topic title is too long." });
        return;
      }
      const cleanTopic = topic.trim();
      const cleanNotes =
        typeof notes === "string"
          ? notes.trim().slice(0, MAX_NOTES_LENGTH)
          : undefined;
      const simplify = Boolean(simplifyMore);

      const result = await coalesceRequest(
        ["explain", cleanTopic, cleanNotes, simplify, validProfile],
        () =>
          explainTopic({
            topic: cleanTopic,
            notes: cleanNotes,
            simplifyMore: simplify,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  app.post("/api/ai/visual", async (req: Request, res: Response) => {
    try {
      const { diagramType, topic, notes, profile } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      if (diagramType !== "flowchart" && diagramType !== "mindmap") {
        res
          .status(400)
          .json({ error: "Diagram type must be either flowchart or mindmap." });
        return;
      }
      const cleanTopic =
        typeof topic === "string"
          ? topic.trim().slice(0, MAX_TOPIC_LENGTH)
          : "";
      const cleanNotes =
        typeof notes === "string"
          ? notes.trim().slice(0, MAX_NOTES_LENGTH)
          : "";
      if (!cleanTopic && !cleanNotes) {
        res
          .status(400)
          .json({
            error:
              "Please paste study notes or enter a topic to generate a visual diagram.",
          });
        return;
      }

      const result = await coalesceRequest(
        ["visual", diagramType, cleanTopic, cleanNotes, validProfile],
        () =>
          generateVisualDiagram({
            diagramType,
            topic: cleanTopic || undefined,
            notes: cleanNotes || undefined,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  app.post("/api/ai/dependency-map", async (req: Request, res: Response) => {
    try {
      const { topic, notes, weakConcepts, profile } = req.body ?? {};
      const validProfile = validateProfile(profile);
      if (!validProfile) {
        res.status(400).json({ error: "Invalid learning profile settings." });
        return;
      }
      const cleanTopic =
        typeof topic === "string"
          ? topic.trim().slice(0, MAX_TOPIC_LENGTH)
          : "";
      const cleanNotes =
        typeof notes === "string"
          ? notes.trim().slice(0, MAX_NOTES_LENGTH)
          : "";
      if (!cleanTopic && !cleanNotes) {
        res.status(400).json({
          error:
            "Please enter a topic or add study notes before generating a Knowledge Dependency Map.",
        });
        return;
      }
      const cleanWeak = Array.isArray(weakConcepts)
        ? weakConcepts
            .filter((item): item is string => typeof item === "string")
            .map((item) => item.trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, 8)
        : undefined;

      const result = await coalesceRequest(
        ["dependency-map", cleanTopic, cleanNotes, cleanWeak, validProfile],
        () =>
          generateDependencyMap({
            topic: cleanTopic || undefined,
            notes: cleanNotes || undefined,
            weakConcepts: cleanWeak,
            profile: validProfile,
          }),
      );
      res.json(result);
    } catch (error) {
      console.error("[SmartStudy AI Error]", req.path, error);
      const mapped = parseGeminiErrorDetails(error);
      res.status(mapped.status).json({
        error: mapped.message,
        code: mapped.code,
        limitType: mapped.limitType,
        retryAfterSeconds: mapped.retryAfterSeconds,
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SmartStudy AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start SmartStudy AI server:", err);
  process.exit(1);
});
