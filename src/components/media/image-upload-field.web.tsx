'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';

import { getPublicEnv } from '@/lib/env';
import { t, type Locale } from '@/lib/i18n';
import { mediaFeedbackFrom, mediaFeedbackText, type MediaFeedback } from '@/lib/media/feedback';
import { IMAGE_ACCEPT, isImageMimeType, MAX_UPLOAD_BYTES } from '@/lib/media/limits';
import { mediaUploadEndpoint } from '@/lib/platform';

/**
 * P4.5 — champ d'aperçu d'image (ADR-013 §6).
 *
 * `.web.tsx` : les handlers POST n'existent pas dans l'export statique mobile.
 * Le composant n'est pas câblé dans les formulaires P4.1–P4.3 ; il sera réutilisé
 * en P6. Aucune URL n'est écrite à la main ni lue dans `process.env`.
 */

type Preview = { readonly url: string; readonly width: number; readonly height: number };
type Status = 'idle' | 'uploading' | 'done' | 'error';

function expectedOrigin(): string | null {
  try {
    return new URL(getPublicEnv().NEXT_PUBLIC_SUPABASE_URL).origin;
  } catch {
    return null;
  }
}

export function readPreview(payload: unknown, origin?: string): Preview | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const candidate = payload as Record<string, unknown>;
  const { previewUrl, width, height } = candidate;
  const allowed = origin ?? expectedOrigin();
  if (
    typeof previewUrl !== 'string' ||
    allowed === null ||
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  ) {
    return null;
  }

  let url: URL;
  try {
    url = new URL(previewUrl);
  } catch {
    return null;
  }
  if (
    url.protocol !== 'https:' ||
    url.origin !== allowed ||
    !url.pathname.startsWith('/storage/v1/object/sign/')
  ) {
    return null;
  }
  return { url: previewUrl, width, height };
}

/** Bloc d'erreur isolé : rendu statique testable et reprise toujours visible. */
export function UploadError({
  locale,
  id,
  feedback,
  onRetry,
}: {
  readonly locale: Locale;
  readonly id: string;
  readonly feedback: MediaFeedback;
  readonly onRetry?: () => void;
}) {
  return (
    <div id={id} role="alert" aria-live="assertive" className="mt-2">
      <p className="type-body text-terracotta-text">{t(locale, 'mediaUpload.error.title')}</p>
      <p className="type-body mt-1 text-terracotta-text">{mediaFeedbackText(locale, feedback)}</p>
      <button type="button" onClick={onRetry} className="text-link mt-2 min-h-11">
        {t(locale, 'mediaUpload.error.retry')}
      </button>
    </div>
  );
}

export function ImageUploadField({
  locale,
  id,
}: {
  readonly locale: Locale;
  readonly id?: string;
}) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [feedback, setFeedback] = useState<MediaFeedback | null>(null);

  /** Vide le champ : sans cela, re-sélectionner le même fichier ne déclenche plus `onChange`. */
  function fail(next: MediaFeedback): void {
    if (inputRef.current) inputRef.current.value = '';
    setPreview(null);
    setFeedback(next);
    setStatus('error');
  }

  function retry(): void {
    if (inputRef.current) {
      inputRef.current.value = '';
      inputRef.current.focus();
    }
    setFeedback(null);
    setStatus('idle');
  }

  async function change(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    if (status === 'uploading') return;
    const file = event.target.files?.[0];
    if (!file) return;

    setPreview(null);
    setFeedback(null);
    if (!isImageMimeType(file.type) || file.size > MAX_UPLOAD_BYTES) {
      fail({
        key:
          file.size > MAX_UPLOAD_BYTES
            ? 'mediaUpload.error.tooLarge'
            : 'mediaUpload.error.invalidType',
      });
      return;
    }

    setStatus('uploading');
    try {
      const body = new FormData();
      body.append('file', file);
      const response = await fetch(mediaUploadEndpoint, { method: 'POST', body });
      if (!response.ok) {
        fail(mediaFeedbackFrom(await response.json().catch(() => null)));
        return;
      }
      const next = readPreview(await response.json().catch(() => null));
      if (next === null) {
        fail({ key: 'mediaUpload.error.generic' });
        return;
      }
      setPreview(next);
      setStatus('done');
    } catch {
      fail({
        key:
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'auth.error.offline'
            : 'mediaUpload.error.generic',
      });
    }
  }

  const describedBy = feedback ? `${hintId} ${errorId}` : hintId;

  return (
    <section aria-labelledby={`${fieldId}-label`}>
      <label id={`${fieldId}-label`} htmlFor={fieldId} className="type-body block text-ink">
        {t(locale, 'mediaUpload.label')}
      </label>
      <p id={hintId} className="type-meta mt-1 text-stone">
        {t(locale, 'mediaUpload.hint')}
      </p>
      <input
        ref={inputRef}
        id={fieldId}
        name="file"
        type="file"
        accept={IMAGE_ACCEPT}
        aria-invalid={feedback ? true : undefined}
        aria-describedby={describedBy}
        aria-busy={status === 'uploading'}
        onChange={(event) => void change(event)}
        className={`type-body mt-2 min-h-12 w-full rounded-control border bg-paper px-3 text-ink ${
          feedback ? 'border-terracotta-text' : 'border-line'
        }`}
      />

      {feedback ? (
        <UploadError locale={locale} id={errorId} feedback={feedback} onRetry={retry} />
      ) : null}

      <p role="status" aria-live="polite" className="type-body mt-2 text-stone">
        {status === 'uploading'
          ? t(locale, 'mediaUpload.state.uploading')
          : status === 'done'
            ? t(locale, 'mediaUpload.state.done')
            : ''}
      </p>

      {preview ? (
        <div className="mt-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- URL signée courte : le domaine dépend du projet, aucun optimizeur intermédiaire. */}
          <img
            src={preview.url}
            alt={t(locale, 'mediaUpload.preview.alt')}
            width={preview.width}
            height={preview.height}
            loading="lazy"
            referrerPolicy="no-referrer"
            style={{ aspectRatio: `${preview.width} / ${preview.height}` }}
            className="block w-full rounded-none"
          />
          <button type="button" onClick={retry} className="text-link mt-3 min-h-11">
            {t(locale, 'mediaUpload.change')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
