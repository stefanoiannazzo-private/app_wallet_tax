/**
 * Modello dati (F0-10). Importi sempre in centesimi interi (bigint in mode
 * "number": restano sotto Number.MAX_SAFE_INTEGER per qualunque importo realistico).
 * Percentuali in punti base (1% = 100).
 */
import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const id = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp('updated_at', { withTimezone: true }).notNull().defaultNow();
const money = (name: string) => bigint(name, { mode: 'number' });

// ---------------------------------------------------------------- Enum

export const userRole = pgEnum('user_role', ['user', 'superadmin']);
export const socialSecurityScheme = pgEnum('social_security_scheme', [
  'gestione_separata',
  'artigiani',
  'commercianti',
  'cassa_professionale',
]);
export const advanceMethod = pgEnum('advance_method', ['storico', 'previsionale']);
export const fiscalYearStatus = pgEnum('fiscal_year_status', ['in_corso', 'chiuso', 'dichiarato']);
export const documentKind = pgEnum('document_kind', ['dichiarazione', 'evento', 'altro']);
export const eventCategory = pgEnum('event_category', ['multa', 'tributo', 'cartella', 'altro']);
export const authTokenKind = pgEnum('auth_token_kind', ['verify_email', 'reset_password']);
export const subscriptionStatus = pgEnum('subscription_status', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'incomplete',
]);

// ---------------------------------------------------------------- Utenti

export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email').notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    /** Null per chi accede solo con Apple/Google. */
    passwordHash: text('password_hash'),
    role: userRole('role').notNull().default('user'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** Cancellazione GDPR: i dati personali vengono rimossi, la riga resta per l'audit. */
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
  },
  (t) => [uniqueIndex('users_email_unique').on(sql`lower(${t.email})`)],
);

export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    provider: text('provider').notNull(), // 'apple' | 'google'
    providerUserId: text('provider_user_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.provider, t.providerUserId] })],
);

/** Sessioni di accesso. L'id è l'hash SHA-256 del token nel cookie: il token in chiaro non si salva. */
export const sessions = pgTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    userAgent: text('user_agent'),
    createdAt: createdAt(),
  },
  (t) => [index('sessions_user_idx').on(t.userId)],
);

/** Token monouso per verifica email e reset password (salvato come hash). */
export const authTokens = pgTable(
  'auth_tokens',
  {
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: authTokenKind('kind').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('auth_tokens_user_kind_idx').on(t.userId, t.kind)],
);

// ---------------------------------------------------------------- Parametri (F1-03, F1-04)

/**
 * Parametri fiscali di un anno (aliquote, coefficienti, minimali INPS, scadenze).
 * `data` segue `TaxYearParameters` di @wallet/tax-engine ed è validato dall'API.
 * Modificabile dal superadmin senza rilasciare l'app.
 */
export const taxParameters = pgTable('tax_parameters', {
  year: smallint('year').primaryKey(),
  validated: boolean('validated').notNull().default(false),
  data: jsonb('data').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id),
  updatedAt: updatedAt(),
});

export const atecoCodes = pgTable(
  'ateco_codes',
  {
    code: text('code').primaryKey(), // es. "62.01.00"
    description: text('description').notNull(),
    /** Gruppo di coefficiente di redditività (id in TaxYearParameters.coefficientGroups). */
    coefficientGroupId: text('coefficient_group_id').notNull(),
    classification: text('classification').notNull().default('ATECO 2025'),
  },
  (t) => [index('ateco_codes_group_idx').on(t.coefficientGroupId)],
);

// ---------------------------------------------------------------- Profilo fiscale (F1-05)

export const fiscalProfiles = pgTable('fiscal_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  vatOpenedOn: date('vat_opened_on').notNull(),
  scheme: socialSecurityScheme('scheme').notNull(),
  /** Solo per le casse professionali. */
  cassaCode: text('cassa_code'),
  /** Riduzione 35% per artigiani e commercianti. */
  reduction35: boolean('reduction_35').notNull().default(false),
  advanceMethod: advanceMethod('advance_method').notNull().default('storico'),
  /** L'utente ha i requisiti per l'aliquota agevolata del 5% (nuova attività). */
  startupRate: boolean('startup_rate').notNull().default(false),
  /** Casse professionali: aliquota e contributo minimo (SEMPLIFICAZIONE, vedi motore). */
  cassaRateBp: integer('cassa_rate_bp'),
  cassaMinimumCents: money('cassa_minimum_cents'),
  /** Dati per il prospetto F24 (facoltativi). */
  taxCode: text('tax_code'),
  inpsOfficeCode: text('inps_office_code'),
  inpsPosition: text('inps_position'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Una riga per attività/ATECO, con la sua quota di ricavi. */
export const profileActivities = pgTable(
  'profile_activities',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => fiscalProfiles.userId, { onDelete: 'cascade' }),
    atecoCode: text('ateco_code').notNull(),
    /** Quota dei ricavi in punti base; la somma per utente deve fare 10000 (controllo applicativo). */
    revenueShareBp: integer('revenue_share_bp').notNull(),
  },
  (t) => [
    uniqueIndex('profile_activities_user_ateco').on(t.userId, t.atecoCode),
    check('revenue_share_bp_range', sql`${t.revenueShareBp} between 0 and 10000`),
  ],
);

// ---------------------------------------------------------------- Documenti (F1-06, F2-01)

export const documents = pgTable(
  'documents',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: documentKind('kind').notNull(),
    /** Chiave nell'object storage cifrato in UE. Il file non sta nel database. */
    storageKey: text('storage_key').notNull().unique(),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    sha256: text('sha256').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('documents_user_idx').on(t.userId)],
);

// ---------------------------------------------------------------- Anni fiscali e dichiarazioni

export const fiscalYears = pgTable(
  'fiscal_years',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    year: smallint('year').notNull(),
    status: fiscalYearStatus('status').notNull().default('in_corso'),
    /** Totale ricavi inserito a mano per l'anno chiuso ma non ancora dichiarato. */
    declaredRevenueCents: money('declared_revenue_cents'),
    /** Stima dei ricavi dell'anno in corso. */
    estimatedRevenueCents: money('estimated_revenue_cents'),
    /** Correzione della stima in corso d'anno (es. +10% = 1000). Assunzione F1-08. */
    estimateAdjustmentBp: integer('estimate_adjustment_bp').notNull().default(0),
    /** Anno chiuso non ancora dichiarato: dati facoltativi inseriti a mano. */
    contributionsPaidCents: money('contributions_paid_cents'),
    taxAdvancesPaidCents: money('tax_advances_paid_cents'),
    contribAdvancesPaidCents: money('contrib_advances_paid_cents'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('fiscal_years_user_year').on(t.userId, t.year),
    check('fiscal_years_revenue_non_negative', sql`coalesce(${t.declaredRevenueCents}, 0) >= 0`),
  ],
);

/** Dati del quadro LM della dichiarazione (F1-06). */
export const taxReturns = pgTable(
  'tax_returns',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Anno d'imposta a cui si riferisce la dichiarazione. */
    taxYear: smallint('tax_year').notNull(),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    totalRevenueCents: money('total_revenue_cents').notNull(),
    contributionsDeductedCents: money('contributions_deducted_cents').notNull().default(0),
    taxDueCents: money('tax_due_cents').notNull().default(0),
    advancesPaidCents: money('advances_paid_cents').notNull().default(0),
    contribAdvancesPaidCents: money('contrib_advances_paid_cents').notNull().default(0),
    substituteRateBp: integer('substitute_rate_bp').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('tax_returns_user_year').on(t.userId, t.taxYear)],
);

export const taxReturnActivities = pgTable(
  'tax_return_activities',
  {
    taxReturnId: uuid('tax_return_id')
      .notNull()
      .references(() => taxReturns.id, { onDelete: 'cascade' }),
    atecoCode: text('ateco_code').notNull(),
    revenueCents: money('revenue_cents').notNull(),
  },
  (t) => [primaryKey({ columns: [t.taxReturnId, t.atecoCode] })],
);

/** Incassi registrati durante l'anno (principio di cassa). Facoltativi nell'MVP. */
export const receipts = pgTable(
  'receipts',
  {
    id: id(),
    fiscalYearId: uuid('fiscal_year_id')
      .notNull()
      .references(() => fiscalYears.id, { onDelete: 'cascade' }),
    atecoCode: text('ateco_code'),
    amountCents: money('amount_cents').notNull(),
    receivedOn: date('received_on').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [
    index('receipts_year_idx').on(t.fiscalYearId),
    check('receipts_amount_positive', sql`${t.amountCents} > 0`),
  ],
);

// ---------------------------------------------------------------- Eventi straordinari (F2)

export const extraordinaryEvents = pgTable(
  'extraordinary_events',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: eventCategory('category').notNull(),
    description: text('description').notNull(),
    amountCents: money('amount_cents').notNull(),
    dueOn: date('due_on').notNull(),
    /** Numero di rate se l'atto è rateizzato. */
    installments: smallint('installments').notNull().default(1),
    documentId: uuid('document_id').references(() => documents.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('events_user_idx').on(t.userId),
    check('events_amount_positive', sql`${t.amountCents} > 0`),
    check('events_installments_positive', sql`${t.installments} >= 1`),
  ],
);

// ---------------------------------------------------------------- Scadenzario (F1-10)

/**
 * Le scadenze si calcolano ogni volta dal motore (chiave stabile, es. "2027:giugno").
 * Qui si salva solo il versamento che l'utente dichiara di aver fatto (l'app non paga).
 */
export const deadlinePayments = pgTable(
  'deadline_payments',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deadlineKey: text('deadline_key').notNull(),
    paidOn: date('paid_on').notNull(),
    amountCents: money('amount_cents').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.deadlineKey] }),
    check('deadline_payments_amount_non_negative', sql`${t.amountCents} >= 0`),
  ],
);

// ---------------------------------------------------------------- Piano di accantonamento (F1-09)

/** Quota mensile da mettere da parte; rigenerata a ogni ricalcolo. */
export const savingPlanMonths = pgTable(
  'saving_plan_months',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Primo giorno del mese. */
    month: date('month').notNull(),
    /** Quota suggerita dal piano quando l'utente ha registrato il mese. */
    targetCents: money('target_cents').notNull().default(0),
    /** Quanto l'utente dichiara di aver messo da parte (salvadanaio virtuale). */
    savedCents: money('saved_cents').notNull().default(0),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.month] }),
    check('saving_month_first_day', sql`extract(day from ${t.month}) = 1`),
  ],
);

// ---------------------------------------------------------------- Piani e abbonamenti (F3)

export const plans = pgTable('plans', {
  id: text('id').primaryKey(), // 'base' | 'premium'
  name: text('name').notNull(),
  stripeMonthlyPriceId: text('stripe_monthly_price_id'),
  stripeYearlyPriceId: text('stripe_yearly_price_id'),
  trialDays: smallint('trial_days').notNull().default(0),
  active: boolean('active').notNull().default(true),
  /** Prezzi mostrati nella pagina abbonamento (quelli addebitati sono su Stripe). */
  priceMonthlyCents: integer('price_monthly_cents'),
  priceYearlyCents: integer('price_yearly_cents'),
  sortOrder: smallint('sort_order').notNull().default(0),
});

export const features = pgTable('features', {
  key: text('key').primaryKey(), // es. 'eventi_straordinari'
  description: text('description').notNull(),
  sortOrder: smallint('sort_order').notNull().default(0),
});

/** Il superadmin attiva o disattiva ogni funzione per piano. */
export const planFeatures = pgTable(
  'plan_features',
  {
    planId: text('plan_id')
      .notNull()
      .references(() => plans.id, { onDelete: 'cascade' }),
    featureKey: text('feature_key')
      .notNull()
      .references(() => features.key, { onDelete: 'cascade' }),
    enabled: boolean('enabled').notNull().default(true),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.planId, t.featureKey] })],
);

export const subscriptions = pgTable('subscriptions', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  planId: text('plan_id')
    .notNull()
    .references(() => plans.id),
  status: subscriptionStatus('status').notNull(),
  stripeCustomerId: text('stripe_customer_id').unique(),
  stripeSubscriptionId: text('stripe_subscription_id').unique(),
  currentPeriodEnd: timestamp('current_period_end', { withTimezone: true }),
  cancelAtPeriodEnd: boolean('cancel_at_period_end').notNull().default(false),
  updatedAt: updatedAt(),
});

// ---------------------------------------------------------- Notifiche (F1-13)

/** Preferenze dei promemoria. Senza riga valgono i valori predefiniti. */
export const notificationSettings = pgTable('notification_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** Promemoria delle scadenze. */
  deadlines: boolean('deadlines').notNull().default(true),
  /** Quanti giorni prima della scadenza. */
  daysBefore: smallint('days_before').notNull().default(7),
  /** Promemoria della quota mensile, il primo giorno del mese. */
  monthly: boolean('monthly').notNull().default(true),
  email: boolean('email').notNull().default(true),
  push: boolean('push').notNull().default(true),
  updatedAt: updatedAt(),
});

/** Iscrizioni Web Push di ogni dispositivo. */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    endpoint: text('endpoint').notNull(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('push_subscriptions_endpoint_unique').on(t.endpoint)],
);

/**
 * Promemoria già inviati: la chiave primaria impedisce i doppioni anche con più istanze dell'API.
 * key: "scadenza:<chiave scadenza>" o "mese:AAAA-MM".
 */
export const notificationsSent = pgTable(
  'notifications_sent',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: text('key').notNull(),
    sentAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

// ---------------------------------------------------------- Fondo dei 5 anni (F4)

/** Salvadanaio virtuale: nessun denaro custodito, solo quanto l'utente dichiara. */
export const fundSettings = pgTable('fund_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  startedOn: date('started_on').notNull(),
  /** Obiettivo scelto dall'utente; null = un anno di imposta e contributi stimati. */
  targetCents: money('target_cents'),
  /** Quota mensile scelta dall'utente; null = quanto manca diviso i mesi rimasti. */
  monthlyOverrideCents: money('monthly_override_cents'),
  updatedAt: updatedAt(),
});

export const fundMovementKind = pgEnum('fund_movement_kind', ['versamento', 'prelievo']);

export const fundMovements = pgTable(
  'fund_movements',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    on: date('on').notNull(),
    kind: fundMovementKind('kind').notNull(),
    /** Sempre positivo: il segno lo dà il tipo. */
    amountCents: money('amount_cents').notNull(),
    note: text('note'),
    createdAt: createdAt(),
  },
  (t) => [index('fund_movements_user_idx').on(t.userId, t.on)],
);

// ---------------------------------------------------------- Lista d'attesa (F3-07)

export const waitlist = pgTable(
  'waitlist',
  {
    id: id(),
    email: text('email').notNull(),
    /** Da dove arriva l'iscrizione (es. utm_source), per misurare i canali. */
    source: text('source'),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('waitlist_email_unique').on(sql`lower(${t.email})`)],
);
