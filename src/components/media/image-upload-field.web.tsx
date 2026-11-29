'use client';

import { useId, useRef, useState, type ChangeEvent } from 'react';

import { t, type Locale } from '@/lib/i18n';
import { IMAGE_ACCEPT, isImageMimeType, MAX_UPLOAD_BYTES } from '@/lib/media/limits';
import { mediaFeedbackFrom, mediaFeedbackText, type MediaFeedback } from '@/lib/media/feedback';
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

export function readPreview(payload: unknown): Preview | null {
  if (typeof payload !== 'object' || payload === null) return null;
  const candidate = payload as Record<string, unknown>;
  const { previewUrl, width, height } = candidate;
  if (
    typeof previewUrl !== 'string' ||
    !previewUrl.startsWith('https://') ||
    typeof width !== 'number' ||
    typeof height !== 'number' ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width < 1 ||
    height < 1
  ) {
    return null;
  }
  return { url: previewUrl, width, height };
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

  async function change(event: ChangeEvent<HTMLInputElement>): Promise<void> {
    const file = event.target.files?.[0];
    if (!file) return;

    setPreview(null);
    setFeedback(null);
    if (!isImageMimeType(file.type) || file.size > MAX_UPLOAD_BYTES) {
      setStatus('error');
      setFeedback({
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
        setFeedback(mediaFeedbackFrom(await response.json().catch(() => null)));
        setStatus('error');
        return;
      }
      const next = readPreview(await response.json().catch(() => null));
      if (next === null) {
        setFeedback({ key: 'mediaUpload.error.generic' });
        setStatus('error');
        return;
      }
      setPreview(next);
      setStatus('done');
    } catch {
      setFeedback({
        key:
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'auth.error.offline'
            : 'mediaUpload.error.generic',
      });
      setStatus('error');
    }
  }

  const describedBy = feedback ? `${hintId} ${errorId}` : hintId;

  return (
    <section aria-labelledby={`${fieldId}-label`}>
      <label id={`${fieldId}-label`} htmlFor={fieldId} className="type-body block text-ink">
        {t(locale, 'mediaUpload.label')}
      </label>
      <p id={hintId} className="type-caption mt-1 text-stone">
        {t(locale, 'mediaUpload.hint')}
      </p>
      <input
        ref={inputRef}
        id={fieldId}
        name="file"
        type="file"
        accept={IMAGE_ACCEPT}
        disabled={status === 'uploading'}
        aria-invalid={feedback ? true : undefined}
        aria-describedby={describedBy}
        aria-busy={status === 'uploading'}
        onChange={(event) => void change(event)}
        className="type-body mt-2 min-h-12 w-full rounded-control border border-line bg-paper px-3 text-ink"
      />

      {feedback ? (
        <p
          id={errorId}
          role="alert"
          aria-live="assertive"
          className="type-body mt-2 text-terracotta-text"
        >
          {mediaFeedbackText(locale, feedback)}
        </p>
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
            style={{ aspectRatio: `${preview.width} / ${preview.height}` }}
            className="block w-full rounded-none"
          />
          <button
            type="button"
            onClick={() => {
              if (inputRef.current) inputRef.current.value = '';
              setPreview(null);
              setFeedback(null);
              setStatus('idle');
            }}
            className="text-link mt-3 min-h-11"
          >
            {t(locale, 'mediaUpload.change')}
          </button>
        </div>
      ) : null}
    </section>
  );
}
