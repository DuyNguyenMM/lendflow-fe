import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@lendflow/ui/styles.css';
import './styles.css';
import { App } from './app/App';

export const MOCK_API = import.meta.env.VITE_API_MOCK !== 'off';

async function boot() {
  if (MOCK_API) {
    const { startMockApi } = await import('./mocks/browser');
    try {
      await startMockApi();
    } catch (e) {
      // A browser that refuses the service worker (private mode, an embedded view) must still get
      // a usable screen rather than a blank page; the API calls will fail visibly instead.
      console.error('The in-browser mock API did not start. Set VITE_API_MOCK=off to use the real services.', e);
    }
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
boot();
