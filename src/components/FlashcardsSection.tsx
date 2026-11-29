import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  ApiErrorInfo,
  FlashcardItem,
  FlashcardsResponse,
  LearningProfile,
} from '../types/study';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

interface FlashcardsSectionProps {
  profile: LearningProfile;
  notes: string;
  topicTitle: string;
  data: FlashcardsResponse | null;
  isLoading: boolean;
  error: ApiErrorInfo | null;
  onGenerate: () => void;
  onGoToDashboard: () => void;
}

type MasteryStatus = 'known' | 'practice';

export function FlashcardsSection({
  profile,
  notes,
  topicTitle,
  data,
  isLoading,
  error,
  onGenerate,
  onGoToDashboard,
}: FlashcardsSectionProps) {
  const [cardsOrder, setCardsOrder] = useState<FlashcardItem[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [showAnswer, setShowAnswer] = useState(false);
  const [masteryMap, setMasteryMap] = useState<Record<string, MasteryStatus>>({});
  const [filterMode, setFilterMode] = useState<'all' | 'practice'>('all');

  useEffect(() => {
    if (data?.cards) {
      setCardsOrder(data.cards);
      setCurrentIndex(0);
      setShowAnswer(false);
      setMasteryMap({});
      setFilterMode('all');
    }
  }, [data]);

  const visibleCards = useMemo(() => {
    if (filterMode === 'practice') {
      return cardsOrder.filter((c) => masteryMap[c.id] === 'practice');
    }
    return cardsOrder;
  }, [cardsOrder, filterMode, masteryMap]);

  useEffect(() => {
    if (currentIndex >= visibleCards.length) {
      setCurrentIndex(0);
      setShowAnswer(false);
    }
  }, [visibleCards.length, currentIndex]);

  const currentCard = visibleCards[currentIndex];

  const knownCount = useMemo(
    () => cardsOrder.filter((c) => masteryMap[c.id] === 'known').length,
    [cardsOrder, masteryMap]
  );
  const practiceCount = useMemo(
    () => cardsOrder.filter((c) => masteryMap[c.id] === 'practice').length,
    [cardsOrder, masteryMap]
  );

  const handleNext = () => {
    if (visibleCards.length <= 1) return;
    setCurrentIndex((prev) => (prev + 1) % visibleCards.length);
    setShowAnswer(false);
  };

  const handlePrev = () => {
    if (visibleCards.length <= 1) return;
    setCurrentIndex((prev) => (prev - 1 + visibleCards.length) % visibleCards.length);
    setShowAnswer(false);
  };

  const handleShuffle = () => {
    setCardsOrder((prev) => {
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
    setCurrentIndex(0);
    setShowAnswer(false);
  };

  const handleMarkStatus = (status: MasteryStatus) => {
    if (!currentCard) return;
    setMasteryMap((prev) => ({
      ...prev,
      [currentCard.id]: status,
    }));
    if (currentIndex < visibleCards.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setShowAnswer(false);
    }
  };

  const hasNotes = notes.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span>{profile.educationLevel}</span>
            <span aria-hidden="true">·</span>
            <span>{profile.subject}</span>
            <span aria-hidden="true">·</span>
            <span className="text-indigo-700">{profile.preferredLanguage}</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold text-slate-900">AI Flashcard Generator</h1>
          <p className="mt-1 text-sm text-slate-600">
            {topicTitle
              ? `Studying: ${topicTitle}`
              : 'Active recall flashcards generated directly from your study notes.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!hasNotes && (
            <button
              type="button"
              onClick={onGoToDashboard}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Paste Notes First
            </button>
          )}
          <button
            type="button"
            onClick={onGenerate}
            disabled={isLoading || !hasNotes}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>{data?.cards?.length ? 'Regenerate Flashcards' : 'Generate Flashcards'}</span>
          </button>
        </div>
      </div>

      {error && (
        <ErrorBanner
          error={error}
          retryDisabled={isLoading}
          onRetry={hasNotes ? onGenerate : undefined}
        />
      )}

      {isLoading && (
        <LoadingState
          title="Creating personalized flashcards..."
          subtitle={`Adapting key concepts from your notes for ${profile.educationLevel} in ${profile.preferredLanguage}.`}
        />
      )}

      {!isLoading && !error && data?.needsMoreInfo && (
        <ClarificationBanner
          message={
            data.clarificationMessage ||
            'Please provide slightly more detailed study notes so we can generate accurate flashcards.'
          }
          onGoToNotes={onGoToDashboard}
        />
      )}

      {/* Empty State when no flashcards generated yet */}
      {!isLoading && !error && !data && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Layers className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">
            {hasNotes ? 'Ready to build your flashcard deck' : 'No study notes added yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-600">
            {hasNotes
              ? 'Click "Generate Flashcards" above to turn your pasted notes into interactive front-and-back study cards.'
              : 'Head back to the Dashboard to paste your study notes or load a sample lesson, then return here to study.'}
          </p>
          <div className="mt-5">
            {hasNotes ? (
              <button
                type="button"
                onClick={onGenerate}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Generate Flashcards</span>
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

      {/* Active Flashcard Deck */}
      {!isLoading && data && !data.needsMoreInfo && cardsOrder.length > 0 && (
        <div className="space-y-5">
          {/* Deck Toolbar & Mastery Summary */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-4 text-sm">
              <span className="font-semibold text-slate-900 tabular-nums">
                {visibleCards.length > 0
                  ? `Card ${currentIndex + 1} of ${visibleCards.length}`
                  : '0 cards in filter'}
              </span>
              <span className="text-slate-300" aria-hidden="true">
                |
              </span>
              <span className="text-xs font-medium text-emerald-700 tabular-nums">
                Known: {knownCount}
              </span>
              <span className="text-xs font-medium text-amber-700 tabular-nums">
                Need Practice: {practiceCount}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-slate-100 p-1" role="group" aria-label="Filter cards">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filterMode === 'all'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  All ({cardsOrder.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('practice')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filterMode === 'practice'
                      ? 'bg-white text-amber-800 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Need Practice ({practiceCount})
                </button>
              </div>

              <button
                type="button"
                onClick={handleShuffle}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Shuffle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Shuffle Cards</span>
              </button>
            </div>
          </div>

          {visibleCards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No cards are currently marked as &ldquo;Need Practice&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setFilterMode('all')}
                className="mt-3 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                Show All Flashcards
              </button>
            </div>
          ) : (
            <>
              {/* Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full rounded-full bg-indigo-600 transition-all duration-200"
                  style={{ width: `${((currentIndex + 1) / visibleCards.length) * 100}%` }}
                />
              </div>

              {/* Main Card */}
              {currentCard && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      {showAnswer ? 'Answer & Explanation' : 'Question'}
                      {' · '}
                      {currentCard.sourceStatus === 'from_notes'
                        ? 'From your notes'
                        : 'Supplementary context'}
                    </span>
                    {masteryMap[currentCard.id] && (
                      <span
                        className={`font-semibold ${
                          masteryMap[currentCard.id] === 'known'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {masteryMap[currentCard.id] === 'known'
                          ? 'Marked: I Know This'
                          : 'Marked: Need Practice'}
                      </span>
                    )}
                  </div>

                  <div className="mt-5 min-h-[160px] flex flex-col justify-center">
                    <h2 className="text-xl font-bold leading-snug text-slate-900 sm:text-2xl">
                      {currentCard.question}
                    </h2>

                    {showAnswer && (
                      <div className="mt-6 border-t border-slate-100 pt-5 space-y-3">
                        <div>
                          <p className="text-xs font-semibold text-indigo-700">Answer</p>
                          <p className="mt-1 text-base font-medium leading-relaxed text-slate-900">
                            {currentCard.answer}
                          </p>
                        </div>
                        {currentCard.explanation && (
                          <div className="rounded-xl bg-slate-50 p-4">
                            <p className="text-xs font-semibold text-slate-600">Explanation</p>
                            <p className="mt-1 text-sm leading-relaxed text-slate-700">
                              {currentCard.explanation}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Actions */}
                  <div className="mt-6 flex flex-col gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handlePrev}
                        disabled={visibleCards.length <= 1}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        <span>Previous Card</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowAnswer((prev) => !prev)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
                      >
                        {showAnswer ? (
                          <>
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                            <span>Hide Answer</span>
                          </>
                        ) : (
                          <>
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            <span>Show Answer</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={handleNext}
                        disabled={visibleCards.length <= 1}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <span>Next Card</span>
                        <ArrowRight className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleMarkStatus('practice')}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          masteryMap[currentCard.id] === 'practice'
                            ? 'border-amber-600 bg-amber-50 text-amber-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50/50'
                        }`}
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Need Practice</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMarkStatus('known')}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                          masteryMap[currentCard.id] === 'known'
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/50'
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>I Know This</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {data.supplementaryNote && (
                <p className="text-xs leading-relaxed text-slate-500">
                  <span className="font-semibold text-slate-700">Note on sources:</span>{' '}
                  {data.supplementaryNote}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
