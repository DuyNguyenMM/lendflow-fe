import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Suspense, lazy } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';
import { Spinner } from '@lendflow/ui';
import { ApiError } from '../api/client';
import { AuthProvider } from '../auth/AuthProvider';
import { AppShell, PublicShell } from './Layout';
import { RequireAuth, RequireRole } from './RequireRole';
import { NotFoundPage } from './NotFoundPage';

const SignInPage = lazy(() => import('../features/auth/SignInPage'));
const AuthCallbackPage = lazy(() => import('../features/auth/AuthCallbackPage'));
const StatePage = lazy(() => import('../features/home/StatePage'));
const FaultsPage = lazy(() => import('../features/faults/FaultsPage'));
const JourneyPage = lazy(() => import('../features/journey/JourneyPage'));
const DeadLettersPage = lazy(() => import('../features/deadletters/DeadLettersPage'));
const DataPage = lazy(() => import('../features/data/DataPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
      refetchOnWindowFocus: true,
      staleTime: 500,
    },
  },
});

const Loading = () => <div style={{ padding: 48, display: 'grid', placeItems: 'center' }}><Spinner /></div>;
/** Everything in the Lab can change every service at once, so every screen needs the admin role. */
const ADMIN = ['admin'] as const;

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<PublicShell />}>
                <Route path="sign-in" element={<SignInPage />} />
                <Route path="auth/callback" element={<AuthCallbackPage />} />
              </Route>
              <Route path="/" element={<RequireAuth><AppShell /></RequireAuth>}>
                <Route index element={<RequireRole roles={[...ADMIN]}><StatePage /></RequireRole>} />
                <Route path="faults" element={<RequireRole roles={[...ADMIN]}><FaultsPage /></RequireRole>} />
                <Route path="journey" element={<RequireRole roles={[...ADMIN]}><JourneyPage /></RequireRole>} />
                <Route path="dead-letters" element={<RequireRole roles={[...ADMIN]}><DeadLettersPage /></RequireRole>} />
                <Route path="data" element={<RequireRole roles={[...ADMIN]}><DataPage /></RequireRole>} />
                <Route path="*" element={<NotFoundPage />} />
              </Route>
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
