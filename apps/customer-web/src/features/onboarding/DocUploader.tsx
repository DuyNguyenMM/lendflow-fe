import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Button, FilePicker, type PickedFile } from '@lendflow/ui';
import { Api } from '../../api/endpoints';
import { errorText } from '../../api/client';
import type { DocType, DocumentItem } from '../../api/types';
import { msg } from '../../shared/messages';
import { DOCS, DOC_LABEL } from '../../shared/rules';
import { t } from '../../shared/text';

export function checkDocFile(f: File): string | null {
  if (!DOCS.types.includes(f.type)) return msg('DOC_TYPE');
  if (f.size > DOCS.maxBytes) return msg('DOC_TOO_LARGE');
  return null;
}

/** A file on its way to the bank, or one that did not make it. */
interface InFlight {
  key: string;
  file: File;
  percent: number;
  error: string | null;
}

const keyOf = (f: File) => `${f.name}-${f.size}-${f.lastModified}-${Math.random().toString(16).slice(2, 8)}`;

/**
 * Uploads each picked file and lists what is on the server.
 *
 * <p>Files are sent one at a time but failures are kept apart: three payslips where the second is
 * refused still leaves the first and third uploaded, and only the second asks to be tried again.
 * A single error line for the whole batch would hide which file it was about.
 */
export function DocUploader({ type, docs, required, invalidate, onUploaded, onRemoved, canRemove = () => true, hint, error }: {
  type: DocType;
  docs: DocumentItem[];
  required?: boolean;
  invalidate: readonly unknown[][];
  onUploaded?: (d: DocumentItem) => void;
  onRemoved?: (id: string) => void;
  canRemove?: (d: DocumentItem) => boolean;
  hint?: string;
  error?: string | null;
}) {
  const qc = useQueryClient();
  const [err, setErr] = useState<string | null>(null);
  const [inFlight, setInFlight] = useState<InFlight[]>([]);
  const busy = inFlight.some((x) => x.error === null);
  const aborts = useRef(new Map<string, AbortController>());
  const refresh = () => Promise.all(invalidate.map((k) => qc.invalidateQueries({ queryKey: k })));

  const update = (key: string, patch: Partial<InFlight>) =>
    setInFlight((list) => list.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function send(entry: InFlight) {
    const controller = new AbortController();
    aborts.current.set(entry.key, controller);
    try {
      const uploaded = await Api.uploadDocument(type, entry.file, {
        signal: controller.signal,
        onProgress: (percent) => update(entry.key, { percent }),
      });
      onUploaded?.(uploaded);
      setInFlight((list) => list.filter((x) => x.key !== entry.key));
    } catch (e) {
      if ((e as Error).name === 'AbortError') {
        setInFlight((list) => list.filter((x) => x.key !== entry.key));
        return;
      }
      // Kept in the list with its reason, so this one file can be tried again on its own.
      update(entry.key, { error: errorText(e), percent: 0 });
    } finally {
      aborts.current.delete(entry.key);
      await refresh();
    }
  }

  async function onFiles(files: File[]) {
    setErr(null);
    const room = DOCS.maxFilesPerType - docs.length - inFlight.length;
    if (files.length > room) { setErr(msg('DOC_LIMIT')); return; }
    const accepted: InFlight[] = [];
    for (const file of files) {
      const local = checkDocFile(file);
      if (local) {
        // Refused before it leaves the browser: no point spending a phone's upload on it.
        accepted.push({ key: keyOf(file), file, percent: 0, error: local });
      } else {
        accepted.push({ key: keyOf(file), file, percent: 0, error: null });
      }
    }
    setInFlight((list) => [...list, ...accepted]);
    for (const entry of accepted) {
      if (entry.error === null) await send(entry);
    }
  }

  function retry(key: string) {
    const entry = inFlight.find((x) => x.key === key);
    if (!entry) return;
    const local = checkDocFile(entry.file);
    if (local) { update(key, { error: local }); return; }
    update(key, { error: null, percent: 0 });
    void send({ ...entry, error: null, percent: 0 });
  }

  function drop(key: string) {
    aborts.current.get(key)?.abort();
    setInFlight((list) => list.filter((x) => x.key !== key));
  }

  async function remove(id: string) {
    setErr(null);
    try {
      await Api.deleteDocument(id);
      onRemoved?.(id);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      await refresh();
    }
  }

  const rows: PickedFile[] = [
    ...docs.map((d) => ({ id: d.id, name: d.fileName, size: d.size })),
    ...inFlight.map((x) => ({
      id: x.key,
      name: x.file.name,
      size: x.file.size,
      progress: x.error === null ? x.percent : undefined,
      removeLabel: t('DOCS_DISMISS'),
      status: x.error === null ? (
        <span className="lf-small lf-muted">{t('DOCS_SENDING', { percent: Math.round(x.percent) })}</span>
      ) : (
        <span className="lf-row" style={{ flexWrap: 'nowrap', gap: 8 }}>
          <span className="lf-error" data-testid={`doc-error-${type}`}>{x.error}</span>
          <Button variant="ghost" size="sm" onClick={() => retry(x.key)} data-testid={`doc-retry-${type}`}>
            {t('DOCS_RETRY')}
          </Button>
        </span>
      ),
    })),
  ];

  return (
    <FilePicker
      label={DOC_LABEL[type]}
      required={required}
      accept="image/jpeg,image/png,application/pdf"
      multiple
      camera
      hint={hint ?? t('DOCS_HINT', { max: DOCS.maxFilesPerType })}
      files={rows}
      onFiles={onFiles}
      onRemove={(id) => {
        if (inFlight.some((x) => x.key === id)) { drop(id); return; }
        const d = docs.find((x) => x.id === id);
        if (d && canRemove(d)) void remove(id);
      }}
      error={err ?? error}
      disabled={busy}
      testId={`doc-${type}`}
    />
  );
}
