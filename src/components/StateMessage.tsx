import { AlertCircle, Clock, Info, Loader2, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ApiErrorInfo } from '../types/study';

interface LoadingStateProps {
  title: string;
  subtitle?: string;
}

export function LoadingState({ title, subtitle }: LoadingStateProps) {
  return (
    <div
      className="rounded-2xl border border-indigo-100 bg-white p-8 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
        <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-slate-900">{title}</h3>
      {subtitle && <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>}
      <div className="mx-auto mt-6 max-w-md space-y-2.5">
        <div className="h-3 w-full animate-pulse rounded-full bg-slate-100" />
        <div className="h-3 w-5/6 animate-pulse rounded-full bg-slate-100" />
        <div className="h-3 w-4/6 animate-pulse rounded-full bg-slate-100" />
      </div>
    </div>
  );
}

interface ErrorBannerProps {
  error: string | ApiErrorInfo;
  onRetry?: () => void;
  retryDisabled?: boolean;
}

export function ErrorBanner({ error, onRetry, retryDisabled }: ErrorBannerProps) {
  const info: ApiErrorInfo = typeof error === 'string' ? { message: error } : error;
  const [countdown, setCountdown] = useState<number>(info.retryAfterSeconds ?? 0);

  useEffect(() => {
    setCountdown(info.retryAfterSeconds ?? 0);
  }, [info.retryAfterSeconds, info.message]);

  useEffect(() => {
    if (countdown <= 0) return;
    const timer = window.setInterval(() => {
      setCountdown((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [countdown]);

  const isWaitLocked = countdown > 0;
  const formatCountdown = (secs: number) => {
    if (secs >= 3600) {
      const h = Math.floor(secs / 3600);
      const m = Math.floor((secs % 3600) / 60);
      return m > 0 ? `${h}h ${m}m` : `${h}h`;
    }
    if (secs >= 120) {
      const m = Math.floor(secs / 60);
      const s = secs % 60;
      return s > 0 ? `${m}m ${s}s` : `${m}m`;
    }
    return `${secs}s`;
  };

  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
      role="alert"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-rose-900">
            {info.code === 'QUOTA_EXHAUSTED'
              ? 'API Quota Unavailable'
              : info.code === 'RATE_LIMITED'
                ? 'Request Limit Reached'
                : 'Something went wrong'}
          </p>
          <p className="mt-0.5 text-sm text-rose-800">{info.message}</p>
          {info.limitType && (
            <p className="mt-1 text-xs font-medium text-rose-700">
              Limit reported: {info.limitType}
            </p>
          )}
        </div>
      </div>

      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          disabled={retryDisabled || isWaitLocked}
          className="inline-flex items-center gap-1.5 self-start rounded-xl border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-60 whitespace-nowrap shrink-0 sm:self-center tabular-nums"
        >
          {isWaitLocked ? (
            <>
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry in {formatCountdown(countdown)}</span>
            </>
          ) : (
            <>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Retry</span>
            </>
          )}
        </button>
      )}
    </div>
  );
}

interface ClarificationBannerProps {
  message: string;
  onGoToNotes?: () => void;
}

export function ClarificationBanner({ message, onGoToNotes }: ClarificationBannerProps) {
  return (
    <div
      className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-5 sm:flex-row sm:items-center sm:justify-between"
      role="status"
    >
      <div className="flex items-start gap-3">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-amber-950">Need a bit more information</p>
          <p className="mt-1 text-sm text-amber-900">{message}</p>
        </div>
      </div>
      {onGoToNotes && (
        <button
          type="button"
          onClick={onGoToNotes}
          className="inline-flex items-center self-start rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-50 whitespace-nowrap shrink-0 sm:self-center"
        >
          Update Notes
        </button>
      )}
    </div>
  );
}
