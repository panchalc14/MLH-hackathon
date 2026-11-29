import {
  ArrowRight,
  Award,
  Brain,
  CheckCircle2,
  HelpCircle,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ApiErrorInfo,
  LearningProfile,
  QuestionAttemptRecord,
  QuizMode,
  QuizResponse,
  QuizSessionSummary,
} from '../types/study';
import { classifyConceptMastery, getMasteryLabel } from '../utils/learningAnalytics';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

interface QuizSectionProps {
  profile: LearningProfile;
  notes: string;
  topicTitle: string;
  questionCount: 5 | 10;
  onChangeQuestionCount: (count: 5 | 10) => void;
  data: QuizResponse | null;
  isLoading: boolean;
  error: ApiErrorInfo | null;
  onGenerate: (countOverride?: 5 | 10, mode?: QuizMode, focusConcepts?: string[]) => void;
  onGoToDashboard: () => void;
  onAnswerSubmitted?: (record: QuestionAttemptRecord) => void;
  onQuizCompleted?: (summary: QuizSessionSummary) => void;
  onOpenLearnImproveProve?: () => void;
}

interface SubmittedAnswer {
  selectedIndex: number;
  isCorrect: boolean;
}

export function QuizSection({
  profile,
  notes,
  topicTitle,
  questionCount,
  onChangeQuestionCount,
  data,
  isLoading,
  error,
  onGenerate,
  onGoToDashboard,
  onAnswerSubmitted,
  onQuizCompleted,
  onOpenLearnImproveProve,
}: QuizSectionProps) {
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<Record<string, SubmittedAnswer>>({});
  const [isFinished, setIsFinished] = useState(false);
  const [sessionId, setSessionId] = useState(() => `qs-${Date.now()}`);

  useEffect(() => {
    setCurrentIdx(0);
    setSelectedOption(null);
    setAnswers({});
    setIsFinished(false);
    setSessionId(`qs-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  }, [data]);

  const hasNotes = notes.trim().length > 0;
  const questions = data?.questions ?? [];
  const activeMode: QuizMode = data?.quizMode ?? 'standard';
  const currentQuestion = questions[currentIdx];
  const currentSubmission = currentQuestion ? answers[currentQuestion.id] : undefined;

  const handleSubmitAnswer = () => {
    if (!currentQuestion || selectedOption === null || currentSubmission) return;
    const isCorrect = selectedOption === currentQuestion.correctIndex;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        selectedIndex: selectedOption,
        isCorrect,
      },
    }));

    if (onAnswerSubmitted) {
      onAnswerSubmitted({
        id: `att-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        sessionId,
        questionId: currentQuestion.id,
        questionText: currentQuestion.question,
        conceptId: currentQuestion.conceptId,
        conceptLabel: currentQuestion.conceptLabel,
        selectedIndex: selectedOption,
        selectedAnswer: currentQuestion.options[selectedOption] ?? '',
        correctIndex: currentQuestion.correctIndex,
        correctAnswer: currentQuestion.options[currentQuestion.correctIndex] ?? '',
        isCorrect,
        explanation: currentQuestion.explanation,
        timestamp: new Date().toISOString(),
        topicTitle: data?.quizTitle || topicTitle || 'Study Quiz',
        quizMode: activeMode,
      });
    }
  };

  const handleNextQuestion = () => {
    if (currentIdx < questions.length - 1) {
      setCurrentIdx((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setIsFinished(true);
      if (onQuizCompleted && questions.length > 0) {
        const finalCorrect = questions.filter((q) => answers[q.id]?.isCorrect).length;
        const pct = Math.round((finalCorrect / questions.length) * 100);
        onQuizCompleted({
          id: sessionId,
          topicTitle: data?.quizTitle || topicTitle || 'Study Quiz',
          quizMode: activeMode,
          totalQuestions: questions.length,
          correctCount: finalCorrect,
          percentage: pct,
          timestamp: new Date().toISOString(),
          conceptIds: Array.from(new Set(questions.map((q) => q.conceptId))),
        });
      }
    }
  };

  const handleRetakeSameQuiz = () => {
    setCurrentIdx(0);
    setSelectedOption(null);
    setAnswers({});
    setIsFinished(false);
    setSessionId(`qs-${Date.now()}-${Math.floor(Math.random() * 1000)}`);
  };

  const correctCount = questions.filter((q) => answers[q.id]?.isCorrect).length;
  const incorrectCount = questions.length - correctCount;
  const percentage =
    questions.length > 0 ? Math.round((correctCount / questions.length) * 100) : 0;

  const sessionConceptBreakdown = useMemo(() => {
    const map = new Map<
      string,
      { conceptId: string; conceptLabel: string; total: number; correct: number }
    >();
    for (const q of questions) {
      const sub = answers[q.id];
      if (!sub) continue;
      const existing = map.get(q.conceptId);
      if (!existing) {
        map.set(q.conceptId, {
          conceptId: q.conceptId,
          conceptLabel: q.conceptLabel,
          total: 1,
          correct: sub.isCorrect ? 1 : 0,
        });
      } else {
        existing.total += 1;
        if (sub.isCorrect) existing.correct += 1;
      }
    }
    return Array.from(map.values()).map((c) => {
      const acc = Math.round((c.correct / c.total) * 100);
      return { ...c, accuracy: acc, status: classifyConceptMastery(acc) };
    });
  }, [questions, answers]);

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>{profile.educationLevel}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.examType}</span>
            <span aria-hidden="true">·</span>
            <span className="text-indigo-700">{profile.preferredLanguage}</span>
            {activeMode !== 'standard' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-indigo-700">
                  {activeMode === 'targeted' ? 'Targeted Gap Practice' : 'Fresh Reassessment'}
                </span>
              </>
            )}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">Practice Quiz</h1>
          <p className="mt-1 text-sm text-slate-600">
            {topicTitle
              ? `Quiz on: ${topicTitle}`
              : 'Concept-tagged multiple-choice questions generated from your notes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div
            className="inline-flex rounded-xl bg-slate-100 p-1"
            role="group"
            aria-label="Number of questions"
          >
            {([5, 10] as const).map((count) => {
              const active = questionCount === count;
              return (
                <button
                  key={count}
                  type="button"
                  onClick={() => onChangeQuestionCount(count)}
                  disabled={isLoading}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-indigo-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {count} Questions
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onGenerate(questionCount)}
            disabled={isLoading || !hasNotes}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{questions.length > 0 ? 'New Quiz' : 'Start Quiz'}</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          retryDisabled={isLoading}
          onRetry={hasNotes ? () => onGenerate(questionCount) : undefined}
        />
      )}

      {isLoading && (
        <LoadingState
          title={`Preparing ${questionCount} practice questions...`}
          subtitle={`Writing ${profile.examType} questions in ${profile.preferredLanguage}.`}
        />
      )}

      {!isLoading && !error && data?.needsMoreInfo && (
        <ClarificationBanner
          message={
            data.clarificationMessage ||
            'Your notes are a bit too brief for a full quiz. Please add more detail on the Dashboard.'
          }
          onGoToNotes={onGoToDashboard}
        />
      )}

      {/* Empty State */}
      {!isLoading && !error && !data && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
            <HelpCircle className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {hasNotes ? 'Test your understanding' : 'Paste your study notes first'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {hasNotes
              ? `Choose 5 or 10 questions above and click "Start Quiz" to practice with instant feedback.`
              : 'Go to the Dashboard to paste your notes or pick a sample topic, then generate your practice quiz.'}
          </p>
          <div className="mt-5">
            {hasNotes ? (
              <button
                type="button"
                onClick={() => onGenerate(questionCount)}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate {questionCount}-Question Quiz</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onGoToDashboard}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <span>Go to Notes Input</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Active Question View */}
      {!isLoading && data && !data.needsMoreInfo && questions.length > 0 && !isFinished && currentQuestion && (
        <div className="space-y-5">
          {/* Progress */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-slate-600 tabular-nums">
              <span>
                Question {currentIdx + 1} of {questions.length}
              </span>
              <span>
                Answered: {Object.keys(answers).length} / {questions.length}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                style={{ width: `${((currentIdx + 1) / questions.length) * 100}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-500">
              <span>
                Concept: <span className="font-semibold text-indigo-700">{currentQuestion.conceptLabel}</span>
              </span>
              <span>
                {currentQuestion.sourceStatus === 'from_notes'
                  ? 'Based on your notes'
                  : 'Conceptual check'}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold leading-snug text-slate-900 sm:text-xl">
              {currentQuestion.question}
            </h2>

            <div className="mt-5 space-y-2.5" role="radiogroup" aria-label="Answer options">
              {currentQuestion.options.map((option, idx) => {
                const isSelected = currentSubmission
                  ? currentSubmission.selectedIndex === idx
                  : selectedOption === idx;
                const isCorrectChoice = idx === currentQuestion.correctIndex;

                let optionClass =
                  'border-slate-200 bg-white text-slate-800 hover:border-indigo-300 hover:bg-slate-50';
                if (currentSubmission) {
                  if (isCorrectChoice) {
                    optionClass = 'border-emerald-500 bg-emerald-50/80 text-emerald-950';
                  } else if (isSelected && !currentSubmission.isCorrect) {
                    optionClass = 'border-rose-400 bg-rose-50/80 text-rose-950';
                  } else {
                    optionClass = 'border-slate-200 bg-slate-50/50 text-slate-500';
                  }
                } else if (isSelected) {
                  optionClass = 'border-indigo-600 bg-indigo-50/70 text-indigo-950';
                }

                const letter = ['A', 'B', 'C', 'D'][idx];

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={Boolean(currentSubmission)}
                    onClick={() => setSelectedOption(idx)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${optionClass}`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-bold ${
                          isSelected
                            ? 'bg-indigo-600 text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {letter}
                      </span>
                      <span className="font-medium leading-relaxed">{option}</span>
                    </div>

                    {currentSubmission && isCorrectChoice && (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" aria-hidden="true" />
                    )}
                    {currentSubmission && isSelected && !isCorrectChoice && (
                      <XCircle className="h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Feedback after Submit */}
            {currentSubmission && (
              <div
                className={`mt-5 rounded-xl border p-4 ${
                  currentSubmission.isCorrect
                    ? 'border-emerald-200 bg-emerald-50/70'
                    : 'border-rose-200 bg-rose-50/70'
                }`}
                role="status"
              >
                <div className="flex items-center gap-2">
                  {currentSubmission.isCorrect ? (
                    <>
                      <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                      <span className="text-sm font-bold text-emerald-900">Correct Answer</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-5 w-5 text-rose-700" aria-hidden="true" />
                      <span className="text-sm font-bold text-rose-900">Incorrect Answer</span>
                    </>
                  )}
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
                  {currentQuestion.explanation}
                </p>
              </div>
            )}

            {/* Submit / Next Footer */}
            <div className="mt-6 flex items-center justify-end gap-3 border-t border-slate-100 pt-5">
              {!currentSubmission ? (
                <button
                  type="button"
                  onClick={handleSubmitAnswer}
                  disabled={selectedOption === null}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span>Submit Answer</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleNextQuestion}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                >
                  <span>
                    {currentIdx < questions.length - 1 ? 'Next Question' : 'View Final Score'}
                  </span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Final Score Screen */}
      {!isLoading && data && !data.needsMoreInfo && questions.length > 0 && isFinished && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                  <Award className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-indigo-700">Quiz Completed</p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                    Final Score: {correctCount} / {questions.length} ({percentage}%)
                  </h2>
                  <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 tabular-nums">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Correct: {correctCount}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-rose-700 tabular-nums">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      Incorrect: {incorrectCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={handleRetakeSameQuiz}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Retake Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => onGenerate(questionCount, 'standard')}
                  className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2.5 text-sm font-semibold text-indigo-800 hover:bg-indigo-100"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>New Quiz</span>
                </button>
                {onOpenLearnImproveProve && (
                  <button
                    type="button"
                    onClick={onOpenLearnImproveProve}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
                  >
                    <Brain className="h-4 w-4" aria-hidden="true" />
                    <span>Open Learn, Improve &amp; Prove</span>
                  </button>
                )}
              </div>
            </div>

            {/* Concept Breakdown recorded into Learning DNA */}
            {sessionConceptBreakdown.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-5">
                <p className="text-xs font-semibold text-slate-500">
                  Concept Snapshot (saved to your Learning DNA &amp; Mistake Memory)
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {sessionConceptBreakdown.map((c) => (
                    <div
                      key={c.conceptId}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                    >
                      <span className="font-semibold text-slate-900 truncate">{c.conceptLabel}</span>
                      <span
                        className={`font-semibold shrink-0 tabular-nums ${
                          c.status === 'strong'
                            ? 'text-emerald-700'
                            : c.status === 'practice'
                              ? 'text-amber-700'
                              : 'text-rose-700'
                        }`}
                      >
                        {c.accuracy}% · {getMasteryLabel(c.status)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Question-by-Question Review */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="text-base font-bold text-slate-900">Answer Review</h3>
            <div className="mt-4 divide-y divide-slate-100">
              {questions.map((q, index) => {
                const sub = answers[q.id];
                const isCorrect = sub?.isCorrect ?? false;
                return (
                  <div key={q.id} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-medium text-indigo-700">{q.conceptLabel}</p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                          {index + 1}. {q.question}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                          isCorrect ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {isCorrect ? (
                          <>
                            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                            <span>Correct</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-4 w-4" aria-hidden="true" />
                            <span>Incorrect</span>
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-slate-600">
                      Your answer:{' '}
                      <span className="font-medium text-slate-800">
                        {sub !== undefined ? q.options[sub.selectedIndex] : 'Not answered'}
                      </span>
                      {!isCorrect && (
                        <>
                          {' · '}Correct answer:{' '}
                          <span className="font-semibold text-emerald-700">
                            {q.options[q.correctIndex]}
                          </span>
                        </>
                      )}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{q.explanation}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
