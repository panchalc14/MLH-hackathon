import {
  ArrowRight,
  BookOpenCheck,
  Brain,
  FileText,
  GitBranch,
  GraduationCap,
  HelpCircle,
  Layers,
  Lightbulb,
  Upload,
} from 'lucide-react';
import type { StudySection } from '../types/study';

interface LandingPageProps {
  onStartLearning: () => void;
  onJumpToTool: (section: StudySection) => void;
}

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Paste, Upload, or Generate Notes',
    description:
      'Paste chapter notes, upload PDF/Word/PowerPoint files, or enter just a topic name to generate structured notes with AI—then review and edit before studying.',
  },
  {
    number: '02',
    title: 'Select Learning Preferences',
    description:
      'Choose your class or degree level (Class 1–12, College, Undergraduate, Postgraduate), exam goal, subject, and language (English, Hindi, or Hinglish).',
  },
  {
    number: '03',
    title: 'Generate Study Material',
    description:
      'Pick the exact tool you need—Flashcards, Practice Quiz, Topic Explanation, or Flowchart/Mind Map—grounded directly in your study material.',
  },
];

const SUPPORTED_LEVELS = [
  {
    category: 'School Students',
    range: 'Class 1 to Class 12',
    detail:
      'Simple, friendly vocabulary and everyday analogies for younger classes; clear definitions and board-ready structure for Classes 9–12.',
  },
  {
    category: 'College & University',
    range: 'Undergraduate & Postgraduate',
    detail:
      'Accurate academic terminology, structured mechanisms, and concise revision summaries tailored to university coursework.',
  },
  {
    category: 'Competitive Exams',
    range: 'UPSC · SSC · NEET · JEE',
    detail:
      'Exam-oriented conceptual depth, analytical connections, formula clarity, and targeted practice questions.',
  },
];

export function LandingPage({ onStartLearning, onJumpToTool }: LandingPageProps) {
  return (
    <div className="space-y-16 pb-8">
      {/* Hero Section */}
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/45 to-blue-50/60 p-6 sm:p-10 lg:p-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-7">
            <p className="text-sm font-semibold text-indigo-700">
              SmartStudy AI — Your Personal AI Learning Assistant
            </p>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl text-balance leading-[1.12]">
              Turn notes and slides into study tools built for your level.
            </h1>
            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              SmartStudy AI helps students understand study material, create flashcards, practice
              quizzes, get simple explanations, and learn visually—personalized to your class,
              exam, and preferred language.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onStartLearning}
                className="inline-flex items-center gap-2.5 rounded-xl bg-indigo-600 px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 whitespace-nowrap"
              >
                <span>Start Learning</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              <a
                href="#how-it-works"
                className="inline-flex items-center rounded-xl border border-slate-200 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
              >
                See How It Works
              </a>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-slate-500">
              <span>AI Notes Generator</span>
              <span aria-hidden="true">·</span>
              <span>PDF, Word &amp; PowerPoint Uploads</span>
              <span aria-hidden="true">·</span>
              <span>English, Hindi &amp; Hinglish</span>
              <span aria-hidden="true">·</span>
              <span>No Sign-Up Required</span>
            </div>
          </div>

          {/* Interactive Workflow Preview Card (Right Column) */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm font-bold text-slate-900">Study Workspace</span>
                </div>
                <span className="text-xs font-medium text-indigo-700">Class 10 · Biology</span>
              </div>

              <div className="mt-4 space-y-3">
                <button
                  type="button"
                  onClick={() => onJumpToTool('flashcards')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
                >
                  <div className="flex items-center gap-3">
                    <Layers className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Flashcards</p>
                      <p className="text-xs text-slate-500">Front &amp; back cards with recall tracking</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToTool('quiz')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
                >
                  <div className="flex items-center gap-3">
                    <HelpCircle className="h-4 w-4 text-blue-600 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Practice Quiz</p>
                      <p className="text-xs text-slate-500">5 or 10 MCQs with instant explanations</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToTool('explain')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
                >
                  <div className="flex items-center gap-3">
                    <Lightbulb className="h-4 w-4 text-violet-600 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Topic Explanations</p>
                      <p className="text-xs text-slate-500">Step-by-step guides with simpler re-explains</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToTool('visual')}
                  className="flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-left transition-colors hover:border-indigo-300 hover:bg-indigo-50/40"
                >
                  <div className="flex items-center gap-3">
                    <GitBranch className="h-4 w-4 text-sky-600 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Visual Learning</p>
                      <p className="text-xs text-slate-500">Interactive Flowcharts &amp; Mind Maps</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToTool('learn-improve-prove')}
                  className="flex w-full items-center justify-between rounded-xl border border-indigo-200 bg-indigo-50/60 px-4 py-3 text-left transition-colors hover:border-indigo-400 hover:bg-indigo-50"
                >
                  <div className="flex items-center gap-3">
                    <Brain className="h-4 w-4 text-indigo-700 shrink-0" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold text-slate-900">Learn, Improve &amp; Prove</p>
                      <p className="text-xs text-slate-600">
                        Learning DNA, Prerequisite Map, Mistake Memory &amp; Reassessment
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-indigo-600 shrink-0" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: What is SmartStudy AI? */}
      <section className="grid grid-cols-1 gap-8 border-t border-slate-200 pt-12 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="text-xs font-semibold text-indigo-700">What Is SmartStudy AI?</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Built to turn dense notes into active understanding.
          </h2>
        </div>
        <div className="space-y-4 text-base leading-relaxed text-slate-600 lg:col-span-7">
          <p>
            Students often spend hours rereading long textbook chapters, lecture slides, or PDF
            handouts without knowing what to revise first or how well they actually remember it.
          </p>
          <p>
            SmartStudy AI uses your own notes or uploaded documents as the primary source of truth—so
            every flashcard, quiz question, explanation, and diagram stays faithful to what you are
            studying while matching your grade level and preferred language.
          </p>
        </div>
      </section>

      {/* Section 2: Features and Benefits (Asymmetric Grid) */}
      <section className="space-y-6">
        <div>
          <p className="text-xs font-semibold text-indigo-700">Features &amp; Benefits</p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Four focused study modes in one workspace
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-6">
          {/* Primary Wide Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                <Upload className="h-5 w-5" aria-hidden="true" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">
                Paste Notes, Upload Files, or Generate Notes from a Topic
              </h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              Bring material from anywhere—paste textbook paragraphs, upload{' '}
              <span className="font-medium text-slate-800">.pdf, .doc, .docx, .ppt, or .pptx</span>{' '}
              files, or enter a topic name to let AI build structured notes with definitions,
              examples, and important questions that you can review and edit anytime.
            </p>
          </div>

          {/* Secondary Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
              <FileText className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900">
              English, Hindi &amp; Hinglish
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Switch output languages anytime—from crisp English and Devanagari Hindi to natural
              Roman-script Hinglish.
            </p>
          </div>

          {/* Row 2: 3 Balanced Tool Cards */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-2">
            <h3 className="text-base font-bold text-slate-900">Active-Recall Flashcards</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Reveal answers on demand, shuffle cards, and track which concepts you already know vs.
              which need more practice.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-2">
            <h3 className="text-base font-bold text-slate-900">Practice Quizzes with Feedback</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Choose 5 or 10 questions, test yourself without spoilers, read clear explanations after
              each answer, and review your final score.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 md:col-span-2">
            <h3 className="text-base font-bold text-slate-900">
              Simple Explanations &amp; Diagrams
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Break tough topics into numbered steps with real-life examples, or visualize processes
              as clean Flowcharts and Mind Maps.
            </p>
          </div>
        </div>
      </section>

      {/* Section 3: How It Works */}
      <section
        id="how-it-works"
        className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-10"
      >
        <div className="max-w-2xl">
          <p className="text-xs font-semibold text-indigo-700">How It Works</p>
          <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            From raw notes to exam-ready practice in three steps
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="border-t border-slate-200 pt-5">
              <p className="font-mono text-sm font-semibold text-indigo-600 tabular-nums">
                {step.number}.
              </p>
              <h3 className="mt-2 text-base font-bold text-slate-900">{step.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{step.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 4: Supported Learning Levels */}
      <section className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-indigo-700">Supported Learning Levels</p>
            <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Adapts from Class 1 to competitive exams
            </h2>
          </div>
          <div className="flex items-center gap-2 text-sm font-medium text-slate-600">
            <GraduationCap className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <span>16 education levels · 8 exam tracks · 10 subjects</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {SUPPORTED_LEVELS.map((tier) => (
            <div key={tier.category} className="rounded-2xl border border-slate-200 bg-white p-6">
              <p className="text-xs font-semibold text-indigo-700">{tier.category}</p>
              <h3 className="mt-1.5 text-lg font-bold text-slate-900">{tier.range}</h3>
              <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{tier.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Section 5: Final Call to Action */}
      <section className="rounded-3xl border border-indigo-200 bg-indigo-600 px-6 py-10 text-white sm:px-10">
        <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight sm:text-3xl text-balance">
              Ready to turn your notes into flashcards, quizzes, and visual maps?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-indigo-100 sm:text-base">
              Open the study dashboard, set your learning profile, and start practicing right away.
            </p>
          </div>
          <button
            type="button"
            onClick={onStartLearning}
            className="inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3.5 text-sm font-bold text-indigo-700 transition-colors hover:bg-indigo-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-indigo-600"
          >
            <span>Start Learning</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
