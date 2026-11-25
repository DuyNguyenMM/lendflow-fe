import { useState } from 'react';
import { Alert, Card } from '@lendflow/ui';
import type { KycCaseDetail } from '../../api/types';
import { TEXT } from '../../shared/labels';

/** The keys `banker-api` puts in `ekycImageUrls`. */
const SHOTS: Array<{ key: string; caption: string }> = [
  { key: 'front', caption: 'ID card — front' },
  { key: 'back', caption: 'ID card — back' },
  { key: 'selfie', caption: 'Selfie' },
];

/**
 * The comparison the design asks for: the photographs beside the data the OCR read. A signed link
 * is good for ten minutes, so an image that fails to load says so and offers a reload.
 */
export function IdCompare({ detail, onReload }: { detail: KycCaseDetail; onReload: () => void }) {
  const [broken, setBroken] = useState<Record<string, boolean>>({});
  const urls = detail.ekycImageUrls ?? {};
  const anyBroken = Object.values(broken).some(Boolean);

  return (
    <Card title="What the customer sent" subtitle="Signed links, good for ten minutes.">
      <div className="lf-stack">
        {anyBroken && (
          <Alert tone="warning" title="An image could not be loaded" data-testid="image-expired">
            {TEXT.expiredLink}
            <button type="button" className="lf-btn lf-btn-secondary lf-btn-sm" onClick={onReload} data-testid="reload-case">
              {TEXT.reloadCase}
            </button>
          </Alert>
        )}
        <div className="compare">
          {SHOTS.map(({ key, caption }) => {
            const url = urls[key];
            return (
              <figure className="shot" key={key} data-testid={`shot-${key}`} style={{ margin: 0 }}>
                <figcaption>{caption}</figcaption>
                {url && !broken[key] ? (
                  <a href={url} target="_blank" rel="noreferrer" title="Open the full image">
                    <img src={url} alt={caption} onError={() => setBroken((b) => ({ ...b, [key]: true }))} />
                  </a>
                ) : (
                  <div className="shot-fallback" data-testid={`shot-missing-${key}`}>
                    {url ? 'This link has expired.' : 'Nothing was uploaded for this step.'}
                  </div>
                )}
              </figure>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
