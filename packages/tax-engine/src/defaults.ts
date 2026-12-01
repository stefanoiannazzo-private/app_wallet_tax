import type { TaxYearParameters } from './parameters.js';

/**
 * Valori di partenza scritti a memoria: NON VALIDATI (F0-02).
 * Servono a inizializzare il database e a sviluppare il motore; il
 * superadmin li corregge dal pannello e poi li segna come validati.
 */
function base(year: number): TaxYearParameters {
  return {
    year,
    validated: false,
    notes:
      'Valori iniziali da verificare con il commercialista: aliquote e minimali INPS, quota del primo acconto (40% o 50%), coefficienti per ATECO 2025.',
    substituteTax: { startupRateBp: 500, standardRateBp: 1500, startupYears: 5 },
    thresholds: { exitNextYearCents: 8_500_000, exitImmediatelyCents: 10_000_000 },
    advances: { minimumTaxCents: 5_165, singlePaymentBelowCents: 25_752, firstShareBp: 5000 },
    contributions: {
      gestioneSeparata: { rateBp: 2607, ceilingCents: 12_060_700, advanceTotalBp: 8000 },
      ivs: {
        artigianiRateBp: 2400,
        commerciantiRateBp: 2448,
        minimumIncomeCents: 1_855_500,
        fixedExtraCents: 744,
        extraRateThresholdCents: 5_544_800,
        extraRateBp: 100,
        ceilingCents: 12_060_700,
        forfettarioReductionBp: 3500,
        advanceTotalBp: 10000,
        fixedInstallments: [
          { month: 5, day: 16 },
          { month: 8, day: 20 },
          { month: 11, day: 16 },
          { month: 2, day: 16 },
        ],
      },
    },
    dueDates: {
      balanceAndFirstAdvance: { month: 6, day: 30 },
      secondAdvance: { month: 11, day: 30 },
    },
    coefficientGroups: [
      {
        id: 'alimentari',
        label: 'Industrie alimentari e delle bevande',
        coefficientBp: 4000,
        atecoPrefixes: ['10', '11'],
      },
      {
        id: 'commercio',
        label: "Commercio all'ingrosso e al dettaglio",
        coefficientBp: 4000,
        atecoPrefixes: ['45', '46', '47'],
      },
      {
        id: 'ambulante-alimentari',
        label: 'Commercio ambulante di prodotti alimentari e bevande',
        coefficientBp: 4000,
        atecoPrefixes: ['47.81'],
      },
      {
        id: 'ambulante-altro',
        label: 'Commercio ambulante di altri prodotti',
        coefficientBp: 5400,
        atecoPrefixes: ['47.82', '47.89'],
      },
      {
        id: 'costruzioni-immobiliari',
        label: 'Costruzioni e attività immobiliari',
        coefficientBp: 8600,
        atecoPrefixes: ['41', '42', '43', '68'],
      },
      {
        id: 'intermediari',
        label: 'Intermediari del commercio',
        coefficientBp: 6200,
        atecoPrefixes: ['46.1'],
      },
      {
        id: 'alloggio-ristorazione',
        label: 'Servizi di alloggio e ristorazione',
        coefficientBp: 4000,
        atecoPrefixes: ['55', '56'],
      },
      {
        id: 'professionali',
        label:
          'Attività professionali, scientifiche, tecniche, sanitarie, di istruzione, finanziarie e assicurative',
        coefficientBp: 7800,
        atecoPrefixes: [
          '64',
          '65',
          '66',
          '69',
          '70',
          '71',
          '72',
          '73',
          '74',
          '75',
          '85',
          '86',
          '87',
          '88',
        ],
      },
      {
        id: 'altre',
        label: 'Altre attività economiche',
        coefficientBp: 6700,
        atecoPrefixes: [],
      },
    ],
  };
}

export const DEFAULT_PARAMETERS: TaxYearParameters[] = [
  base(2024),
  base(2025),
  base(2026),
  base(2027),
];
