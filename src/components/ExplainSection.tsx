import { BookOpen, Lightbulb, RefreshCw, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiErrorInfo, LearningProfile, TopicExplanationResponse } from '../types/study';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

interface ExplainSectionProps {
  profile: LearningProfile;
  notes: string;
  topicTitle: string;
  suggestedTopics: string[];
  data: TopicExplanationResponse | null;
  isLoading: boolean;
  error: ApiErrorInfo | null;
  onExplain: (topic: string, simplifyMore?: boolean) => void;
}

export function ExplainSection({
  profile,
  notes,
  topicTitle,
  suggestedTopics,
  data,
  isLoading,
  error,
  onExplain,
}: ExplainSectionProps) {
  const [topicInput, setTopicInput] = useState(topicTitle || '');
  const [topicValidationError, setTopicValidationError] = useState<string | null>(null);
  const [isSimplifiedView, setIsSimplifiedView] = useState(false);

  useEffect(() => {
    if (!topicInput && topicTitle) {
      setTopicInput(topicTitle);
    }
  }, [topicTitle, topicInput]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = topicInput.trim();
    if (!cleaned) {
      setTopicValidationError('Please enter a topic name or choose one from your notes.');
      return;
    }
    setTopicValidationError(null);
    setIsSimplifiedView(false);
    onExplain(cleaned, false);
  };

  const handleQuickTopic = (topic: string) => {
    setTopicInput(topic);
    setTopicValidationError(null);
    setIsSimplifiedView(false);
    onExplain(topic, false);
  };

  const handleSimplifyMore = () => {
    const target = (data?.topicTitle || topicInput).trim();
    if (!target) return;
    setIsSimplifiedView(true);
    onExplain(target, true);
  };

  const quickTopics = Array.from(
    new Set([
      ...(topicTitle.trim() ? [topicTitle.trim()] : []),
      ...suggestedTopics,
    ])
  ).slice(0, 6);

  return (
    <div className="space-y-6">
      {/* Header + Input Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <span>{profile.educationLevel}</span>
          <span aria-hidden="true">·</span>
          <span>{profile.subject}</span>
          <span aria-hidden="true">·</span>
          <span className="text-indigo-700">{profile.preferredLanguage}</span>
        </div>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">Explain a Topic</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter any concept from your notes or syllabus to get a step-by-step explanation with real-life examples.
        </p>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-start">
          <div className="flex-1">
            <label htmlFor="explain-topic-input" className="sr-only">
              Topic to explain
            </label>
            <input
              id="explain-topic-input"
              type="text"
              value={topicInput}
              onChange={(e) => {
                setTopicInput(e.target.value);
                if (topicValidationError) setTopicValidationError(null);
              }}
              maxLength={250}
              placeholder="e.g., How stomata work, Third Normal Form (3NF), or Fractions"
              className={`w-full rounded-xl border bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                topicValidationError
                  ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                  : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
              }`}
            />
            {topicValidationError && (
              <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                {topicValidationError}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Explain Topic</span>
          </button>
        </form>

        {quickTopics.length > 0 && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <p className="text-xs font-medium text-slate-500">Topics from your notes:</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {quickTopics.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleQuickTopic(topic)}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50"
                >
                  {topic}
                </button>
              ))}
            </div>
          </div>
        )}

        {notes.trim().length > 0 && (
          <p className="mt-3 text-xs text-slate-500">
            Using your pasted notes as primary reference context.
          </p>
        )}
      </div>

      {error && (
        <ErrorBanner
          error={error}
          retryDisabled={isLoading}
          onRetry={topicInput.trim() ? () => onExplain(topicInput.trim(), isSimplifiedView) : undefined}
        />
      )}

      {isLoading && (
        <LoadingState
          title={
            isSimplifiedView
              ? 'Rewriting explanation even more simply...'
              : 'Breaking down the topic...'
          }
          subtitle={`Tailoring examples and steps for ${profile.educationLevel} in ${profile.preferredLanguage}.`}
        />
      )}

      {!isLoading && !error && data?.needsMoreInfo && (
        <ClarificationBanner
          message={
            data.clarificationMessage ||
            'Please provide a clearer topic name or a bit more context so I can explain it accurately.'
          }
        />
      )}

      {/* Empty State */}
      {!isLoading && !error && !data && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
            <Lightbulb className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            Ask for a clear, guided explanation
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            Type any topic above—or click a topic from your notes—to receive simple steps, relatable examples, and a quick exam summary.
          </p>
        </div>
      )}

      {/* Structured Explanation Output */}
      {!isLoading && data && !data.needsMoreInfo && (
        <article className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
          <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-xs font-semibold text-indigo-700">
                {isSimplifiedView ? 'Simplified Explanation' : 'Guided Topic Explanation'}
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">{data.topicTitle}</h2>
            </div>

            <button
              type="button"
              onClick={handleSimplifyMore}
              disabled={isLoading}
              className="inline-flex items-center gap-2 self-start rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-800 transition-colors hover:bg-indigo-100 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Explain Again More Simply</span>
            </button>
          </div>

          {/* Overview */}
          <section>
            <h3 className="text-base font-bold text-slate-900">What It Means</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-700 sm:text-base">
              {data.overview}
            </p>
          </section>

          {/* Step-by-Step Breakdown */}
          {data.steps.length > 0 && (
            <section className="border-t border-slate-100 pt-5">
              <h3 className="text-base font-bold text-slate-900">Step-by-Step Breakdown</h3>
              <ol className="mt-3 space-y-3">
                {data.steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3.5 rounded-xl bg-slate-50 p-4"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-xs font-bold text-white tabular-nums">
                      {step.stepNumber || idx + 1}
                    </span>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">{step.title}</h4>
                      <p className="mt-1 text-sm leading-relaxed text-slate-700">
                        {step.description}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* Relatable Real-Life Examples */}
          {data.realLifeExamples.length > 0 && (
            <section className="border-t border-slate-100 pt-5">
              <h3 className="text-base font-bold text-slate-900">Relatable Real-Life Examples</h3>
              <ul className="mt-3 space-y-2.5">
                {data.realLifeExamples.map((example, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                  >
                    <span
                      className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500"
                      aria-hidden="true"
                    />
                    <span>{example}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Key Points */}
          {data.keyPoints.length > 0 && (
            <section className="border-t border-slate-100 pt-5">
              <h3 className="text-base font-bold text-slate-900">Important Points to Remember</h3>
              <ul className="mt-3 space-y-2">
                {data.keyPoints.map((point, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 text-sm leading-relaxed text-slate-700"
                  >
                    <BookOpen
                      className="mt-0.5 h-4 w-4 shrink-0 text-indigo-600"
                      aria-hidden="true"
                    />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Short Summary */}
          {data.summary && (
            <section className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
              <h3 className="text-sm font-bold text-indigo-950">Quick Summary</h3>
              <p className="mt-1 text-sm leading-relaxed text-indigo-900">{data.summary}</p>
            </section>
          )}

          {data.supplementaryNote && (
            <p className="border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
              <span className="font-semibold text-slate-700">Source note:</span>{' '}
              {data.supplementaryNote}
            </p>
          )}
        </article>
      )}
    </div>
  );
}
