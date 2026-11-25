import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { signIn } from './helpers';

const scan = (page: import('@playwright/test').Page) =>
  new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).exclude('#dev-panel').exclude('.dev-toggle').analyze();

for (const path of ['/', '/register', '/sign-in']) {
  test(`no WCAG A/AA violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('main')).toBeVisible();
    const r = await scan(page);
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.length}`)).toEqual([]);
  });
}

test('no WCAG A/AA violations on signed-in pages', async ({ page }) => {
  await page.goto('/');
  await signIn(page, '0902000003');
  for (const path of ['/app', '/app/loans', '/app/loans/apply', '/app/profile']) {
    await page.goto(path);
    await expect(page.locator('h1')).toBeVisible();
    const r = await scan(page);
    expect(r.violations.map((v) => `${path} ${v.id}: ${v.nodes.length}`)).toEqual([]);
  }
});
