import type { DocumentInfo } from '@wallet/shared';
import { useId } from 'react';
import { documentUrl, useUpload } from '../lib/queries';

/** Carica una foto o un PDF; mostra il file allegato con link di apertura. */
export function FileUpload({
  kind,
  value,
  onChange,
  label = 'Allega il documento',
}: {
  kind: DocumentInfo['kind'];
  value: DocumentInfo | null;
  onChange: (doc: DocumentInfo | null) => void;
  label?: string;
}) {
  const id = useId();
  const up = useUpload();
  return (
    <div className="field">
      <span className="label">{label}</span>
      {value ? (
        <div className="row">
          <a href={documentUrl(value.id)} target="_blank" rel="noreferrer">
            {value.fileName}
          </a>
          {value.sizeBytes ? (
            <span className="muted small">{Math.ceil(value.sizeBytes / 1024)} KB</span>
          ) : null}
          <button type="button" className="link small" onClick={() => onChange(null)}>
            Rimuovi
          </button>
        </div>
      ) : (
        <label htmlFor={id} className="upload">
          {up.isPending ? 'Caricamento…' : 'Scatta una foto o scegli un PDF (max 10 MB)'}
          <input
            id={id}
            type="file"
            accept="application/pdf,image/*"
            className="visually-hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) up.mutate({ file, kind }, { onSuccess: onChange });
              e.target.value = '';
            }}
          />
        </label>
      )}
      {up.error ? <p className="field-error">{up.error.message}</p> : null}
    </div>
  );
}
