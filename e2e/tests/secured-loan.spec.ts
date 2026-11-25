import { test, expect } from '@playwright/test';
import { doc, latestOtp, mockAction, mockState, signIn } from './helpers';

test('secured loan: car appraised 800M, 480M is exactly 60% LTV → pledge required before disbursement', async ({ page }) => {
  await page.goto('/');
  await signIn(page, '0902000002');
  await page.goto('/app/loans/apply');
  await page.locator('input[name=product][value=SL]').check();
  await page.locator('input[name=colType][value=CAR]').check();
  await page.getByTestId('amount').fill('480,000,000');
  await page.getByTestId('term').fill('85');
  await expect(page.getByText('Choose a term between 12 and 84 months.')).toBeVisible();
  await page.getByTestId('term').fill('60');
  await page.getByTestId('purpose').selectOption('Business');
  await page.getByTestId('collateral-description').fill('Toyota Camry 2.5Q, plate 51K-123.45');
  await page.getByTestId('collateral-value').fill('800,000,000');
  await page.getByTestId('collateral-year').fill('2022');
  await page.getByLabel('Only me').check();
  await page.getByTestId('apply-submit').click();
  await expect(page.getByText('Upload vehicle registration certificate.')).toBeVisible();
  for (const [type, file] of [['VEHICLE_REGISTRATION', 'vehicle-registration.pdf'], ['VEHICLE_PHOTOS', 'car-photo.jpg'], ['VEHICLE_INSURANCE', 'vehicle-insurance.pdf']]) {
    await page.getByTestId(`doc-${type}`).locator('input[type=file]').setInputFiles(doc(file));
    await expect(page.getByTestId(`doc-${type}`).getByText(file)).toBeVisible();
  }
  await expect(page.getByTestId('quote-rate')).toHaveText('10% p.a.'); // grade A 14% − 4
  await page.getByTestId('apply-submit').click();

  await expect(page.getByTestId('application-status')).toHaveText('Under review'); // secured is never auto-approved
  await expect(page.getByTestId('collateral-status')).toHaveText('Being appraised');
  const appId = (await page.getByTestId('application-id').textContent())!;
  const colId = (await mockState(page)).applications.find((a: { id: string }) => a.id === appId).collateral.id;
  await mockAction(page, 'collateral.appraise', colId, { value: 800_000_000 });
  await expect(page.getByTestId('max-amount')).toHaveText('480,000,000 VND');
  await expect(page.getByTestId('ltv')).toHaveText('60.00%');
  await mockAction(page, 'loan.approve', appId);
  await page.getByTestId('go-to-contract').click();

  await page.getByTestId('sign-agree').check();
  await page.getByTestId('sign-send-code').click();
  await page.getByTestId('sign-code').fill(await latestOtp(page, 'quynh@example.test'));
  await page.getByTestId('sign-submit').click();
  await expect(page.getByTestId('contract-status')).toHaveText('Signed — awaiting disbursement');
  const no = (await page.getByTestId('contract-no').textContent())!;

  // Disbursement is refused until the collateral is pledged.
  const refused = await page.evaluate(async (target) => (await fetch('/api/__mock/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'contract.disburse', target }) })).status, no);
  expect(refused).toBe(409);
  await mockAction(page, 'contract.pledge', no);
  await expect(page.getByTestId('contract-collateral-status')).toHaveText('Registered as security');
  await mockAction(page, 'contract.disburse', no);
  await expect(page.getByTestId('contract-status')).toHaveText('Active');

  // Early settlement in the first 12 months: 3% fee.
  await page.getByTestId('settle-quote').click();
  await expect(page.getByTestId('settlement-breakdown')).toContainText('Early repayment fee (3%)');
  await expect(page.getByTestId('settlement-total')).toHaveText('494,400,000 VND');
  await page.getByTestId('pay-confirm').click();
  await expect(page.getByTestId('contract-status')).toHaveText('Settled early');
  await mockAction(page, 'contract.release', no);
  await expect(page.getByTestId('contract-collateral-status')).toHaveText('Released');
});
