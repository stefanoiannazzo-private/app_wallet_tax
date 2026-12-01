import { describe, expect, it } from 'vitest';
import { parseVisura } from '../src/visura.js';

// Testi sintetici con il layout della visura ordinaria InfoCamere (dati inventati).
const DITTA_ARTIGIANA = `
Camera di Commercio Industria Artigianato e Agricoltura di MILANO
Registro Imprese - Archivio ufficiale della CCIAA
VISURA ORDINARIA IMPRESA INDIVIDUALE
ROSSI MARIO                                    DATI ANAGRAFICI
                                               Indirizzo Sede                MILANO (MI) VIA ROMA 1
                                               Codice fiscale                RSSMRA85M01F205Z
                                               Partita IVA                   12345678901
                                               Forma giuridica               impresa individuale
                                               Data d'iscrizione             10/02/2021
 5 Attività, albi ruoli e licenze
  Attività
  data d'inizio dell'attività dell'impresa      Data inizio dell'attività dell'impresa: 15/03/2021
  attività esercitata                          INSTALLAZIONE DI IMPIANTI ELETTRICI
  Classificazione ATECORI 2007-2022             Codice: 43.21.01 - installazione di impianti elettrici in edifici o in
  dell'attività                                 altre opere di costruzione
                                                Importanza: P - primaria Registro Imprese
  Classificazione ATECO 2025                    Codice: 43.21.01 - installazione di impianti elettrici in edifici o in
  dell'attività                                 altre opere di costruzione
                                                Importanza: primaria Registro Imprese
                                                Codice: 33.12 - riparazione di macchinari
                                                Importanza: S - secondaria Registro Imprese
  Albi ruoli e licenze
  Albo Imprese Artigiane                        Iscritta nella sezione SPECIALE il 15/03/2021 con la qualifica di IMPRESA ARTIGIANA
`;

const PROFESSIONISTA_2007 = `
Registro Imprese
Codice fiscale: BNCLRA90A41H501U
Forma giuridica: impresa individuale
Data inizio attività: 01/09/2019
Classificazione ATECORI 2007-2022 dell'attività
Codice: 62.01 - produzione di software non connesso all'edizione
Importanza: prevalente svolta dall'impresa
`;

const SRL_INATTIVA = `
Camera di Commercio Industria Artigianato e Agricoltura di TORINO
Registro Imprese - Archivio ufficiale della CCIAA
ESITO EVASIONE PROTOCOLLO 1/2026 DEL 01/07/2026
ESEMPIO S.R.L.                         DATI ANAGRAFICI
                                       Codice fiscale e n.iscr. al     01234567890
                                       Registro Imprese
                                       Forma giuridica                 societa' a responsabilita'
                                                                       limitata
 5 Attività, albi ruoli e licenze
                  Stato attività                                Impresa INATTIVA
                   Partita IVA                                  01234567890
`;

describe('parseVisura', () => {
  it('legge una ditta individuale artigiana con più codici', () => {
    const v = parseVisura(DITTA_ARTIGIANA);
    expect(v.recognized).toBe(true);
    expect(v.taxCode).toBe('RSSMRA85M01F205Z');
    expect(v.vatNumber).toBe('12345678901');
    expect(v.startedOn).toBe('2021-03-15');
    expect(v.soleTrader).toBe(true);
    expect(v.artisan).toBe(true);
    expect(v.inactive).toBe(false);
    expect(v.activities).toEqual([
      {
        atecoCode: '43.21.01',
        description:
          'installazione di impianti elettrici in edifici o in altre opere di costruzione',
        primary: true,
        classification: 2025,
      },
      {
        atecoCode: '33.12.00',
        description: 'riparazione di macchinari',
        primary: false,
        classification: 2025,
      },
    ]);
  });

  it('usa i codici 2007 quando manca la classificazione 2025', () => {
    const v = parseVisura(PROFESSIONISTA_2007);
    expect(v.startedOn).toBe('2019-09-01');
    expect(v.artisan).toBe(false);
    expect(v.activities).toHaveLength(1);
    expect(v.activities[0]).toMatchObject({
      atecoCode: '62.01.00',
      primary: true,
      classification: 2007,
    });
  });

  it('riconosce una società inattiva senza codici ATECO', () => {
    const v = parseVisura(SRL_INATTIVA);
    expect(v.recognized).toBe(true);
    expect(v.activities).toEqual([]);
    expect(v.startedOn).toBeNull();
    expect(v.soleTrader).toBe(false);
    expect(v.inactive).toBe(true);
    expect(v.vatNumber).toBe('01234567890');
  });

  it("ignora l'etichetta di sinistra sulla riga che continua la descrizione", () => {
    const v = parseVisura(
      'Registro Imprese\nClassificazione ATECO  Codice: 43.21.01 - installazione di impianti in\n2025  edifici\nImportanza: primaria',
    );
    expect(v.activities[0]!.description).toBe('installazione di impianti in edifici');
  });

  it('non riconosce un documento qualsiasi', () => {
    const v = parseVisura('Fattura n. 12 del 03/04/2026');
    expect(v.recognized).toBe(false);
    expect(v.activities).toEqual([]);
  });
});
