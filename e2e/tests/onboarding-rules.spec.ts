import { test, expect } from '@playwright/test';
import { ekyc, latestOtp, newPhone, register, signIn, uploadIdCard, PASSWORD } from './helpers';

test.describe('registration validation', () => {
  test('field messages', async ({ page }) => {
    await page.goto('/register');
    await page.getByTestId('phone').fill('0123456789');
    await page.getByTestId('email').fill('not-an-email');
    await page.getByTestId('password').fill('password');
    await page.getByTestId('register-submit').click();
    await expect(page.getByText('Enter a valid 10-digit mobile number starting with 03, 05, 07, 08 or 09.')).toBeVisible();
    await expect(page.getByText('Enter a valid email address.')).toBeVisible();
    await expect(page.getByText('Password must be 8–32 characters and include an uppercase letter, a lowercase letter and a number.')).toBeVisible();
    await expect(page.getByText('You must accept the terms and conditions to continue.')).toBeVisible();
  });

  test('wrong OTP shows attempts left; already registered number is refused', async ({ page }) => {
    await page.goto('/register');
    await page.getByTestId('phone').fill('0902000002');
    await page.getByTestId('email').fill('x@example.test');
    await page.getByTestId('password').fill(PASSWORD);
    await page.getByTestId('confirm-password').fill(PASSWORD);
    await page.getByTestId('accept-terms').check();
    await page.getByTestId('register-submit').click();
    await expect(page.getByText('This mobile number is already registered. Sign in instead.').first()).toBeVisible();

    const phone = newPhone();
    await page.getByTestId('phone').fill(phone);
    await page.getByTestId('register-submit').click();
    await page.getByTestId('otp-code').fill('000000');
    await page.getByTestId('otp-submit').click();
    await expect(page.getByTestId('otp-error')).toHaveText('The code is incorrect. You have 4 attempts left.');
    await expect(page.getByTestId('otp-resend')).toBeDisabled();
  });
});

test.describe('eKYC decision table', () => {
  async function toIdentity(page: import('@playwright/test').Page) {
    const phone = newPhone();
    await register(page, phone, `${phone}@example.test`);
    await signIn(page, phone);
    await page.goto('/app/onboarding');
  }

  test('expired ID card → ID_EXPIRED', async ({ page }) => {
    await toIdentity(page);
    await uploadIdCard(page, 'dung');
    await expect(page.getByTestId('ekyc-error')).toHaveText('Your ID card has expired. Use a valid ID card.');
  });

  test('19 years old → AGE_NOT_ELIGIBLE', async ({ page }) => {
    await toIdentity(page);
    await uploadIdCard(page, 'ha');
    await expect(page.getByTestId('ekyc-error')).toHaveText('You must be between 20 and 60 years old to apply.');
  });

  test('unreadable twice → manual entry offered', async ({ page }) => {
    await toIdentity(page);
    await uploadIdCard(page, 'unreadable');
    await expect(page.getByTestId('ekyc-error')).toHaveText("We couldn't read your ID card. Retake the photo in good light and try again.");
    await page.getByTestId('id-card-submit').click();
    await expect(page.getByTestId('ekyc-error')).toHaveText('We still couldn’t read your ID card. You can enter your details manually.');
    await expect(page.getByTestId('enter-manually')).toBeVisible();
  });

  test('image smaller than 800 × 500 is refused before upload', async ({ page }) => {
    await toIdentity(page);
    await page.getByTestId('id-front').locator('input[type=file]').setInputFiles(ekyc('too-small-700x450.png'));
    await expect(page.getByTestId('id-front').getByRole('alert')).toHaveText('The image must be at least 800 × 500 pixels.');
  });

  test('face score 45 three times → locked until next business day', async ({ page }) => {
    await toIdentity(page);
    await uploadIdCard(page, 'chi');
    await page.getByTestId('ocr-confirm').click();
    for (const left of [2, 1]) {
      await page.getByTestId('selfie').locator('input[type=file]').setInputFiles(ekyc('chi-selfie.png'));
      await page.getByTestId('selfie-submit').click();
      await expect(page.getByTestId('ekyc-error')).toHaveText(`Your selfie doesn't match the photo on your ID card. You have ${left} attempts left today.`);
    }
    await page.getByTestId('selfie').locator('input[type=file]').setInputFiles(ekyc('chi-selfie.png'));
    await page.getByTestId('selfie-submit').click();
    await expect(page.getByTestId('ekyc-locked')).toContainText('Identity verification is locked after 3 failed attempts. Try again after 16 Nov 2026.');
  });
});

test('AML blacklist persona is rejected without a banker', async ({ page }) => {
  const phone = newPhone();
  const email = `${phone}@example.test`;
  await register(page, phone, email);
  await signIn(page, phone);
  const { passEkyc, fillDetailsAndDocs } = await import('./helpers');
  await passEkyc(page, 'em');
  await fillDetailsAndDocs(page);
  await expect(page.getByTestId('onboarding-status')).toHaveText('Not approved');
  await expect(page.getByTestId('rejection-message')).toHaveText("We're unable to open an account for you at this time.");
  expect(await latestOtp(page, email)).toMatch(/\d{6}/);
});
