import { type Page, expect } from '@playwright/test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const EKYC_DIR = path.resolve(here, '../../test-data/ekyc');
export const DOCS_DIR = path.resolve(here, '../../test-data/documents');
export const ekyc = (f: string) => path.join(EKYC_DIR, f);
export const doc = (f: string) => path.join(DOCS_DIR, f);
export const PASSWORD = 'Lendflow1';

/** Unique valid mobile number per test run. */
export const newPhone = () => `09${String(Date.now()).slice(-8)}`;

/* ----- mock API back door (only exists with VITE_API_MOCK=on) ----- */
export async function mockState(page: Page) {
  return page.evaluate(() => fetch('/api/__mock/state').then((r) => r.json()));
}
export async function mockAction(page: Page, action: string, target: string, extra: Record<string, unknown> = {}) {
  const res = await page.evaluate(async (b) => {
    const r = await fetch('/api/__mock/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
    return { status: r.status, body: await r.json() };
  }, { action, target, ...extra });
  expect(res.status, JSON.stringify(res.body)).toBe(200);
}
export async function advanceDays(page: Page, days: number) {
  await page.evaluate((d) => fetch('/api/__mock/business-date', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ days: d }) }), days);
}
/** Reads the newest 6-digit code sent to the given email (Mailpit stand-in). */
export async function latestOtp(page: Page, email: string): Promise<string> {
  let code = '';
  await expect.poll(async () => {
    const s = await mockState(page);
    const m = s.mailbox.find((x: { to: string; subject: string }) => x.to === email && /\d{6}/.test(x.subject));
    code = m ? /(\d{6})/.exec(m.subject)![1] : '';
    return code;
  }).not.toBe('');
  return code;
}

/* ----- journey steps ----- */
export async function register(page: Page, phone: string, email: string) {
  await page.goto('/register');
  await page.getByTestId('phone').fill(phone);
  await page.getByTestId('email').fill(email);
  await page.getByTestId('password').fill(PASSWORD);
  await page.getByTestId('confirm-password').fill(PASSWORD);
  await page.getByTestId('accept-terms').check();
  await page.getByTestId('register-submit').click();
  await expect(page.getByTestId('otp-form')).toBeVisible();
  await page.getByTestId('otp-code').fill(await latestOtp(page, email));
  await page.getByTestId('otp-submit').click();
  await expect(page.getByTestId('otp-success')).toBeVisible();
}

export async function signIn(page: Page, phone: string, password = PASSWORD) {
  await page.goto('/sign-in');
  await page.getByTestId('phone').fill(phone);
  await page.getByTestId('password').fill(password);
  await page.getByTestId('sign-in-submit').click();
  await expect(page.getByTestId('sign-out')).toBeVisible();
}

export async function uploadIdCard(page: Page, persona: string) {
  await page.getByTestId('id-front').locator('input[type=file]').setInputFiles(ekyc(`${persona}-id-front.png`));
  await page.getByTestId('id-back').locator('input[type=file]').setInputFiles(ekyc(`${persona}-id-back.png`));
  await page.getByTestId('id-card-submit').click();
}

export async function passEkyc(page: Page, persona: string) {
  await page.goto('/app/onboarding');
  await uploadIdCard(page, persona);
  await page.getByTestId('ocr-confirm').click();
  await page.getByTestId('selfie').locator('input[type=file]').setInputFiles(ekyc(`${persona}-selfie.png`));
  await page.getByTestId('selfie-submit').click();
  await expect(page.getByTestId('ekyc-passed')).toBeVisible();
}

export async function fillDetailsAndDocs(page: Page, income = '25,000,000') {
  await page.getByTestId('to-details').click();
  await page.getByLabel('Salaried employee').check();
  await page.getByTestId('occupation').fill('Accountant');
  await page.getByTestId('employer').fill('Saigon Trading Co.');
  await page.getByTestId('monthly-income').fill(income);
  await page.getByTestId('existing-debt').fill('0');
  await page.getByTestId('details-submit').click();
  await page.getByTestId('doc-INCOME_PROOF').locator('input[type=file]').setInputFiles(doc('payslips-3-months.pdf'));
  await expect(page.getByTestId('doc-INCOME_PROOF').getByText('payslips-3-months.pdf')).toBeVisible();
  await page.getByTestId('doc-EMPLOYMENT_CONTRACT').locator('input[type=file]').setInputFiles(doc('employment-contract.pdf'));
  await expect(page.getByTestId('doc-EMPLOYMENT_CONTRACT').getByText('employment-contract.pdf')).toBeVisible();
  await page.getByTestId('documents-continue').click();
  await page.getByTestId('onboarding-submit').click();
}

export async function customerId(page: Page, phone: string): Promise<string> {
  const s = await mockState(page);
  return s.customers.find((c: { phone: string }) => c.phone === phone).id;
}
