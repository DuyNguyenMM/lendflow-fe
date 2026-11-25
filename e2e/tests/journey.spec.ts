import { test, expect } from '@playwright/test';
import { advanceDays, customerId, fillDetailsAndDocs, latestOtp, mockAction, mockState, newPhone, passEkyc, register, signIn } from './helpers';

test('happy path: register → eKYC → verified → 40M Personal Loan auto-approved → sign → disbursed → pay', async ({ page }) => {
  const phone = newPhone();
  const email = `an.${phone}@example.test`;
  await register(page, phone, email);
  await signIn(page, phone);

  await expect(page.getByTestId('dashboard-onboarding-status')).toHaveText('Identity check needed');
  await expect(page.getByTestId('apply-locked-reason')).toHaveText('Complete identity verification to apply for a loan.');

  await passEkyc(page, 'an');
  await expect(page.getByTestId('face-score')).toContainText('92 / 100');
  await fillDetailsAndDocs(page);
  await expect(page.getByTestId('onboarding-status')).toHaveText('Under review');

  // KYC officer approves in app B (simulated); A sees it after the event arrives.
  await mockAction(page, 'kyc.approve', await customerId(page, phone));
  await expect(page.getByTestId('onboarding-status')).toHaveText('Verified');

  // Apply: 40M / 12 months, grade A (score 760) → R4 auto-approval.
  await page.getByTestId('apply-now').click();
  await page.getByLabel('Personal Loan').check();
  await page.getByTestId('amount').fill('40,000,000');
  await page.getByTestId('term').fill('12');
  await page.getByTestId('purpose').selectOption('Home improvement');
  await expect(page.getByTestId('quote-rate')).toHaveText('14% p.a.');
  await expect(page.getByTestId('quote-emi')).toHaveText('3,592,000 VND');
  await expect(page.getByTestId('quote-fee')).toHaveText('400,000 VND');
  await page.getByTestId('apply-submit').click();

  await expect(page.getByTestId('application-status')).toHaveText('Approved');
  await page.getByTestId('go-to-contract').click();
  await expect(page.getByTestId('contract-status')).toHaveText('Ready to sign');
  await expect(page.getByTestId('c-net')).toHaveText('39,600,000 VND');

  await page.getByTestId('sign-agree').check();
  await page.getByTestId('sign-send-code').click();
  await page.getByTestId('sign-code').fill(await latestOtp(page, email));
  await page.getByTestId('sign-submit').click();
  await expect(page.getByTestId('contract-status')).toHaveText('Signed — awaiting disbursement');

  const no = (await page.getByTestId('contract-no').textContent())!;
  await mockAction(page, 'contract.disburse', no);
  await expect(page.getByTestId('contract-status')).toHaveText('Active');
  await expect(page.getByTestId('next-due-date')).toHaveText('15 Dec 2026');
  await expect(page.getByTestId('schedule-table').locator('tbody tr')).toHaveCount(12);

  await page.getByTestId('pay-review').click();
  await page.getByTestId('pay-confirm').click();
  await expect(page.getByTestId('payments-table')).toContainText('Completed');
  await expect(page.getByTestId('schedule-row-1')).toContainText('Paid');
});

test('overdue: missing the first instalment makes the loan overdue with debt group by DPD', async ({ page }) => {
  await page.goto('/');
  await signIn(page, '0902000003'); // Phuc: active loan, instalment 4 due 10 Dec 2026
  await page.goto('/app/loans');
  await page.getByTestId('contracts-table').getByRole('link').first().click();
  await expect(page.getByTestId('contract-status')).toHaveText('Active');
  await advanceDays(page, 26); // 15 Nov + 26 = 11 Dec → 1 day past due
  await page.reload();
  await expect(page.getByTestId('contract-status')).toHaveText('Overdue');
  await expect(page.getByTestId('dpd')).toHaveText('1');
  const s = await mockState(page);
  expect(s.contracts.find((k: { customerId: string }) => k.customerId === 'CUS-000003').dpd).toBe(1);
});

test('R1: customer with an overdue loan is rejected automatically', async ({ page }) => {
  await page.goto('/');
  await signIn(page, '0902000001'); // Khoa
  await expect(page.getByTestId('overdue-banner')).toBeVisible();
  await page.goto('/app/loans/apply');
  await page.getByLabel('Personal Loan').check();
  await page.getByTestId('amount').fill('20,000,000');
  await page.getByTestId('term').fill('12');
  await page.getByTestId('purpose').selectOption('Travel');
  await page.getByTestId('apply-submit').click();
  await expect(page.getByTestId('application-status')).toHaveText('Not approved');
  await expect(page.getByTestId('rejection-message')).toHaveText('You have an overdue loan. Pay it before applying again.');
});

test('manual review + counter-offer accepted', async ({ page }) => {
  await page.goto('/');
  await signIn(page, '0902000002'); // Quynh, grade A, 30M income
  await page.goto('/app/loans/apply');
  await page.getByLabel('Personal Loan').check();
  await page.getByTestId('amount').fill('120,000,000');
  await page.getByTestId('term').fill('24');
  await page.getByTestId('purpose').selectOption('Education');
  await page.getByTestId('apply-submit').click();
  await expect(page.getByTestId('application-status')).toHaveText('Under review');
  const appId = (await page.getByTestId('application-id').textContent())!;
  await mockAction(page, 'loan.counter', appId, { amount: 100_000_000, termMonths: 24 });
  await expect(page.getByTestId('application-status')).toHaveText('Offer to review');
  await expect(page.getByTestId('offer-amount')).toHaveText('100,000,000 VND');
  await page.getByTestId('offer-accept').click();
  await expect(page.getByTestId('application-status')).toHaveText('Approved');
  await expect(page.getByTestId('go-to-contract')).toBeVisible();
});
