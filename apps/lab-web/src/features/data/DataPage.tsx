import { useState } from 'react';
import { Alert, Button, Card, DescriptionList, Field, PageHeader, Select, TextInput } from '@lendflow/ui';
import { Api, useLabAction } from '../../api/endpoints';
import type { ShortcutResult } from '../../api/types';
import { RefusalAlert } from '../../shared/views';

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

const PERSONAS = [
  { key: 'an', note: 'Clean: score 760, grade A, a 40 million loan is approved automatically' },
  { key: 'binh', note: 'Face score 72, so the case needs a closer look' },
  { key: 'khoa', note: 'An overdue loan, so every new application is refused' },
  { key: 'lan', note: 'Owns an apartment worth 2 billion, for the secured path' },
  { key: 'minh', note: 'Owns a car worth 800 million, exactly at 60% loan-to-value' },
];

/**
 * The shortcuts of design section 9.1. Each one walks a whole journey through the real services —
 * no row is written behind their backs — and hands back the ids and credentials to carry on with.
 */
export function DataPage() {
  const [persona, setPersona] = useState('an');
  const [customerId, setCustomerId] = useState('');
  const [borrower, setBorrower] = useState('NGUYEN VAN AN');
  const [amount, setAmount] = useState('60000000');
  const [term, setTerm] = useState('12');
  const [rate, setRate] = useState('19');
  const [dpd, setDpd] = useState('15');

  const customer = useLabAction(
    (body: Record<string, unknown>, key) => Api.seedCustomer(body, key),
    (result) => { if (typeof result.customerId === 'string') setCustomerId(result.customerId); },
  );
  const contract = useLabAction((body: Record<string, unknown>, key) => Api.seedContract(body, key));
  const boundaries = useLabAction((_: unknown, key) => Api.debtGroupSet(key));

  return (
    <div className="lf-stack">
      <PageHeader
        title="Test data"
        subtitle="Shortcuts that walk the real journey for you, so a test can start where it means to start."
      />

      {(customer.isError || contract.isError || boundaries.isError) && (
        <RefusalAlert error={customer.error ?? contract.error ?? boundaries.error} testId="data-error" />
      )}

      <div className="compare">
        <Card title="A customer who is already verified" subtitle="Registration, the code, eKYC, documents and a KYC approval — in one call.">
          <div className="lf-stack">
            <Field label="Persona" hint="The test data decides what the identity check finds.">
              <Select value={persona} onChange={(e) => setPersona(e.target.value)} data-testid="seed-persona">
                {PERSONAS.map((p) => <option key={p.key} value={p.key}>{p.key} — {p.note}</option>)}
              </Select>
            </Field>
            <Button
              loading={customer.isPending}
              data-testid="seed-customer"
              onClick={() => customer.mutate({ body: { persona }, idempotencyKey: newKey() })}
            >
              Make a verified customer
            </Button>
            {customer.data && <Result result={customer.data} testId="seeded-customer" />}
          </div>
        </Card>

        <Card title="A loan that is already running" subtitle="At the number of overdue days you ask for, so the repayment screens have something to show.">
          <div className="lf-stack">
            <Field label="Customer" hint="Use one from the shortcut beside this, or any verified customer id." required>
              <TextInput data-testid="contract-customer" value={customerId} placeholder="CUS-000001" onChange={(e) => setCustomerId(e.target.value)} />
            </Field>
            <Field label="Borrower name">
              <TextInput data-testid="contract-borrower" value={borrower} onChange={(e) => setBorrower(e.target.value)} />
            </Field>
            <div className="lf-grid-2">
              <Field label="Amount"><TextInput data-testid="contract-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} /></Field>
              <Field label="Term (months)"><TextInput data-testid="contract-term" inputMode="numeric" value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
              <Field label="Rate (% a year)"><TextInput data-testid="contract-rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} /></Field>
              <Field label="Days past due" hint="0 for a loan in good standing."><TextInput data-testid="contract-dpd" inputMode="numeric" value={dpd} onChange={(e) => setDpd(e.target.value)} /></Field>
            </div>
            <Button
              loading={contract.isPending}
              disabled={!customerId.trim()}
              data-testid="seed-contract"
              onClick={() => contract.mutate({
                body: {
                  customerId: customerId.trim(),
                  borrowerName: borrower.trim(),
                  amount: Number(amount) || 60_000_000,
                  termMonths: Number(term) || 12,
                  annualRate: Number(rate) || 19,
                  dpd: Number(dpd) || 0,
                },
                idempotencyKey: newKey(),
              })}
            >
              Make a running loan
            </Button>
            {contract.data && <Result result={contract.data} testId="seeded-contract" />}
          </div>
        </Card>
      </div>

      <Card
        title="The five debt-group boundaries"
        subtitle="Five customers with loans at 9, 10, 91, 181 and 361 days past due — the days the groups change on."
      >
        <div className="lf-stack">
          <Button
            variant="secondary"
            loading={boundaries.isPending}
            data-testid="seed-boundaries"
            onClick={() => boundaries.mutate({ body: null, idempotencyKey: newKey() })}
          >
            Make the whole set
          </Button>
          <p className="lf-small lf-muted">
            It takes a moment: each one is a full journey through apps A, B and C. The answer lists every customer,
            contract and the debt group it should be in.
          </p>
          {boundaries.data && <Result result={boundaries.data} testId="seeded-boundaries" />}
        </div>
      </Card>

      <Alert tone="info" title="Nothing here is a back door">
        Every shortcut drives the same APIs a person would: the customer really registers, a banker really decides,
        app C really issues the contract. That is why the events show up in the journey view exactly as they would
        otherwise.
      </Alert>
    </div>
  );
}

/** Shows whatever a shortcut answered: the fields differ per shortcut, and all of them matter. */
function Result({ result, testId }: { result: ShortcutResult; testId: string }) {
  const entries = Object.entries(result).filter(([k]) => k !== 'note');
  return (
    <div className="lf-stack-sm" data-testid={testId}>
      {typeof result.note === 'string' && <Alert tone="success">{result.note}</Alert>}
      <DescriptionList
        columns={2}
        items={entries.map(([term, value]) => ({
          term,
          value: typeof value === 'object' && value !== null
            ? <pre style={{ margin: 0 }}>{JSON.stringify(value, null, 2)}</pre>
            : <span className="lf-mono">{String(value)}</span>,
        }))}
      />
    </div>
  );
}

export default DataPage;
