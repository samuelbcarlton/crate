import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const navigation = (page: Page) => page.getByRole('navigation', { name: 'Main navigation' });

test('shop hero, keyboard, reduced motion and responsive accessibility', async ({ page }, testInfo) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(navigation(page).getByRole('link')).toHaveCount(5);
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth,
  )).toBe(true);
  const assets = await page.evaluate(() => performance
    .getEntriesByType('resource')
    .filter((entry): entry is PerformanceResourceTiming => entry.name.includes('shop-interior') && 'decodedBodySize' in entry)
    .map((entry) => entry.decodedBodySize));
  expect(assets.some((bytes) => bytes > 0 && bytes < (testInfo.project.name === 'mobile' ? 110_000 : 250_000))).toBe(true);
  const animations = await page.evaluate(() => document.getAnimations().filter((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity,
  ).length);
  expect(animations).toBe(0);
  const screenshotDir = process.env.CRATE_SCREENSHOTS;
  if (screenshotDir) {
    await page.screenshot({ path: join(screenshotDir, `crate-${testInfo.project.name}.png`), fullPage: true, animations: 'disabled' });
  }
  const initial = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(initial.violations).toEqual([]);
  for (const area of ['Crates', 'Listening Booth', 'Counter', 'Checkout']) {
    const link = navigation(page).getByRole('link', { name: area, exact: true });
    await link.click();
    await expect(link).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const scan = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations).toEqual([]);
  }
  expect(failures).toEqual([]);
});

test('shop motion can be paused and resumed', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await page.getByRole('button', { name: 'Pause motion' }).click();
  await expect(page.getByRole('button', { name: 'Resume motion' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.getAnimations()
    .filter((animation) => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity)
    .length)).toBe(0);
  await navigation(page).getByRole('link', { name: 'Crates', exact: true }).click();
  await navigation(page).getByRole('link', { name: 'Shop', exact: true }).click();
  await page.getByRole('button', { name: 'Resume motion' }).click();
  await expect(page.getByRole('button', { name: 'Pause motion' })).toBeVisible();
});

test('drafts, comparison and ordered downloads survive the shop journey', async ({ page }) => {
  await page.goto('/');
  await navigation(page).getByRole('link', { name: 'Crates', exact: true }).click();
  const search = page.getByLabel('Search recordings');
  await search.fill('Dry Creek Mercy');
  await page.getByRole('button', { name: /Compare Dry Creek Mercy.*studio/i }).click();
  await expect(page.getByRole('combobox', { name: 'First recording' })).toHaveValue('dry-creek-studio');
  await page.getByRole('combobox', { name: 'Second recording' }).selectOption('south-of-sable');
  await page.getByRole('button', { name: 'Prefer first' }).click();
  await expect(page.getByRole('heading', { name: 'Recommendations' })).toBeVisible();
  await expect(page.getByText('1 saved comparison', { exact: true })).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Crates', exact: true }).click();
  await search.fill('Dry Creek Mercy');
  const collectionName = page.getByRole('textbox', { name: 'New collection name' });
  for (const name of ['Night Drive', 'Late Set']) {
    await collectionName.fill(name);
    await page.getByRole('button', { name: 'Create collection' }).click();
    await page.getByRole('combobox', { name: 'Add to collection' }).selectOption({ label: name });
    await page.getByRole('button', { name: new RegExp(`^Add .+ to ${name}$`) }).first().click();
  }

  const chooser = page.getByRole('combobox', { name: 'Add to collection' });
  await chooser.selectOption({ label: 'Night Drive' });
  await search.fill('South of Sable');
  const secondTitle = 'South of Sable';
  await page.getByRole('button', { name: `Add ${secondTitle} to Night Drive` }).click();

  await navigation(page).getByRole('link', { name: 'Counter' }).click();
  await page.getByRole('button', { name: 'Live recordings' }).click();
  await page.getByRole('checkbox', { name: 'Enable Walt' }).uncheck();
  await expect(page.getByText(/Walt is off/)).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Checkout' }).click();
  await page.getByRole('combobox', { name: 'Draft collection' }).selectOption({ label: 'Night Drive' });
  await page.getByRole('button', { name: `Move ${secondTitle} up` }).click();
  await page.reload();
  const drafts = page.getByRole('combobox', { name: 'Draft collection' });
  await drafts.selectOption({ label: 'Late Set' });
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(1);
  await drafts.selectOption({ label: 'Night Drive' });
  await expect(page.getByRole('button', { name: /^Remove / })).toHaveCount(2);

  for (const format of ['JSON', 'CSV']) {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: `Export ${format}` }).click();
    const download = await pending;
    const filename = await download.path();
    const contents = await readFile(filename, 'utf8');
    expect(download.suggestedFilename()).toMatch(new RegExp(`\\.${format.toLowerCase()}$`));
    expect(contents).toContain(secondTitle);
    if (format === 'JSON') {
      const draft = JSON.parse(contents) as { tracks: { position: number; title: string }[] };
      expect(draft.tracks.map(({ position, title }) => [position, title])).toEqual([
        [1, secondTitle], [2, 'Dry Creek Mercy'],
      ]);
    } else {
      expect(contents.indexOf(secondTitle)).toBeLessThan(contents.indexOf('Dry Creek Mercy'));
    }
  }
  await navigation(page).getByRole('link', { name: 'Listening Booth' }).click();
  await expect(page.getByText('1 saved comparison', { exact: true })).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Checkout' }).click();
  await page.getByRole('button', { name: 'Reset shop data' }).click();
  await page.getByRole('button', { name: 'Confirm reset' }).click();
  await expect(page.getByRole('combobox', { name: 'Draft collection' })).toHaveValue('after-hours');
  await navigation(page).getByRole('link', { name: 'Listening Booth' }).click();
  await expect(page.getByText('0 saved comparisons', { exact: true })).toBeVisible();
});
