/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DashboardSection } from './components/DashboardSection';
import { ExplainSection } from './components/ExplainSection';
import { FlashcardsSection } from './components/FlashcardsSection';
import { Header } from './components/Header';
import { LandingPage } from './components/LandingPage';
import { LearnImproveProveSection } from './components/LearnImproveProveSection';
import {
  LearningProfileForm,
  ProfileSummaryBar,
} from './components/LearningProfileForm';
import { QuizSection } from './components/QuizSection';
import { VisualLearningSection } from './components/VisualLearningSection';
import {
  fetchDependencyMap,
  fetchFlashcards,
  fetchGeneratedNotes,
  fetchHealth,
  fetchQuiz,
  fetchTopicExplanation,
  fetchVisualDiagram,
  toApiErrorInfo,
} from './services/apiClient';
import type {
  ApiErrorInfo,
  DependencyMapResponse,
  DiagramType,
  FlashcardsResponse,
  GeneratedNotesResponse,
  LearningProfile,
  PreferredLanguage,
  QuestionAttemptRecord,
  QuizMode,
  QuizResponse,
  QuizSessionSummary,
  StudySection,
  TopicExplanationResponse,
  UploadedDocumentMeta,
  VisualLearningResponse,
} from './types/study';
import {
  clearStudyHistoryStorage,
  computeLearningDna,
  computeMistakeMemory,
  loadStudyHistory,
  saveStudyHistory,
  type PersistedStudyHistory,
} from './utils/learningAnalytics';

const PROFILE_STORAGE_KEY = 'smartstudy_learning_profile_v1';

const DEFAULT_PROFILE: LearningProfile = {
  educationLevel: 'Class 10',
  examType: 'School Examination',
  subject: 'Science',
  preferredLanguage: 'English',
};

function loadSavedProfile(): LearningProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    const parsed = JSON.parse(raw) as Partial<LearningProfile>;
    if (
      parsed.educationLevel &&
      parsed.examType &&
      parsed.subject &&
      parsed.preferredLanguage
    ) {
      return parsed as LearningProfile;
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_PROFILE;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<StudySection>('landing');
  const [profile, setProfile] = useState<LearningProfile>(loadSavedProfile);
  const [isProfileModalOpen, setIsProfileModalOpen] = useState(false);

  const [notes, setNotes] = useState('');
  const [topicTitle, setTopicTitle] = useState('');
  const [uploadedDoc, setUploadedDoc] = useState<UploadedDocumentMeta | null>(null);
  const [maxUploadSizeMb, setMaxUploadSizeMb] = useState(10);
  const [notesError, setNotesError] = useState<string | null>(null);

  // AI Notes Generator state
  const [notesGenData, setNotesGenData] = useState<GeneratedNotesResponse | null>(null);
  const [notesGenLoading, setNotesGenLoading] = useState(false);
  const [notesGenError, setNotesGenError] = useState<ApiErrorInfo | null>(null);
  const [lastGeneratedTopic, setLastGeneratedTopic] = useState('');

  // Flashcards state
  const [flashcardsData, setFlashcardsData] = useState<FlashcardsResponse | null>(null);
  const [flashcardsLoading, setFlashcardsLoading] = useState(false);
  const [flashcardsError, setFlashcardsError] = useState<ApiErrorInfo | null>(null);

  // Quiz state
  const [quizCount, setQuizCount] = useState<5 | 10>(5);
  const [quizData, setQuizData] = useState<QuizResponse | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState<ApiErrorInfo | null>(null);

  // Explain topic state
  const [explainData, setExplainData] = useState<TopicExplanationResponse | null>(null);
  const [explainLoading, setExplainLoading] = useState(false);
  const [explainError, setExplainError] = useState<ApiErrorInfo | null>(null);

  // Visual learning state
  const [diagramType, setDiagramType] = useState<DiagramType>('flowchart');
  const [visualData, setVisualData] = useState<VisualLearningResponse | null>(null);
  const [visualLoading, setVisualLoading] = useState(false);
  const [visualError, setVisualError] = useState<ApiErrorInfo | null>(null);

  // Learn, Improve & Prove state (Learning DNA, Mistake Memory, Knowledge Dependency Map)
  const [studyHistory, setStudyHistory] = useState<PersistedStudyHistory>(loadStudyHistory);
  const [dependencyMapData, setDependencyMapData] = useState<DependencyMapResponse | null>(null);
  const [dependencyMapLoading, setDependencyMapLoading] = useState(false);
  const [dependencyMapError, setDependencyMapError] = useState<ApiErrorInfo | null>(null);

  // Synchronous in-flight locks to guarantee duplicate clicks never fire concurrent requests
  const inFlightRef = useRef({
    notes: false,
    flashcards: false,
    quiz: false,
    explain: false,
    visual: false,
    dependencyMap: false,
  });

  useEffect(() => {
    fetchHealth()
      .then((h) => {
        if (typeof h.maxUploadSizeMb === 'number' && h.maxUploadSizeMb > 0) {
          setMaxUploadSizeMb(h.maxUploadSizeMb);
        }
      })
      .catch(() => {
        // Use default 10 MB limit if health check fails transiently
      });
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage write errors
    }
  }, [profile]);

  useEffect(() => {
    saveStudyHistory(studyHistory);
  }, [studyHistory]);

  const dna = useMemo(
    () => computeLearningDna(studyHistory.attempts, studyHistory.sessions),
    [studyHistory.attempts, studyHistory.sessions]
  );

  const mistakeMemory = useMemo(
    () => computeMistakeMemory(studyHistory.attempts, dna, dependencyMapData),
    [studyHistory.attempts, dna, dependencyMapData]
  );

  const handleRecordAnswer = useCallback((record: QuestionAttemptRecord) => {
    setStudyHistory((prev) => ({
      ...prev,
      attempts: [...prev.attempts, record],
    }));
  }, []);

  const handleQuizCompleted = useCallback((summary: QuizSessionSummary) => {
    setStudyHistory((prev) => {
      if (prev.sessions.some((s) => s.id === summary.id)) {
        return prev;
      }
      return {
        ...prev,
        sessions: [...prev.sessions, summary],
      };
    });
  }, []);

  const handleClearStudyHistory = useCallback(() => {
    clearStudyHistoryStorage();
    setStudyHistory({ attempts: [], sessions: [] });
  }, []);

  const resetGeneratedStudyData = useCallback(() => {
    setFlashcardsData(null);
    setFlashcardsError(null);
    setQuizData(null);
    setQuizError(null);
    setExplainData(null);
    setExplainError(null);
    setVisualData(null);
    setVisualError(null);
    setDependencyMapData(null);
    setDependencyMapError(null);
  }, []);

  const handleSaveProfile = useCallback(
    (next: LearningProfile) => {
      const changed =
        next.educationLevel !== profile.educationLevel ||
        next.examType !== profile.examType ||
        next.subject !== profile.subject ||
        next.preferredLanguage !== profile.preferredLanguage;
      setProfile(next);
      if (changed) {
        resetGeneratedStudyData();
      }
    },
    [profile, resetGeneratedStudyData]
  );

  const handleQuickLanguageChange = useCallback(
    (preferredLanguage: PreferredLanguage) => {
      if (preferredLanguage === profile.preferredLanguage) return;
      handleSaveProfile({ ...profile, preferredLanguage });
    },
    [profile, handleSaveProfile]
  );

  const handleNotesChange = useCallback(
    (next: string) => {
      setNotes(next);
      resetGeneratedStudyData();
    },
    [resetGeneratedStudyData]
  );

  const handleClearGeneratedNotesState = useCallback(() => {
    setNotesGenData(null);
    setNotesGenError(null);
    setLastGeneratedTopic('');
  }, []);

  const runAiNotesGeneration = useCallback(
    async (topic: string) => {
      if (inFlightRef.current.notes) return;
      const cleanTopic = topic.trim();
      if (!cleanTopic) {
        setNotesGenError({ message: 'Please enter a topic name to generate study notes.' });
        return;
      }

      inFlightRef.current.notes = true;
      setNotesGenLoading(true);
      setNotesGenError(null);
      try {
        const result = await fetchGeneratedNotes({
          topic: cleanTopic,
          profile,
        });
        setNotesGenData(result);
        if (!result.needsMoreInfo && result.formattedText.trim()) {
          setLastGeneratedTopic(cleanTopic);
          setNotes(result.formattedText);
          setTopicTitle(result.topicTitle || cleanTopic);
          setUploadedDoc(null);
          setNotesError(null);
          resetGeneratedStudyData();
        }
      } catch (err) {
        setNotesGenError(
          toApiErrorInfo(err, 'Unable to generate study notes right now. Please try again.')
        );
      } finally {
        inFlightRef.current.notes = false;
        setNotesGenLoading(false);
      }
    },
    [profile, resetGeneratedStudyData]
  );

  const runFlashcardsGeneration = useCallback(async () => {
    if (inFlightRef.current.flashcards) return;
    if (!notes.trim()) {
      setFlashcardsError({
        message: 'Please paste your study notes or upload a document on the Dashboard first.',
      });
      return;
    }

    inFlightRef.current.flashcards = true;
    setFlashcardsLoading(true);
    setFlashcardsError(null);
    try {
      const result = await fetchFlashcards({
        notes: notes.trim(),
        topicTitle: topicTitle.trim() || undefined,
        profile,
      });
      setFlashcardsData(result);
    } catch (err) {
      setFlashcardsError(
        toApiErrorInfo(err, 'Unable to generate flashcards. Please try again.')
      );
    } finally {
      inFlightRef.current.flashcards = false;
      setFlashcardsLoading(false);
    }
  }, [notes, topicTitle, profile]);

  const runQuizGeneration = useCallback(
    async (countOverride?: 5 | 10, mode: QuizMode = 'standard', focusConcepts?: string[]) => {
      if (inFlightRef.current.quiz) return;
      const targetCount = countOverride ?? quizCount;
      if (!notes.trim()) {
        setQuizError({
          message: 'Please paste your study notes or upload a document on the Dashboard first.',
        });
        return;
      }

      inFlightRef.current.quiz = true;
      setQuizLoading(true);
      setQuizError(null);
      try {
        const result = await fetchQuiz({
          notes: notes.trim(),
          topicTitle: topicTitle.trim() || undefined,
          questionCount: targetCount,
          focusConcepts: focusConcepts && focusConcepts.length > 0 ? focusConcepts : undefined,
          quizMode: mode,
          profile,
        });
        setQuizData(result);
      } catch (err) {
        setQuizError(
          toApiErrorInfo(err, 'Unable to generate practice quiz. Please try again.')
        );
      } finally {
        inFlightRef.current.quiz = false;
        setQuizLoading(false);
      }
    },
    [notes, topicTitle, quizCount, profile]
  );

  const runDependencyMapGeneration = useCallback(
    async (topicOverride?: string) => {
      if (inFlightRef.current.dependencyMap) return;
      const effectiveTopic = (topicOverride ?? topicTitle).trim();
      if (!notes.trim() && !effectiveTopic) {
        setDependencyMapError({
          message: 'Please enter a topic or add study notes first to build a dependency map.',
        });
        return;
      }

      inFlightRef.current.dependencyMap = true;
      setDependencyMapLoading(true);
      setDependencyMapError(null);
      try {
        const weakConcepts = [...dna.revisitConcepts, ...dna.practiceConcepts]
          .map((c) => c.conceptLabel)
          .slice(0, 6);
        const result = await fetchDependencyMap({
          topic: effectiveTopic || undefined,
          notes: notes.trim() || undefined,
          weakConcepts: weakConcepts.length > 0 ? weakConcepts : undefined,
          profile,
        });
        setDependencyMapData(result);
      } catch (err) {
        setDependencyMapError(
          toApiErrorInfo(err, 'Unable to build Knowledge Dependency Map right now.')
        );
      } finally {
        inFlightRef.current.dependencyMap = false;
        setDependencyMapLoading(false);
      }
    },
    [notes, topicTitle, dna.revisitConcepts, dna.practiceConcepts, profile]
  );

  const handleStartTargetedQuiz = useCallback(
    (mode: QuizMode, focusConcepts: string[]) => {
      setActiveSection('quiz');
      void runQuizGeneration(5, mode, focusConcepts);
    },
    [runQuizGeneration]
  );

  const runTopicExplanation = useCallback(
    async (topic: string, simplifyMore = false) => {
      if (inFlightRef.current.explain) return;
      if (!topic.trim()) {
        setExplainError({ message: 'Please enter a topic name to explain.' });
        return;
      }

      inFlightRef.current.explain = true;
      setExplainLoading(true);
      setExplainError(null);
      try {
        const result = await fetchTopicExplanation({
          topic: topic.trim(),
          notes: notes.trim() || undefined,
          simplifyMore,
          profile,
        });
        setExplainData(result);
      } catch (err) {
        setExplainError(
          toApiErrorInfo(err, 'Unable to explain this topic right now.')
        );
      } finally {
        inFlightRef.current.explain = false;
        setExplainLoading(false);
      }
    },
    [notes, profile]
  );

  const runVisualGeneration = useCallback(
    async (type: DiagramType, topicOverride?: string) => {
      if (inFlightRef.current.visual) return;
      const effectiveTopic = (topicOverride ?? topicTitle).trim();
      if (!notes.trim() && !effectiveTopic) {
        setVisualError({
          message: 'Please paste study notes, upload a document, or enter a topic first.',
        });
        return;
      }

      inFlightRef.current.visual = true;
      setVisualLoading(true);
      setVisualError(null);
      try {
        const result = await fetchVisualDiagram({
          diagramType: type,
          topic: effectiveTopic || undefined,
          notes: notes.trim() || undefined,
          profile,
        });
        setVisualData(result);
      } catch (err) {
        setVisualError(
          toApiErrorInfo(err, 'Unable to generate visual diagram right now.')
        );
      } finally {
        inFlightRef.current.visual = false;
        setVisualLoading(false);
      }
    },
    [notes, topicTitle, profile]
  );

  const handleGenerateStudyMaterial = () => {
    if (inFlightRef.current.flashcards) return;
    const trimmed = notes.trim();
    if (!trimmed) {
      setNotesError('Please paste your study notes or upload a document first.');
      return;
    }
    if (trimmed.length < 20) {
      setNotesError(
        'Your study text looks very short. Please paste at least a couple of sentences or upload a document so SmartStudy AI can build accurate material.'
      );
      return;
    }
    setNotesError(null);
    setActiveSection('flashcards');
    void runFlashcardsGeneration();
  };

  // Only triggers the single requested feature (never generates all 4 tools at once)
  const handleSelectTool = (section: StudySection) => {
    setActiveSection(section);
    if (section === 'flashcards' && notes.trim() && !flashcardsData && !inFlightRef.current.flashcards) {
      void runFlashcardsGeneration();
    } else if (section === 'quiz' && notes.trim() && !quizData && !inFlightRef.current.quiz) {
      void runQuizGeneration(quizCount);
    } else if (
      section === 'visual' &&
      (notes.trim() || topicTitle.trim()) &&
      !visualData &&
      !inFlightRef.current.visual
    ) {
      void runVisualGeneration(diagramType, topicTitle.trim());
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <Header
        activeSection={activeSection}
        onNavigate={setActiveSection}
        onOpenProfile={() => setIsProfileModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        {activeSection === 'landing' && (
          <LandingPage
            onStartLearning={() => setActiveSection('dashboard')}
            onJumpToTool={(section) => setActiveSection(section)}
          />
        )}

        {activeSection !== 'landing' && activeSection !== 'dashboard' && (
          <div className="mb-6">
            <ProfileSummaryBar
              profile={profile}
              onEdit={() => setIsProfileModalOpen(true)}
              onQuickLanguageChange={handleQuickLanguageChange}
            />
          </div>
        )}

        {activeSection === 'dashboard' && (
          <DashboardSection
            profile={profile}
            onSaveProfile={handleSaveProfile}
            notes={notes}
            onNotesChange={handleNotesChange}
            topicTitle={topicTitle}
            onTopicTitleChange={setTopicTitle}
            uploadedDoc={uploadedDoc}
            onUploadedDocChange={setUploadedDoc}
            maxUploadSizeMb={maxUploadSizeMb}
            notesError={notesError}
            onClearNotesError={() => setNotesError(null)}
            notesGenData={notesGenData}
            notesGenLoading={notesGenLoading}
            notesGenError={notesGenError}
            lastGeneratedTopic={lastGeneratedTopic}
            onGenerateNotesWithAi={(topic) => void runAiNotesGeneration(topic)}
            onClearGeneratedNotesState={handleClearGeneratedNotesState}
            onGenerateStudyMaterial={handleGenerateStudyMaterial}
            onSelectTool={handleSelectTool}
            isGeneratingFromDashboard={flashcardsLoading}
            dna={dna}
          />
        )}

        {activeSection === 'flashcards' && (
          <FlashcardsSection
            profile={profile}
            notes={notes}
            topicTitle={topicTitle}
            data={flashcardsData}
            isLoading={flashcardsLoading}
            error={flashcardsError}
            onGenerate={() => void runFlashcardsGeneration()}
            onGoToDashboard={() => setActiveSection('dashboard')}
          />
        )}

        {activeSection === 'quiz' && (
          <QuizSection
            profile={profile}
            notes={notes}
            topicTitle={topicTitle}
            questionCount={quizCount}
            onChangeQuestionCount={setQuizCount}
            data={quizData}
            isLoading={quizLoading}
            error={quizError}
            onGenerate={(countOverride, mode, focusConcepts) =>
              void runQuizGeneration(countOverride, mode, focusConcepts)
            }
            onGoToDashboard={() => setActiveSection('dashboard')}
            onAnswerSubmitted={handleRecordAnswer}
            onQuizCompleted={handleQuizCompleted}
            onOpenLearnImproveProve={() => setActiveSection('learn-improve-prove')}
          />
        )}

        {activeSection === 'explain' && (
          <ExplainSection
            profile={profile}
            notes={notes}
            topicTitle={topicTitle}
            suggestedTopics={flashcardsData?.suggestedTopics ?? []}
            data={explainData}
            isLoading={explainLoading}
            error={explainError}
            onExplain={(topic, simplifyMore) => void runTopicExplanation(topic, simplifyMore)}
          />
        )}

        {activeSection === 'visual' && (
          <VisualLearningSection
            profile={profile}
            notes={notes}
            topicTitle={topicTitle}
            diagramType={diagramType}
            onChangeDiagramType={(nextType, topicOverride) => {
              if (inFlightRef.current.visual) return;
              setDiagramType(nextType);
              const targetTopic = (topicOverride ?? topicTitle).trim();
              if (notes.trim() || targetTopic) {
                void runVisualGeneration(nextType, targetTopic);
              }
            }}
            data={visualData}
            isLoading={visualLoading}
            error={visualError}
            onGenerate={(type, topicOverride) => void runVisualGeneration(type, topicOverride)}
            onGoToDashboard={() => setActiveSection('dashboard')}
          />
        )}

        {activeSection === 'learn-improve-prove' && (
          <LearnImproveProveSection
            profile={profile}
            notes={notes}
            topicTitle={topicTitle}
            dna={dna}
            mistakeMemory={mistakeMemory}
            sessions={studyHistory.sessions}
            dependencyMap={dependencyMapData}
            dependencyMapLoading={dependencyMapLoading}
            dependencyMapError={dependencyMapError}
            onGenerateDependencyMap={(topicOverride) => void runDependencyMapGeneration(topicOverride)}
            explainData={explainData}
            explainLoading={explainLoading}
            explainError={explainError}
            onExplainConcept={(concept, simplifyMore) => void runTopicExplanation(concept, simplifyMore)}
            visualData={visualData}
            visualLoading={visualLoading}
            visualError={visualError}
            onGenerateConceptVisual={(type, concept) => void runVisualGeneration(type, concept)}
            quizLoading={quizLoading}
            onStartTargetedQuiz={handleStartTargetedQuiz}
            onGoToDashboard={() => setActiveSection('dashboard')}
            onClearHistory={handleClearStudyHistory}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>SmartStudy AI · Your Personal AI Learning Assistant</span>
          <span>
            Supports English, Hindi &amp; Hinglish across Class 1–12, College, and Competitive Exams
          </span>
        </div>
      </footer>

      <LearningProfileForm
        profile={profile}
        onSaveProfile={handleSaveProfile}
        isModalOpen={isProfileModalOpen}
        onCloseModal={() => setIsProfileModalOpen(false)}
      />
    </div>
  );
}
