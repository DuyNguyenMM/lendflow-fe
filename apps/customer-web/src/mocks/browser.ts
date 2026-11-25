import { setupWorker } from 'msw/browser';
import { handlers, tick } from './handlers';

export const MOCK_CHANGED_EVENT = 'lendflow:mock-changed';

/** Starts the in-browser API. Background "events" from B and C are applied every 500 ms. */
export async function startMockApi() {
  const worker = setupWorker(...handlers);
  await worker.start({ onUnhandledRequest: 'bypass', quiet: true });
  window.setInterval(() => {
    if (tick()) window.dispatchEvent(new CustomEvent(MOCK_CHANGED_EVENT));
  }, 500);
}
