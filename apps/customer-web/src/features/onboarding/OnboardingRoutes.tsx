import type { ReactElement } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router';
import { Alert, Spinner, Stepper, type StepItem } from '@lendflow/ui';
import { useOnboarding } from '../../api/endpoints';
import type { OnboardingView } from '../../api/types';
import { errorText } from '../../api/client';
import { t } from '../../shared/text';
import IdentityStep from './IdentityStep';
import DetailsStep from './DetailsStep';
import DocumentsStep from './DocumentsStep';
import ReviewStep from './ReviewStep';
import StatusPage from './StatusPage';

export type Step = 'identity' | 'details' | 'documents' | 'review';
const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'identity', label: t('STEP_IDENTITY') },
  { key: 'details', label: t('STEP_DETAILS') },
  { key: 'documents', label: t('STEP_DOCUMENTS') },
  { key: 'review', label: t('STEP_REVIEW') },
];

/** Where the customer should be, given the onboarding status. */
export function homeStep(v: OnboardingView): string {
  switch (v.status) {
    case 'REGISTERED':
    case 'PHONE_VERIFIED':
    case 'EKYC_LOCKED':
      return 'identity';
    case 'EKYC_PASSED':
      if (!v.profile) return 'details';
      return v.requiredDocTypes.every((t) => v.documents.some((d) => d.type === t)) ? 'review' : 'documents';
    default:
      return 'status';
  }
}

export function OnboardingStepper({ current, view }: { current: Step; view: OnboardingView }) {
  const passed = view.status !== 'PHONE_VERIFIED' && view.status !== 'EKYC_LOCKED' && view.status !== 'REGISTERED';
  const done: Record<Step, boolean> = {
    identity: passed,
    details: passed && !!view.profile,
    documents: passed && !!view.profile && view.requiredDocTypes.every((t) => view.documents.some((d) => d.type === t)),
    review: false,
  };
  const steps: StepItem[] = STEPS.map((s) => ({ label: s.label, state: s.key === current ? 'current' : done[s.key] ? 'done' : 'todo' }));
  return <Stepper steps={steps} label={t('STEPPER_LABEL')} />;
}

export default function OnboardingRoutes() {
  const q = useOnboarding();
  const loc = useLocation();
  if (q.isPending) return <Spinner />;
  if (q.isError) return <Alert tone="error">{errorText(q.error)}</Alert>;
  const v = q.data;
  const home = homeStep(v);
  const wizardOpen = ['PHONE_VERIFIED', 'EKYC_LOCKED', 'EKYC_PASSED'].includes(v.status);
  const guard = (el: ReactElement, needsPassed = false) => {
    if (!wizardOpen) return <Navigate to="/app/onboarding/status" replace />;
    if (needsPassed && v.status !== 'EKYC_PASSED') return <Navigate to="/app/onboarding/identity" replace />;
    return el;
  };
  return (
    <Routes location={loc}>
      <Route index element={<Navigate to={home} replace />} />
      <Route path="identity" element={guard(<IdentityStep view={v} />)} />
      <Route path="details" element={guard(<DetailsStep view={v} />, true)} />
      <Route path="documents" element={guard(v.profile ? <DocumentsStep view={v} /> : <Navigate to="../details" replace />, true)} />
      <Route path="review" element={guard(<ReviewStep view={v} />, true)} />
      <Route path="status" element={wizardOpen ? <Navigate to={`/app/onboarding/${home}`} replace /> : <StatusPage view={v} />} />
      <Route path="*" element={<Navigate to={home} replace />} />
    </Routes>
  );
}
