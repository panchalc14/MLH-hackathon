import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Brain,
  Check,
  Eraser,
  FileText,
  FileUp,
  GitBranch,
  HelpCircle,
  Info,
  Layers,
  Lightbulb,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { SAMPLE_NOTES, type SampleNotePreset } from '../data/sampleNotes';
import { toApiErrorInfo, uploadDocumentForExtraction } from '../services/apiClient';
import type {
  ApiErrorInfo,
  EducationLevel,
  ExamType,
  GeneratedNotesResponse,
  LearningDnaSummary,
  LearningProfile,
  PreferredLanguage,
  StudySection,
  Subject,
  UploadedDocumentMeta,
} from '../types/study';
import { EDUCATION_LEVELS, EXAM_TYPES, LANGUAGES, SUBJECTS } from './LearningProfileForm';
import { ClarificationBanner, ErrorBanner, LoadingState } from './StateMessage';

const MAX_NOTES_CHARS = 40000;
const ACCEPTED_EXTENSIONS = ['.pdf', '.doc', '.docx', '.ppt', '.pptx'];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

interface DashboardSectionProps {
  profile: LearningProfile;
  onSaveProfile: (next: LearningProfile) => void;
  notes: string;
  onNotesChange: (next: string) => void;
  topicTitle: string;
  onTopicTitleChange: (next: string) => void;
  uploadedDoc: UploadedDocumentMeta | null;
  onUploadedDocChange: (meta: UploadedDocumentMeta | null) => void;
  maxUploadSizeMb: number;
  notesError: string | null;
  onClearNotesError: () => void;
  notesGenData: GeneratedNotesResponse | null;
  notesGenLoading: boolean;
  notesGenError: ApiErrorInfo | null;
  lastGeneratedTopic: string;
  onGenerateNotesWithAi: (topic: string) => void;
  onClearGeneratedNotesState: () => void;
  onGenerateStudyMaterial: () => void;
  onSelectTool: (section: StudySection) => void;
  isGeneratingFromDashboard: boolean;
  dna?: LearningDnaSummary;
}

const TOOL_CARDS: {
  id: StudySection;
  title: string;
  description: string;
  actionLabel: string;
  icon: typeof Layers;
  accentClass: string;
}[] = [
  {
    id: 'flashcards',
    title: 'Generate Flashcards',
    description:
      'Turn your notes into front-and-back study cards with shuffle, progress tracking, and practice filters.',
    actionLabel: 'Open Flashcards',
    icon: Layers,
    accentClass: 'bg-indigo-50 text-indigo-600',
  },
  {
    id: 'quiz',
    title: 'Practice Quiz',
    description:
      'Test yourself with 5 or 10 multiple-choice questions, instant answer explanations, and score review.',
    actionLabel: 'Start Practice Quiz',
    icon: HelpCircle,
    accentClass: 'bg-blue-50 text-blue-600',
  },
  {
    id: 'explain',
    title: 'Explain a Topic',
    description:
      'Get step-by-step explanations with everyday examples tailored to your class, plus one-click simplification.',
    actionLabel: 'Explain a Topic',
    icon: Lightbulb,
    accentClass: 'bg-violet-50 text-violet-600',
  },
  {
    id: 'visual',
    title: 'Visual Learning',
    description:
      'Transform complex processes and chapters into clean Flowcharts and Mind Maps rendered right in your browser.',
    actionLabel: 'Create Visual Diagram',
    icon: GitBranch,
    accentClass: 'bg-sky-50 text-sky-600',
  },
];

export function DashboardSection({
  profile,
  onSaveProfile,
  notes,
  onNotesChange,
  topicTitle,
  onTopicTitleChange,
  uploadedDoc,
  onUploadedDocChange,
  maxUploadSizeMb,
  notesError,
  onClearNotesError,
  notesGenData,
  notesGenLoading,
  notesGenError,
  lastGeneratedTopic,
  onGenerateNotesWithAi,
  onClearGeneratedNotesState,
  onGenerateStudyMaterial,
  onSelectTool,
  isGeneratingFromDashboard,
  dna,
}: DashboardSectionProps) {
  const [profileSavedToast, setProfileSavedToast] = useState(false);
  const [inputMode, setInputMode] = useState<'paste' | 'upload' | 'ai'>(() => {
    if (uploadedDoc) return 'upload';
    if (notesGenData || lastGeneratedTopic) return 'ai';
    return 'paste';
  });
  const [aiTopicInput, setAiTopicInput] = useState(
    () => lastGeneratedTopic || topicTitle || ''
  );
  const [aiTopicValidationError, setAiTopicValidationError] = useState<string | null>(null);
  const [isExtractingFile, setIsExtractingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleProfileFieldChange = <K extends keyof LearningProfile>(
    key: K,
    value: LearningProfile[K]
  ) => {
    onSaveProfile({ ...profile, [key]: value });
    setProfileSavedToast(true);
    window.setTimeout(() => setProfileSavedToast(false), 1400);
  };

  const handleLoadSample = (preset: SampleNotePreset) => {
    onSaveProfile(preset.profile);
    onTopicTitleChange(preset.topicTitle);
    onNotesChange(preset.notes);
    onUploadedDocChange(null);
    onClearGeneratedNotesState();
    setAiTopicValidationError(null);
    setUploadError(null);
    setInputMode('paste');
    onClearNotesError();
  };

  const handleClearNotes = () => {
    onNotesChange('');
    onTopicTitleChange('');
    onUploadedDocChange(null);
    onClearGeneratedNotesState();
    setAiTopicInput('');
    setAiTopicValidationError(null);
    setUploadError(null);
    onClearNotesError();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = () => {
    onUploadedDocChange(null);
    onNotesChange('');
    onClearGeneratedNotesState();
    setUploadError(null);
    onClearNotesError();
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleSwitchMode = (nextMode: 'paste' | 'upload' | 'ai') => {
    setInputMode(nextMode);
    if (nextMode === 'ai' && !aiTopicInput.trim() && topicTitle.trim()) {
      setAiTopicInput(topicTitle.trim());
    }
    setAiTopicValidationError(null);
  };

  const handleGenerateAiNotesClick = () => {
    if (notesGenLoading) return;
    const trimmed = aiTopicInput.trim();
    if (!trimmed) {
      setAiTopicValidationError('Please enter a topic name to generate study notes.');
      return;
    }
    setAiTopicValidationError(null);
    onClearNotesError();
    onGenerateNotesWithAi(trimmed);
  };

  const processSelectedFile = async (file: File) => {
    if (isExtractingFile) return;
    setUploadError(null);
    onClearNotesError();

    const lowerName = file.name.toLowerCase();
    const hasValidExt = ACCEPTED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      setUploadError(
        `Unsupported file "${file.name}". Please upload a PDF (.pdf), Word (.doc, .docx), or PowerPoint (.ppt, .pptx) file.`
      );
      return;
    }

    if (file.size === 0) {
      setUploadError(`"${file.name}" is empty (0 bytes). Please choose a valid study document.`);
      return;
    }

    const maxBytes = maxUploadSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setUploadError(
        `"${file.name}" (${formatFileSize(file.size)}) exceeds the ${maxUploadSizeMb} MB limit.`
      );
      return;
    }

    setIsExtractingFile(true);
    try {
      const result = await uploadDocumentForExtraction(file);
      onUploadedDocChange({
        fileName: result.fileName,
        fileSize: result.fileSize,
        extension: result.extension,
        charCount: result.charCount,
        wordCount: result.wordCount,
        unitLabel: result.unitLabel,
        unitCount: result.unitCount,
        wasTruncated: result.wasTruncated,
        originalCharCount: result.originalCharCount,
      });
      onClearGeneratedNotesState();
      onNotesChange(result.extractedText);
      if (!topicTitle.trim()) {
        const baseName = result.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (baseName) {
          onTopicTitleChange(baseName);
        }
      }
    } catch (err) {
      const info = toApiErrorInfo(err, 'Could not extract readable text from this file.');
      setUploadError(info.message);
      onUploadedDocChange(null);
    } finally {
      setIsExtractingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void processSelectedFile(file);
    }
  };

  const wordCount = notes.trim() ? notes.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-blue-50/50 p-6 sm:p-8">
        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-wide text-indigo-700">
            SmartStudy AI · Personal Learning Assistant
          </p>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl text-balance">
            Turn your study notes, uploaded files, or any topic into flashcards, quizzes, explanations, and visual diagrams.
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
            Set your class or competitive exam profile, then paste notes, upload a PDF/Word/PowerPoint
            document, or generate structured notes from a topic in{' '}
            <span className="font-medium text-slate-800">English, Hindi, or Hinglish</span>.
          </p>
        </div>
      </section>

      {/* Main 2-Column Workspace: Learning Profile + Notes / File Input */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {/* Step 1: Learning Profile */}
        <section
          aria-labelledby="profile-section-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 id="profile-section-heading" className="text-lg font-bold text-slate-900">
                1. Learning Profile
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Personalizes difficulty, vocabulary, and language.
              </p>
            </div>
            {profileSavedToast && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Saved
              </span>
            )}
          </div>

          <div className="mt-5 space-y-4">
            <div>
              <label htmlFor="dash-education" className="block text-sm font-medium text-slate-800">
                Education Level
              </label>
              <select
                id="dash-education"
                value={profile.educationLevel}
                onChange={(e) =>
                  handleProfileFieldChange('educationLevel', e.target.value as EducationLevel)
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              >
                {EDUCATION_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {level}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dash-exam" className="block text-sm font-medium text-slate-800">
                Exam Type
              </label>
              <select
                id="dash-exam"
                value={profile.examType}
                onChange={(e) => handleProfileFieldChange('examType', e.target.value as ExamType)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              >
                {EXAM_TYPES.map((exam) => (
                  <option key={exam} value={exam}>
                    {exam}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="dash-subject" className="block text-sm font-medium text-slate-800">
                Subject
              </label>
              <select
                id="dash-subject"
                value={profile.subject}
                onChange={(e) => handleProfileFieldChange('subject', e.target.value as Subject)}
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              >
                {SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-slate-800">Preferred Language</span>
              <div
                className="mt-2 grid grid-cols-3 gap-2"
                role="group"
                aria-label="Preferred Language"
              >
                {LANGUAGES.map((lang) => {
                  const selected = profile.preferredLanguage === lang.value;
                  return (
                    <button
                      key={lang.value}
                      type="button"
                      onClick={() =>
                        handleProfileFieldChange('preferredLanguage', lang.value as PreferredLanguage)
                      }
                      className={`rounded-xl border px-3 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                        selected
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-white'
                      }`}
                    >
                      {lang.value}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-500">
                {profile.preferredLanguage === 'Hinglish'
                  ? 'Outputs natural Hindi + English mixed in Roman script.'
                  : profile.preferredLanguage === 'Hindi'
                    ? 'Outputs study materials in clear Hindi (Devanagari script).'
                    : 'Outputs study materials in clear standard English.'}
              </p>
            </div>
          </div>
        </section>

        {/* Step 2: Notes Input, Upload Files, or Generate Notes with AI */}
        <section
          aria-labelledby="notes-section-heading"
          className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 id="notes-section-heading" className="text-lg font-bold text-slate-900">
                2. Add Study Material
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Paste notes, upload PDF/Word/PowerPoint files, or generate structured notes with AI.
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
              <span>{wordCount} words</span>
              <span aria-hidden="true">·</span>
              <span>
                {notes.length.toLocaleString()} / {MAX_NOTES_CHARS.toLocaleString()} chars
              </span>
            </div>
          </div>

          <div className="mt-4 space-y-4">
            {/* Mode Switcher: Paste Notes | Upload Files | Generate Notes with AI */}
            <div
              className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1"
              role="tablist"
              aria-label="Study material input method"
            >
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'paste'}
                onClick={() => handleSwitchMode('paste')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inputMode === 'paste'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Paste Notes</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'upload'}
                onClick={() => handleSwitchMode('upload')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inputMode === 'upload'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Upload Files</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={inputMode === 'ai'}
                onClick={() => handleSwitchMode('ai')}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  inputMode === 'ai'
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Generate Notes with AI</span>
              </button>
            </div>

            {/* Optional Topic Title (shown for Paste and Upload modes) */}
            {inputMode !== 'ai' && (
              <div>
                <label htmlFor="topic-title-input" className="block text-sm font-medium text-slate-800">
                  Topic Title <span className="font-normal text-slate-400">(Optional)</span>
                </label>
                <input
                  id="topic-title-input"
                  type="text"
                  value={topicTitle}
                  onChange={(e) => onTopicTitleChange(e.target.value)}
                  maxLength={200}
                  placeholder="e.g., Photosynthesis, DBMS Normalization, or Indus Valley Civilization"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
                />
              </div>
            )}

            {inputMode === 'upload' && (
              <div className="space-y-4">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx"
                  onChange={handleFileInputChange}
                  className="sr-only"
                  id="study-file-upload-input"
                />

                {!uploadedDoc ? (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={handleDrop}
                    className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                      isDragging
                        ? 'border-indigo-500 bg-indigo-50/60'
                        : 'border-slate-300 bg-slate-50/70'
                    }`}
                  >
                    <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
                      {isExtractingFile ? (
                        <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                      ) : (
                        <FileUp className="h-5 w-5" aria-hidden="true" />
                      )}
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-900">
                      {isExtractingFile
                        ? 'Extracting readable text from your document...'
                        : 'Drop your study document here, or choose a file'}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supports PDF (.pdf), Word (.doc, .docx), and PowerPoint (.ppt, .pptx) · Max{' '}
                      {maxUploadSizeMb} MB
                    </p>

                    <div className="mt-4">
                      <button
                        type="button"
                        disabled={isExtractingFile}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{isExtractingFile ? 'Extracting...' : 'Select File'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {uploadedDoc.fileName}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-600 tabular-nums">
                          {formatFileSize(uploadedDoc.fileSize)}
                          {' · '}
                          {uploadedDoc.extension.toUpperCase().replace('.', '')}
                          {uploadedDoc.unitCount
                            ? ` · ${uploadedDoc.unitCount} ${uploadedDoc.unitLabel}${uploadedDoc.unitCount === 1 ? '' : 's'}`
                            : ''}
                          {' · '}
                          {uploadedDoc.wordCount.toLocaleString()} words extracted
                        </p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isExtractingFile}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Replace</span>
                        </button>
                        <button
                          type="button"
                          disabled={isExtractingFile}
                          onClick={handleRemoveFile}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    {uploadedDoc.wasTruncated && (
                      <p className="mt-2.5 text-xs text-amber-800">
                        This document had {uploadedDoc.originalCharCount.toLocaleString()} characters
                        and was trimmed to {MAX_NOTES_CHARS.toLocaleString()} characters for study
                        generation.
                      </p>
                    )}
                  </div>
                )}

                {uploadError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-800"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" aria-hidden="true" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {(uploadedDoc || notes.trim().length > 0) && (
                  <div>
                    <div className="flex items-center justify-between">
                      <label
                        htmlFor="extracted-notes-textarea"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Extracted Text Preview{' '}
                        <span className="font-normal text-slate-500">(Editable before generating)</span>
                      </label>
                    </div>
                    <textarea
                      id="extracted-notes-textarea"
                      rows={7}
                      value={notes}
                      onChange={(e) => {
                        onNotesChange(e.target.value);
                        if (notesError) onClearNotesError();
                      }}
                      maxLength={MAX_NOTES_CHARS}
                      className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 focus:outline-none focus:ring-2 ${
                        notesError
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
                      }`}
                    />
                  </div>
                )}
              </div>
            )}

            {inputMode === 'paste' && (
              <div>
                <label htmlFor="study-notes-textarea" className="block text-sm font-medium text-slate-800">
                  Study Notes
                </label>
                <textarea
                  id="study-notes-textarea"
                  rows={8}
                  value={notes}
                  onChange={(e) => {
                    onNotesChange(e.target.value);
                    if (notesError) onClearNotesError();
                  }}
                  maxLength={MAX_NOTES_CHARS}
                  placeholder="Paste your textbook paragraphs, lecture notes, bullet points, or chapter summary here..."
                  className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                    notesError
                      ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                      : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
                  }`}
                />
              </div>
            )}

            {inputMode === 'ai' && (
              <div className="space-y-4">
                <div>
                  <label htmlFor="ai-notes-topic-input" className="block text-sm font-medium text-slate-800">
                    Topic Name <span className="font-normal text-slate-500">(Enter any topic — no notes needed)</span>
                  </label>
                  <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      id="ai-notes-topic-input"
                      type="text"
                      value={aiTopicInput}
                      onChange={(e) => {
                        setAiTopicInput(e.target.value);
                        if (aiTopicValidationError) setAiTopicValidationError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleGenerateAiNotesClick();
                        }
                      }}
                      maxLength={300}
                      placeholder="e.g., Photosynthesis, Mughal Empire, Quadratic Equations, or DBMS Normalization"
                      className={`w-full rounded-xl border bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        aiTopicValidationError
                          ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                          : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
                      }`}
                    />
                    <button
                      type="button"
                      disabled={notesGenLoading}
                      onClick={handleGenerateAiNotesClick}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
                    >
                      {notesGenLoading ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          <span>Generating...</span>
                        </>
                      ) : notesGenData && !notesGenData.needsMoreInfo && notes.trim() ? (
                        <>
                          <RefreshCw className="h-4 w-4" aria-hidden="true" />
                          <span>Regenerate Notes</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Generate Notes</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Tailored for{' '}
                    <span className="font-medium text-slate-700">
                      {profile.educationLevel} · {profile.subject} · {profile.examType} ·{' '}
                      {profile.preferredLanguage}
                    </span>
                  </p>
                  {aiTopicValidationError && (
                    <p role="alert" className="mt-1.5 text-xs font-medium text-rose-600">
                      {aiTopicValidationError}
                    </p>
                  )}
                </div>

                {notesGenLoading && (
                  <LoadingState
                    title={`Generating structured notes for "${aiTopicInput.trim()}"...`}
                    subtitle={`Preparing Introduction, Definitions, Concept Explanation, Key Points, Examples, Summary, and Important Questions in ${profile.preferredLanguage}.`}
                  />
                )}

                {!notesGenLoading && notesGenError && (
                  <ErrorBanner
                    error={notesGenError}
                    retryDisabled={notesGenLoading}
                    onRetry={handleGenerateAiNotesClick}
                  />
                )}

                {!notesGenLoading && notesGenData?.needsMoreInfo && (
                  <ClarificationBanner
                    message={
                      notesGenData.clarificationMessage ||
                      'Please enter a clearer or more specific study topic so SmartStudy AI can generate accurate notes.'
                    }
                  />
                )}

                {!notesGenLoading && notesGenData && !notesGenData.needsMoreInfo && notes.trim() && (
                  <div className="space-y-3">
                    <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900">
                          {notesGenData.topicTitle || aiTopicInput.trim()}
                        </p>
                        <span className="text-xs font-semibold text-indigo-700 tabular-nums">
                          7 structured sections ready
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        Introduction · Definitions · Concept Explanation · Key Points · Examples · Summary · Important Questions
                      </p>
                      {notesGenData.accuracyNote && (
                        <div className="flex items-start gap-2 border-t border-indigo-200/70 pt-2.5 text-xs text-slate-700">
                          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-600" aria-hidden="true" />
                          <span>{notesGenData.accuracyNote}</span>
                        </div>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="ai-generated-notes-textarea"
                        className="block text-sm font-medium text-slate-800"
                      >
                        Review &amp; Edit Generated Notes{' '}
                        <span className="font-normal text-slate-500">
                          (Saved automatically for Flashcards, Quizzes, Explanations &amp; Diagrams)
                        </span>
                      </label>
                      <textarea
                        id="ai-generated-notes-textarea"
                        rows={11}
                        value={notes}
                        onChange={(e) => {
                          onNotesChange(e.target.value);
                          if (notesError) onClearNotesError();
                        }}
                        maxLength={MAX_NOTES_CHARS}
                        className={`mt-1.5 w-full rounded-xl border bg-white px-3.5 py-3 text-sm leading-relaxed text-slate-900 focus:outline-none focus:ring-2 ${
                          notesError
                            ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/20'
                            : 'border-slate-300 focus:border-indigo-600 focus:ring-indigo-600/20'
                        }`}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {notesError && (
              <p role="alert" className="text-xs font-medium text-rose-600">
                {notesError}
              </p>
            )}

            {/* Quick Sample Notes */}
            <div className="pt-1">
              <p className="text-xs font-medium text-slate-500">Try a sample note to test quickly:</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {SAMPLE_NOTES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleLoadSample(preset)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50 hover:text-indigo-700"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={handleClearNotes}
                disabled={!notes && !topicTitle && !uploadedDoc && !aiTopicInput && !notesGenData}
                className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Eraser className="h-4 w-4" aria-hidden="true" />
                <span>Clear Notes</span>
              </button>

              <button
                type="button"
                onClick={onGenerateStudyMaterial}
                disabled={isGeneratingFromDashboard || isExtractingFile || notesGenLoading}
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>
                  {isGeneratingFromDashboard
                    ? 'Generating Study Material...'
                    : 'Generate Study Material'}
                </span>
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* AI Study Tools Section */}
      <section aria-labelledby="tools-section-heading">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 id="tools-section-heading" className="text-xl font-bold text-slate-900">
              3. AI Study Tools
            </h2>
            <p className="mt-0.5 text-sm text-slate-600">
              Choose any tool below to generate that specific study material from your pasted, uploaded, or AI-generated notes.
            </p>
          </div>
          <p className="text-xs text-slate-500">
            Adapting for <span className="font-semibold text-slate-700">{profile.educationLevel}</span> ·{' '}
            <span className="font-semibold text-slate-700">{profile.preferredLanguage}</span>
          </p>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TOOL_CARDS.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 transition-colors hover:border-indigo-200"
              >
                <div>
                  <div
                    className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${card.accentClass}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{card.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                    {card.description}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onSelectTool(card.id)}
                  className="mt-5 inline-flex w-full items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-800 transition-colors hover:border-indigo-600 hover:bg-indigo-600 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
                >
                  <span>{card.actionLabel}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Signature Loop: Learn, Improve & Prove */}
        <div className="mt-5 flex flex-col gap-4 rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50/60 via-white to-blue-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white">
              <Brain className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-xs font-semibold text-indigo-700">Signature Learning System</p>
              <h3 className="text-base font-bold text-slate-900">Learn, Improve &amp; Prove</h3>
              <p className="mt-0.5 text-sm text-slate-600">
                {dna && dna.totalQuestionsAttempted > 0
                  ? `${dna.overallScore}% overall accuracy across ${dna.totalQuestionsAttempted} questions · ${dna.revisitConcepts.length + dna.practiceConcepts.length} concepts to strengthen. View your Learning DNA, Knowledge Dependency Map, Mistake Memory, and Reassessment.`
                  : 'Track concept accuracy (Learning DNA), map prerequisites, review recurring mistakes, learn weak concepts, and prove improvement with a fresh reassessment.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onSelectTool('learn-improve-prove')}
            className="inline-flex items-center gap-2 self-start rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 whitespace-nowrap shrink-0 sm:self-center"
          >
            <span>Open Learn, Improve &amp; Prove</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    </div>
  );
}
