import { useId, useState } from 'react';

function toText(cents: number | null | undefined) {
  if (cents === null || cents === undefined) return '';
  return (cents / 100).toLocaleString('it-IT', {
    minimumFractionDigits: cents % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  });
}

/** Campo importo in euro; restituisce centesimi (null se vuoto o non valido). */
export function MoneyInput({
  label,
  value,
  onChange,
  hint,
  error,
  required,
  optional,
}: {
  label: string;
  value: number | null;
  onChange: (cents: number | null) => void;
  hint?: string | undefined;
  error?: string | undefined;
  required?: boolean;
  optional?: boolean;
}) {
  const id = useId();
  const [text, setText] = useState(toText(value));
  const [invalid, setInvalid] = useState(false);

  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    // Il valore è cambiato dall'esterno: riallinea il testo (pattern "stato derivato" di React).
    setPrev(value);
    if (parse(text) !== value) setText(toText(value));
  }

  return (
    <div className="field">
      <label htmlFor={id}>
        {label} {optional ? <span className="muted small">(facoltativo)</span> : null}
      </label>
      <div className="money-input">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={text}
          required={required}
          aria-invalid={error || invalid ? true : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const c = parse(e.target.value);
            setInvalid(e.target.value.trim() !== '' && c === null);
            onChange(c);
          }}
        />
        <span aria-hidden>€</span>
      </div>
      {error || invalid ? (
        <p className="field-error">{error ?? 'Importo non valido'}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

function parse(text: string): number | null {
  const t = text.trim().replace(/\s|€/g, '');
  if (!t) return null;
  const normalized = t.includes(',')
    ? t.replace(/\./g, '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(t)
      ? t.replace(/\./g, '')
      : t;
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) return null;
  return Math.round(Number(normalized) * 100);
}
