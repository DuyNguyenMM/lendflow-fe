/**
 * Fixed wording for the Lab Console, and the one place that explains what each fault does. The
 * explanations matter more here than anywhere else: a switch that breaks the system on purpose is
 * only useful if the tester knows exactly what it breaks.
 */

export const TEXT = {
  appName: 'LendFlow Lab Console',
  networkError: 'The Lab API could not be reached. Check that it is running and try again.',
  serverError: 'Something went wrong in the Lab. Try again in a moment.',
  forbidden: 'The Lab needs the admin role.',
  notFound: 'That record does not exist.',
  signInTitle: 'Sign in to the Lab',
  signInKeycloak: 'Sign in with Keycloak',
  signInPassword: 'Sign in here instead',
  confirmTitle: 'Confirm this',
} as const;

export interface FaultNote { what: string; where: string }

/** The 22 backend switches of design section 9, each with what it does and where it bites. */
export const FAULTS: Record<string, FaultNote> = {
  'event-delay': { what: 'Every event waits 30 seconds before it is published', where: 'The syncing states in app A stay on screen' },
  'event-duplicate': { what: 'Every event is published twice', where: 'Proves the consumers are idempotent: nothing happens twice' },
  'idempotency-off': { what: 'Consumers stop checking whether they have seen an event', where: 'A duplicate now does the work twice — the bug the check prevents' },
  'event-reorder': { what: 'A status change is published before the event it belongs to', where: 'App A sees a loan go live before it is disbursed' },
  'consumer-down-b': { what: 'App B stops reading its topics', where: 'Onboarding and loan requests queue up, then catch up when it is off' },
  'poison-message': { what: 'Puts one unreadable message on a topic', where: 'It reaches the dead-letter list without blocking the partition' },
  'schema-v2-breaking': { what: 'App C renames a field in loan.disbursed', where: 'The consumer refuses it and the event is dead-lettered' },
  'rate-unit-mismatch': { what: 'App B sends 0.16 instead of 16.0 for a rate', where: 'App A shows a nonsense rate and the instalment is wrong' },
  'ekyc-timeout': { what: 'App B answers the identity check after five seconds', where: 'App A gives up at three and offers manual entry' },
  'grade-boundary': { what: 'A score exactly on a grade boundary falls to the lower grade', where: 'A customer on 700 is priced as a C, not a B' },
  'authority-limit': { what: "An officer's limit becomes one dong higher", where: 'Approving 300,000,001 is allowed when it should not be' },
  'emi-rounding': { what: 'The instalment is rounded down instead of up', where: 'The schedule no longer adds up to the principal' },
  'maker-checker-same': { what: 'One person may raise and approve the same disbursement', where: 'The control that needs two people is gone' },
  'dpd-group-boundary': { what: 'Day 10 stays in debt group 1', where: 'The group changes a day later than the policy says' },
  'otp-expiry-ignored': { what: 'A one-time code older than two minutes still works', where: 'The expiry stops protecting anything' },
  'upload-size-off': { what: 'The upload size check lets 15 MB through', where: 'A document far over the limit is accepted' },
  'infected-upload': { what: 'Every uploaded file comes back infected', where: 'Any upload is refused with DOC_INFECTED and nothing is stored' },
  'ltv-boundary': { what: 'A secured loan above the loan-to-value is accepted', where: 'The bank lends more than the collateral allows' },
  'disburse-before-pledge': { what: 'A secured loan can be paid out before the security is registered', where: 'The money leaves with nothing securing it' },
  'secured-rate-floor': { what: 'The 9% floor on a secured rate is removed', where: 'A grade-A secured loan is priced below the floor' },
  'flaky-errors': { what: 'One call in five fails with a 500', where: 'Every screen has to survive a server error' },
  'slow-api': { what: 'Every call takes three seconds', where: 'Spinners, timeouts and double-submits show themselves' },
  'fixed-otp': { what: 'Every one-time code is 123456', where: 'A test does not have to read the inbox' },
};

export const faultNote = (key: string): FaultNote =>
  FAULTS[key] ?? { what: 'No description yet', where: '' };

/** Which part of the system a fault belongs to, for grouping the switchboard. */
export const FAULT_GROUPS: Array<{ title: string; hint: string; keys: string[] }> = [
  {
    title: 'Events and messaging',
    hint: 'What happens between the services, where the design puts its hardest promises.',
    keys: ['event-delay', 'event-duplicate', 'idempotency-off', 'event-reorder', 'consumer-down-b', 'poison-message', 'schema-v2-breaking', 'rate-unit-mismatch'],
  },
  {
    title: 'Business rules',
    hint: 'A rule made subtly wrong: the kind of bug a careless test walks straight past.',
    keys: ['grade-boundary', 'authority-limit', 'emi-rounding', 'dpd-group-boundary', 'ltv-boundary', 'secured-rate-floor', 'maker-checker-same', 'disburse-before-pledge'],
  },
  {
    title: 'The customer journey',
    hint: 'Checks that protect the customer, switched off one at a time.',
    keys: ['ekyc-timeout', 'otp-expiry-ignored', 'upload-size-off', 'infected-upload', 'fixed-otp'],
  },
  {
    title: 'The services themselves',
    hint: 'Slow and flaky, which every screen has to survive.',
    keys: ['flaky-errors', 'slow-api'],
  },
];

export const TOPICS = [
  'lendflow.customer.v1',
  'lendflow.loan.v1',
  'lendflow.contract.v1',
  'lendflow.payment.v1',
  'lendflow.collateral.v1',
];

export const REFUSAL_HELP: Record<string, string> = {
  UNKNOWN_FAULT: 'There is no fault with that name. The switchboard lists every one the services know.',
  NOT_A_DEAD_LETTER: 'That event was handled normally, so there is nothing to replay.',
  FORBIDDEN: TEXT.forbidden,
  NOT_FOUND: TEXT.notFound,
};

export const refusalHelp = (code: string | null): string | null => (code ? REFUSAL_HELP[code] ?? null : null);
