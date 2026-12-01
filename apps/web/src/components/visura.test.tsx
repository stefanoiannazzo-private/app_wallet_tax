import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { itemsToLines } from '../lib/pdfText';
import { emptyDraft, type ProfileDraft } from './ProfileForm';
import { VisuraImport } from './VisuraImport';

const VISURA = `Registro Imprese - Archivio ufficiale della CCIAA
Forma giuridica  impresa individuale
Data inizio dell'attività dell'impresa: 15/03/2021
Classificazione ATECO 2025
Codice: 43.21.01 - installazione di impianti elettrici
Importanza: primaria Registro Imprese
Codice: 33.12.00 - riparazione di macchinari
Importanza: secondaria Registro Imprese
Albo Imprese Artigiane  Iscritta con la qualifica di IMPRESA ARTIGIANA`;

function Harness({ text, onDraft }: { text: string; onDraft: (d: ProfileDraft) => void }) {
  const [draft, setDraft] = useState(emptyDraft());
  return (
    <VisuraImport
      draft={draft}
      setDraft={(d) => {
        setDraft(d);
        onDraft(d);
      }}
      extract={async () => text}
    />
  );
}

const pdf = () => new File(['%PDF'], 'visura.pdf', { type: 'application/pdf' });

describe('VisuraImport', () => {
  it('compila attività, data e gestione dalla visura', async () => {
    let draft: ProfileDraft | null = null;
    render(<Harness text={VISURA} onDraft={(d) => (draft = d)} />);
    await userEvent.upload(screen.getByLabelText('Carica la visura'), pdf());
    expect(await screen.findByText(/Inizio attività: 15 mar/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: 'Usa questi dati' }));
    expect(draft).toMatchObject({
      vatOpenedOn: '2021-03-15',
      scheme: 'artigiani',
      activities: [
        { atecoCode: '43.21.01', shareBp: 5000 },
        { atecoCode: '33.12.00', shareBp: 5000 },
      ],
    });
    expect(screen.getByText(/Dati inseriti/)).toBeTruthy();
  });

  it('avvisa quando il documento non è una visura', async () => {
    render(<Harness text={'Fattura n. 12 del 03/04/2026 '.repeat(5)} onDraft={() => {}} />);
    await userEvent.upload(screen.getByLabelText('Carica la visura'), pdf());
    expect(await screen.findByText(/Non sembra una visura/)).toBeTruthy();
  });

  it('avvisa quando mancano i codici ATECO', async () => {
    const srl = `Registro Imprese\nForma giuridica societa' a responsabilita' limitata\nStato attività Impresa INATTIVA\n`;
    render(<Harness text={srl.repeat(2)} onDraft={() => {}} />);
    await userEvent.upload(screen.getByLabelText('Carica la visura'), pdf());
    expect(await screen.findByText(/non ho trovato codici ATECO/)).toBeTruthy();
    expect(screen.getByText(/regime forfettario vale solo/)).toBeTruthy();
  });
});

describe('itemsToLines', () => {
  it('ricompone le righe da sinistra a destra e dall’alto in basso', () => {
    const item = (s: string, x: number, y: number) => ({
      str: s,
      transform: [1, 0, 0, 1, x, y],
      width: s.length * 5,
    });
    expect(
      itemsToLines([
        item('Codice:', 300, 500),
        item('Attività', 40, 520),
        item('62.10.00', 340, 501),
      ]),
    ).toBe('Attività\nCodice: 62.10.00');
  });
});
