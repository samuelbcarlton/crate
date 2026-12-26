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
  await expect(page.getByRole('heading', { name: 'Crate After Hours' })).toBeAttached();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await expect(navigation(page).getByRole('link')).toHaveCount(6);
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth <= window.innerWidth,
  )).toBe(true);
  const assets = await page.evaluate(() => performance
    .getEntriesByType('resource')
    .filter((entry): entry is PerformanceResourceTiming => entry.name.includes('/after-hours/') && 'decodedBodySize' in entry)
    .map((entry) => entry.decodedBodySize));
  expect(assets.length).toBeGreaterThanOrEqual(7);
  expect(assets.every((bytes) => bytes > 0)).toBe(true);
  expect(assets.reduce((sum, bytes) => sum + bytes, 0)).toBeLessThan(125_000);
  expect(await page.locator('.room-plate').evaluate((image) => getComputedStyle(image).imageRendering)).toBe('pixelated');
  const room = await page.locator('.room-plate').boundingBox();
  expect(room).not.toBeNull();
  expect(room!.width / room!.height).toBeCloseTo(512 / 341, 2);
  expect(room!.width).toBeGreaterThan((page.viewportSize()?.width ?? 0) * .8);
  await expect(page.getByRole('group', { name: 'On the Turntable' })).toBeVisible();
  await expect(page.getByText('No audio source connected')).toBeVisible();
  await expect(page.locator('audio, video, iframe')).toHaveCount(0);
  const animations = await page.evaluate(() => document.getAnimations().filter((animation) =>
    animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity,
  ).length);
  expect(animations).toBe(0);
  const screenshotDir = process.env.CRATE_SCREENSHOTS;
  if (screenshotDir) {
    await page.screenshot({ path: join(screenshotDir, `crate-immersive-${testInfo.project.name}.png`), fullPage: true, animations: 'disabled' });
  }
  const initial = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(initial.violations).toEqual([]);
  for (const area of ['Crates', 'Listening Booth', 'Counter', 'Staff Picks', 'Checkout']) {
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
  await expect.poll(() => page.evaluate(() => document.getAnimations()
    .filter((animation) => animation.playState === 'running' && animation.effect?.getTiming().iterations === Infinity)
    .length)).toBeGreaterThanOrEqual(5);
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

test('staff-picks station leads to a source-backed booth comparison', async ({ page }) => {
  await page.goto('/');
  const stations = page.getByRole('navigation', { name: 'Shop hotspots' });
  await stations.getByRole('link', { name: 'Staff-picks board' }).click();
  await expect(page.getByRole('heading', { name: 'Staff Picks' })).toBeVisible();
  await page.getByRole('button', { name: 'Compare Signal at Dusk' }).click();
  await expect(page.getByRole('combobox', { name: 'First recording' })).toHaveValue('signal-at-dusk');
});

test('lounge greeting is one-off and station links preserve browser history', async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const greeting = page.locator('.effect-greeting');
  await expect(greeting).toHaveCount(1);
  await expect(greeting).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Shop hotspots' }).getByRole('link', { name: 'Walt’s counter' }).click();
  await expect(page).toHaveURL(/#counter$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByText('Simulated shopkeeper', { exact: false })).toBeVisible();
  const screenshotDir = process.env.CRATE_SCREENSHOTS;
  if (screenshotDir && testInfo.project.name === 'desktop') {
    await expect.poll(() => page.locator('html').getAttribute('data-lounge-travel')).toBeNull();
    await page.screenshot({ path: join(screenshotDir, 'crate-immersive-walt.png'), animations: 'disabled' });
  }
  await page.getByRole('link', { name: 'Back to lounge' }).click();
  await expect(page).toHaveURL(/#shop$/);
  await expect(greeting).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'The Counter' })).toBeVisible();
  await page.goForward();
  await expect(page.getByRole('link', { name: 'Record crates' })).toBeVisible();

  await page.evaluate(() => {
    const hotspots = document.querySelector('nav[aria-label="Shop hotspots"]');
    hotspots?.querySelector<HTMLAnchorElement>('a[href="#crates"]')?.click();
    hotspots?.querySelector<HTMLAnchorElement>('a[href="#listening-booth"]')?.click();
  });
  await expect(page).toHaveURL(/#listening-booth$/);
  await page.goBack();
  await expect(page).toHaveURL(/#shop$/);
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

test('the independent catalog builds evidence-backed collections and saves separate drafts', async ({ page }) => {
  await page.goto('/#staff-picks');
  const catalog = page.getByRole('region', { name: 'Independent catalog' });
  await expect(catalog).toBeVisible();
  await catalog.getByRole('button', { name: 'Short set · 18 minutes' }).click();
  await expect(catalog.getByRole('heading', { name: 'Short set · 18 minutes' })).toBeVisible();
  await catalog.getByRole('button', { name: 'Save independent draft' }).click();
  await expect(catalog.getByText('Saved in this browser.')).toBeVisible();
  await catalog.getByRole('button', { name: 'Under 100 estimated BPM' }).click();
  await expect(catalog.getByText(/Estimated tempo in range/).first()).toBeVisible();
  await catalog.getByRole('button', { name: 'Save independent draft' }).click();
  await page.reload();
  await expect(catalog.getByText('Saved independent drafts (2)')).toBeVisible();
  await catalog.getByLabel('Recording version').selectOption('live');
  await catalog.getByRole('button', { name: 'Build independent collection' }).click();
  await expect(catalog.getByText('Requested version: live').first()).toBeVisible();
  await catalog.getByLabel('Recording version').selectOption('remaster');
  await catalog.getByRole('button', { name: 'Build independent collection' }).click();
  await expect(catalog.getByText('No catalog entries meet the known constraints.')).toBeVisible();
});

test('Walt reviews a real proposal, shows the mock trace, and saves after approval', async ({ page }) => {
  await page.goto('/#counter');
  await page.getByRole('button', { name: 'Use sample request' }).click();
  await page.getByRole('button', { name: 'Run request' }).click();
  const review = page.getByRole('region', { name: 'Proposed collection' });
  await expect(review).toBeVisible();
  await expect(review.getByText('B.B. King').first()).toBeVisible();
  await expect(page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('crate-walt-draft-v1:')).length)).resolves.toBe(0);

  await page.getByRole('button', { name: 'Execution inspector' }).click();
  const inspector = page.getByRole('region', { name: 'Execution inspector' });
  await expect(inspector.getByText('Mock run with a deterministic adapter.')).toBeVisible();
  await expect(inspector.getByText('validate_collection', { exact: true })).toBeVisible();
  await expect(inspector.getByText('Awaiting your review')).toBeVisible();
  const scan = await new AxeBuilder({ page }).include('.walt-request').analyze();
  expect(scan.violations).toEqual([]);

  await page.getByRole('button', { name: 'Collection review' }).click();
  await review.getByRole('button', { name: 'Approve and save in this browser' }).click();
  await expect(page.getByText('Approved collection saved in this browser.')).toBeVisible();
  await expect(review.getByRole('button', { name: 'Approve and save in this browser' })).toBeDisabled();
  await page.reload();
  await page.getByRole('button', { name: 'Saved Walt collections', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Saved Walt collections' }).locator('summary')).toHaveCount(1);
});

test('Walt abstains on impossible constraints and blocks foreign-origin approval', async ({ page, request, baseURL }) => {
  await page.goto('/#counter');
  const studio = await page.request.post('/api/walt', {
    headers: { origin: baseURL! },
    data: { action: 'run', request: 'Build a verified studio collection' },
  });
  expect(studio.ok()).toBeTruthy();
  const { run } = await studio.json();
  expect(run.proposal.items.length).toBeGreaterThan(0);
  expect(run.proposal.items.every(({ recording }: { recording: { version: { value: string } } }) =>
    recording.version.value === 'studio')).toBeTruthy();
  await page.getByLabel('Your request').fill('Build a verified studio collection, each track under 1 second');
  await page.getByRole('button', { name: 'Run request' }).click();
  await expect(page.getByText('The reference catalog has no recordings with evidence for these constraints.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and save in this browser' })).toHaveCount(0);
  const denied = await request.post('/api/walt', {
    headers: { origin: 'https://invalid.example' },
    data: { action: 'approve' },
  });
  expect(denied.status()).toBe(403);
  const noApproval = await request.post('/api/walt', {
    headers: { origin: baseURL! },
    data: { action: 'approve', token: 'fake', draftId: 'unknown', revision: 1, recordingIds: ['fake'], confirm: true },
  });
  expect(noApproval.status()).toBe(403);
});

test('Walt API receipts are exact, repeatable and isolated by browser session', async ({ page, request, baseURL }) => {
  const headers = { origin: baseURL! };
  const runResponse = await page.request.post('/api/walt', {
    headers, data: { action: 'run', request: 'Build a live B.B. King collection under 12 minutes total' },
  });
  expect(runResponse.ok()).toBeTruthy();
  const { token, run } = await runResponse.json();
  const input = {
    action: 'approve', confirm: true, token, draftId: run.proposal.draftId, revision: 1,
    recordingIds: run.proposal.items.map(({ recording }: { recording: { id: string } }) => recording.id),
  };
  const foreignSession = await request.post('/api/walt', { headers, data: input });
  expect(foreignSession.status()).toBe(403);

  const modified = await page.request.post('/api/walt', {
    headers, data: { ...input, recordingIds: [...input.recordingIds].reverse() },
  });
  expect(modified.status()).toBe(400);
  const approvals = await Promise.all([input, input].map((data) => page.request.post('/api/walt', { headers, data })));
  for (const result of approvals) expect(result.ok()).toBeTruthy();
  const receipts = await Promise.all(approvals.map((result) => result.json()));
  expect(receipts[0]).toEqual(receipts[1]);
  expect(receipts[0].receipt.recordingIds).toEqual(input.recordingIds);
});
