import { Check, Pencil, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  EducationLevel,
  ExamType,
  LearningProfile,
  PreferredLanguage,
  Subject,
} from '../types/study';

export const EDUCATION_LEVELS: EducationLevel[] = [
  'Class 1',
  'Class 2',
  'Class 3',
  'Class 4',
  'Class 5',
  'Class 6',
  'Class 7',
  'Class 8',
  'Class 9',
  'Class 10',
  'Class 11',
  'Class 12',
  'College',
  'Undergraduate',
  'Postgraduate',
  'Other',
];

export const EXAM_TYPES: ExamType[] = [
  'School Examination',
  'College Examination',
  'University Examination',
  'UPSC',
  'SSC',
  'NEET',
  'JEE',
  'Other',
];

export const SUBJECTS: Subject[] = [
  'Mathematics',
  'Science',
  'English',
  'History',
  'Geography',
  'Computer Science',
  'Biology',
  'Physics',
  'Chemistry',
  'Other',
];

export const LANGUAGES: { value: PreferredLanguage; hint: string }[] = [
  { value: 'English', hint: 'Standard English' },
  { value: 'Hindi', hint: 'Devanagari script' },
  { value: 'Hinglish', hint: 'Hindi + English (Roman)' },
];

interface LearningProfilePanelProps {
  profile: LearningProfile;
  onSaveProfile: (next: LearningProfile) => void;
  isModalOpen: boolean;
  onCloseModal: () => void;
}

export function LearningProfileForm({
  profile,
  onSaveProfile,
  isModalOpen,
  onCloseModal,
}: LearningProfilePanelProps) {
  const [draft, setDraft] = useState<LearningProfile>(profile);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile, isModalOpen]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveProfile(draft);
    setSavedNotice(true);
    setTimeout(() => {
      setSavedNotice(false);
      onCloseModal();
    }, 500);
  };

  if (!isModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
    >
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 id="profile-modal-title" className="text-xl font-bold text-slate-900">
              Personalize Your Learning Profile
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              SmartStudy AI adapts vocabulary, depth, examples, and language to match your profile.
            </p>
          </div>
          <button
            type="button"
            onClick={onCloseModal}
            aria-label="Close learning profile modal"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="modal-education-level" className="block text-sm font-medium text-slate-800">
                Education Level
              </label>
              <select
                id="modal-education-level"
                value={draft.educationLevel}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    educationLevel: e.target.value as EducationLevel,
                  }))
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
              <label htmlFor="modal-exam-type" className="block text-sm font-medium text-slate-800">
                Exam Type
              </label>
              <select
                id="modal-exam-type"
                value={draft.examType}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    examType: e.target.value as ExamType,
                  }))
                }
                className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-600 focus:outline-none focus:ring-2 focus:ring-indigo-600/20"
              >
                {EXAM_TYPES.map((exam) => (
                  <option key={exam} value={exam}>
                    {exam}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="modal-subject" className="block text-sm font-medium text-slate-800">
              Subject
            </label>
            <select
              id="modal-subject"
              value={draft.subject}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  subject: e.target.value as Subject,
                }))
              }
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
            <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {LANGUAGES.map((lang) => {
                const selected = draft.preferredLanguage === lang.value;
                return (
                  <button
                    key={lang.value}
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        preferredLanguage: lang.value,
                      }))
                    }
                    className={`flex flex-col items-start rounded-xl border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${
                      selected
                        ? 'border-indigo-600 bg-indigo-50/70 text-indigo-950'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    <span className="text-sm font-semibold">{lang.value}</span>
                    <span className="text-xs text-slate-500">{lang.hint}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={onCloseModal}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2"
            >
              {savedNotice ? (
                <>
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>Saved</span>
                </>
              ) : (
                <span>Save Profile</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ProfileSummaryBarProps {
  profile: LearningProfile;
  onEdit: () => void;
  onQuickLanguageChange: (language: PreferredLanguage) => void;
}

export function ProfileSummaryBar({
  profile,
  onEdit,
  onQuickLanguageChange,
}: ProfileSummaryBarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500">Active Learning Profile</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold text-slate-900">
          <span>{profile.educationLevel}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>{profile.subject}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span>{profile.examType}</span>
          <span className="text-slate-300" aria-hidden="true">
            ·
          </span>
          <span className="text-indigo-700">{profile.preferredLanguage}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 shrink-0">
        <div
          className="inline-flex items-center rounded-xl bg-slate-100 p-1"
          role="group"
          aria-label="Output language selector"
        >
          {(['English', 'Hindi', 'Hinglish'] as PreferredLanguage[]).map((lang) => {
            const active = profile.preferredLanguage === lang;
            return (
              <button
                key={lang}
                type="button"
                onClick={() => onQuickLanguageChange(lang)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white text-indigo-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lang}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onEdit}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-200 hover:bg-indigo-50/50 hover:text-indigo-700 whitespace-nowrap shrink-0"
        >
          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Edit Profile</span>
        </button>
      </div>
    </div>
  );
}
