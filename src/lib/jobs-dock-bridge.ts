export type JobDockMode =
  | 'default'
  | 'job_detail'
  | 'apply_sheet'
  | 'no_cv_sheet'
  | 'cv_return';

export interface JobDockState {
  mode: JobDockMode;
  jobId?: string;
  backHref?: string;
  saved?: boolean;
  primaryLabel?: string;
  primaryDisabled?: boolean;
  primaryLoading?: boolean;
  primaryExternal?: boolean;
  primaryVariant?: 'primary' | 'applied' | 'employer' | 'expired';
  secondaryHref?: string;
  secondaryLabel?: string;
}

const STATE_EVENT = 'zoona:job-dock-state';
const ACTION_EVENT = 'zoona:job-dock-action';

export type JobDockAction = 'back' | 'save' | 'primary';

export function emitJobDockState(state: JobDockState): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<JobDockState>(STATE_EVENT, { detail: state }));
}

export function onJobDockState(cb: (state: JobDockState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const detail = (e as CustomEvent<JobDockState>).detail;
    if (detail) cb(detail);
  };
  window.addEventListener(STATE_EVENT, handler);
  return () => window.removeEventListener(STATE_EVENT, handler);
}

export function emitJobDockAction(action: JobDockAction): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<{ action: JobDockAction }>(ACTION_EVENT, { detail: { action } }));
}

export function onJobDockAction(cb: (action: JobDockAction) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => {
    const action = (e as CustomEvent<{ action: JobDockAction }>).detail?.action;
    if (action) cb(action);
  };
  window.addEventListener(ACTION_EVENT, handler);
  return () => window.removeEventListener(ACTION_EVENT, handler);
}
