import { useEffect, useState } from 'react';
import { percent } from '../lib/format';
import { useAtecoSearch } from '../lib/queries';

/** Ricerca nel catalogo ATECO; accetta anche un codice digitato a mano. */
export function AtecoPicker({
  onPick,
  exclude,
}: {
  onPick: (code: string) => void;
  exclude: string[];
}) {
  const [q, setQ] = useState('');
  const [debounced, setDebounced] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q), 250);
    return () => clearTimeout(t);
  }, [q]);
  const { data = [], isFetching } = useAtecoSearch(debounced);
  const manual = /^\d{2}(\.\d{1,2}){0,2}$/.test(q.trim()) && !data.some((d) => d.code === q.trim());

  return (
    <div className="field">
      <label htmlFor="ateco-search">Cerca il codice ATECO</label>
      <input
        id="ateco-search"
        placeholder="Codice o descrizione, es. 74.10 o grafico"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        autoComplete="off"
      />
      <ul className="list picker" aria-busy={isFetching}>
        {manual ? (
          <li>
            <button type="button" className="link" onClick={() => onPick(q.trim())}>
              Usa il codice {q.trim()}
            </button>
          </li>
        ) : null}
        {data
          .filter((d) => !exclude.includes(d.code))
          .slice(0, 8)
          .map((d) => (
            <li key={d.code}>
              <button type="button" className="picker-item" onClick={() => onPick(d.code)}>
                <strong>{d.code}</strong> {d.description}
                <span className="muted small">
                  {d.groupLabel} · coefficiente {percent(d.coefficientBp)}
                </span>
              </button>
            </li>
          ))}
      </ul>
      <p className="field-hint">
        Il catalogo è parziale: se non trovi il tuo codice, scrivilo per intero (lo trovi nella
        visura o nel certificato di attribuzione della partita IVA).
      </p>
    </div>
  );
}
