import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';

const navigation = (page: Page) => page.getByRole('navigation', { name: 'Main navigation' });

async function openDemo(page: Page) {
  const button = page.getByRole('button', { name: 'Fictional demonstration', exact: true });
  await expect(button).toBeVisible();
  if (await button.getAttribute('aria-pressed') !== 'true') await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

test('shop hero, keyboard, reduced motion and responsive accessibility', async ({ page }, testInfo) => {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Crate After Hours' })).toBeAttached();
  const portfolioDir = process.env.CRATE_PORTFOLIO_SCREENSHOTS;
  if (portfolioDir && testInfo.project.name === 'desktop') {
    await expect(page.getByRole('link', { name: 'Record crates' })).toBeVisible();
    await page.screenshot({ path: join(portfolioDir, 'crate-lounge.png'), animations: 'disabled' });
  }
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
  await openDemo(page);
  await page.getByRole('button', { name: 'Compare Signal at Dusk' }).click();
  await openDemo(page);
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
  await expect(page.getByRole('heading', { name: 'Build a collection with Walt' })).toBeVisible();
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

test('fictional demonstration drafts, comparison and ordered downloads survive the shop journey', async ({ page }) => {
  await page.goto('/');
  await navigation(page).getByRole('link', { name: 'Crates', exact: true }).click();
  await openDemo(page);
  const search = page.getByLabel('Search recordings');
  await search.fill('Dry Creek Mercy');
  await page.getByRole('button', { name: /Compare Dry Creek Mercy.*studio/i }).click();
  await openDemo(page);
  await expect(page.getByRole('combobox', { name: 'First recording' })).toHaveValue('dry-creek-studio');
  await page.getByRole('combobox', { name: 'Second recording' }).selectOption('south-of-sable');
  await page.getByRole('button', { name: 'Prefer first' }).click();
  await expect(page.getByRole('heading', { name: 'Recommendations' })).toBeVisible();
  await expect(page.getByText('1 saved comparison', { exact: true })).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Crates', exact: true }).click();
  await openDemo(page);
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
  await openDemo(page);
  await page.getByRole('button', { name: 'Live recordings' }).click();
  await page.getByRole('checkbox', { name: 'Enable Walt' }).uncheck();
  await expect(page.getByText(/Walt is off/)).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Checkout' }).click();
  await openDemo(page);
  await page.getByRole('combobox', { name: 'Draft collection' }).selectOption({ label: 'Night Drive' });
  await page.getByRole('button', { name: `Move ${secondTitle} up` }).click();
  await page.reload();
  await openDemo(page);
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
  await openDemo(page);
  await expect(page.getByText('1 saved comparison', { exact: true })).toBeVisible();
  await navigation(page).getByRole('link', { name: 'Checkout' }).click();
  await openDemo(page);
  await page.getByRole('button', { name: 'Reset shop data' }).click();
  await page.getByRole('button', { name: 'Confirm reset' }).click();
  await expect(page.getByRole('combobox', { name: 'Draft collection' })).toHaveValue('after-hours');
  await navigation(page).getByRole('link', { name: 'Listening Booth' }).click();
  await openDemo(page);
  await expect(page.getByText('0 saved comparisons', { exact: true })).toBeVisible();
});

test('the independent catalog builds evidence-backed collections and saves separate drafts', async ({ page }) => {
  await page.goto('/#staff-picks');
  await page.getByRole('button', { name: 'Research catalog', exact: true }).click();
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
  if (!await catalog.isVisible()) await page.getByRole('button', { name: 'Research catalog', exact: true }).click();
  await expect(catalog.getByText('Saved independent drafts (2)')).toBeVisible();
  await catalog.getByLabel('Recording version').selectOption('live');
  await catalog.getByRole('button', { name: 'Build independent collection' }).click();
  await expect(catalog.getByText('Requested version: live').first()).toBeVisible();
  await catalog.getByLabel('Recording version').selectOption('remaster');
  await catalog.getByRole('button', { name: 'Build independent collection' }).click();
  await expect(catalog.getByText('No catalog entries meet the known constraints.')).toBeVisible();
});

test('Walt reviews a reference proposal, shows the browser trace, and saves after approval', async ({ page }, testInfo) => {
  const portfolioDir = testInfo.project.name === 'desktop' ? process.env.CRATE_PORTFOLIO_SCREENSHOTS : undefined;
  const executionRequests: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || new URL(request.url()).pathname.startsWith('/api/')) {
      executionRequests.push(request.url());
    }
  });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'Shop hotspots' }).getByRole('link', { name: 'Walt’s counter' }).click();
  await page.getByRole('button', { name: 'Use sample request' }).click();
  await page.getByRole('button', { name: 'Run request' }).click();
  const followUp = page.getByRole('region', { name: 'Walt’s follow-up' });
  await expect(followUp).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and save in this browser' })).toHaveCount(0);
  if (portfolioDir) {
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: join(portfolioDir, 'crate-walt-counter.png'), animations: 'disabled', fullPage: true });
  }
  await followUp.getByRole('button', { name: 'Whole collection' }).click();

  const review = page.getByRole('region', { name: 'Proposed collection' });
  await expect(review).toBeVisible();
  await expect(review.getByText('B.B. King').first()).toBeVisible();
  await review.getByText('Metadata and sources for Please Love Me', { exact: true }).click();
  await expect(review.getByRole('link', { name: 'MusicBrainz recording', exact: true })).toHaveAttribute('href',
    'https://musicbrainz.org/recording/15fb7b37-bde3-46cb-9bb9-6b96b68fce9e');
  await page.getByRole('button', { name: 'Saved Walt collections', exact: true }).click();
  const saved = page.getByRole('region', { name: 'Saved Walt collections' });
  await expect(saved).toBeVisible();
  await expect(saved.getByRole('link', { name: 'Open in Checkout' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Collection review', exact: true }).click();
  await review.getByRole('button', { name: 'Inspect this run' }).click();
  const inspector = page.getByRole('region', { name: 'Execution inspector' });
  await expect(inspector.getByText('Browser run with a deterministic adapter.')).toBeVisible();
  await expect(inspector.getByText('validate_collection', { exact: true })).toBeVisible();
  await expect(inspector.getByText('Awaiting your review')).toBeVisible();
  await expect(inspector.getByText('11 min 28 sec (688506 ms)', { exact: true })).toBeVisible();
  const step = inspector.locator('summary').filter({ hasText: 'validate_collection' });
  await step.click();
  await expect(step.locator('..').getByText('Recording count', { exact: true })).toBeVisible();
  const scan = await new AxeBuilder({ page }).include('.walt-request').analyze();
  expect(scan.violations).toEqual([]);
  if (portfolioDir) {
    await inspector.screenshot({ path: join(portfolioDir, 'crate-execution-inspector.png'), animations: 'disabled' });
  }

  await inspector.getByRole('button', { name: 'Back to collection review', exact: true }).click();
  await review.getByRole('button', { name: 'Approve and save in this browser' }).click();
  await expect(page.getByText('Approved collection saved in this browser.')).toBeVisible();
  await expect(review.getByRole('button', { name: 'Approve and save in this browser' })).toBeDisabled();
  await review.getByRole('link', { name: 'Open in Checkout' }).click();
  await expect(page.getByRole('heading', { name: 'Checkout', exact: true })).toBeVisible();
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON', exact: true }).click();
  const exported = JSON.parse(await readFile(await (await pending).path(), 'utf8')) as {
    origin: string; tracks: { position: number; version: string; recordingId: string }[];
  };
  expect(exported.origin).toBe('walt');
  expect(exported.tracks.map(({ position }) => position)).toEqual([1, 2, 3, 4]);
  expect(exported.tracks[0]?.recordingId).toBe('15fb7b37-bde3-46cb-9bb9-6b96b68fce9e');
  expect(exported.tracks.every(({ version }) => version === 'live')).toBe(true);
  expect(executionRequests).toEqual([]);
  expect(await page.context().cookies()).toEqual([]);

  await page.goto('/#counter');
  await page.reload();
  await page.getByRole('button', { name: 'Saved Walt collections', exact: true }).click();
  await expect(saved.locator('summary')).toHaveCount(1);
  await saved.locator('summary').click();
  await expect(saved.getByRole('link', { name: 'Open in Checkout' })).toBeVisible();
});

test('Walt executes verified studio requests and abstains on impossible constraints', async ({ page }) => {
  await page.goto('/#counter');
  const input = page.getByLabel('Your request');
  const run = page.getByRole('button', { name: 'Run request' });
  await input.fill('Build a verified studio collection');
  await run.click();
  const review = page.getByRole('region', { name: 'Proposed collection' });
  await expect(review).toBeVisible();
  const items = review.getByRole('listitem');
  expect(await items.count()).toBeGreaterThan(0);
  for (const item of await items.all()) await expect(item.getByText('Requested version: studio')).toBeVisible();

  await input.fill('Build a verified studio collection, each track under 1 second');
  await run.click();
  await expect(page.getByText('The reference catalog has no recordings with evidence for these constraints.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and save in this browser' })).toHaveCount(0);
});

test('the static export contains no server Walt route', async ({ request }) => {
  expect((await request.get('/api/walt')).status()).toBe(404);
  expect((await request.post('/api/walt', { data: { action: 'run', request: 'Build a collection' } })).status()).toBe(404);
});

test('reference Crates and Booth feed opt-in Walt recommendations and editable Checkout exports', async ({ page }) => {
  const preferredRecordingId = '15fb7b37-bde3-46cb-9bb9-6b96b68fce9e';
  const secondRecordingId = '865d01f9-4810-4543-83a4-eda236c1481a';
  await page.goto('/#crates');
  await page.getByRole('searchbox', { name: 'Search recordings' }).fill('Please Love Me');
  await page.getByText('Metadata and sources for Please Love Me', { exact: true }).click();
  await expect(page.getByText(/CC0/).first()).toBeVisible();
  await page.getByRole('button', { name: 'Compare Please Love Me' }).click();

  const first = page.getByRole('combobox', { name: 'First recording' });
  await expect(first).toHaveValue(preferredRecordingId);
  await page.getByRole('combobox', { name: 'Second recording' }).selectOption(secondRecordingId);
  await page.getByRole('button', { name: 'Prefer first' }).click();
  await expect(page.getByText('Comparison history', { exact: true })).toBeVisible();

  await navigation(page).getByRole('link', { name: 'Counter' }).click();
  await page.getByText('Walt preferences', { exact: true }).click();
  await page.getByRole('combobox', { name: 'Preferred artist', exact: true }).selectOption({ label: 'B.B. King' });
  await page.getByRole('combobox', { name: 'Preferred instrument', exact: true }).selectOption('piano');
  await page.getByRole('checkbox', { name: 'Include my comparison choices' }).click();
  await expect(page.getByRole('checkbox', { name: 'Include my comparison choices' })).toBeChecked();
  await page.reload();
  await page.getByText('Walt preferences', { exact: true }).click();
  await expect(page.getByRole('combobox', { name: 'Preferred artist', exact: true })).toHaveValue('dcb03ce3-67a5-4eb3-b2d1-2a12d93a38f3');
  await expect(page.getByRole('checkbox', { name: 'Include my comparison choices' })).toBeChecked();
  await expect(page.getByRole('combobox', { name: 'Preferred instrument', exact: true })).toHaveValue('piano');

  const optIn = page.getByRole('checkbox', { name: 'Use saved preferences for this request' });
  await expect(optIn).not.toBeChecked();
  const request = page.getByLabel('Your request');
  await request.fill('Build a live collection total under 12 minutes');
  const run = page.getByRole('button', { name: 'Run request' });
  const review = page.getByRole('region', { name: 'Proposed collection' });
  await run.click();
  await expect(review).toBeVisible();
  await expect(review.getByText(/saved artist preference|saved instrument preference|saved comparisons/)).toHaveCount(0);
  await optIn.check();
  await run.click();
  await expect(review.getByText(/Matches a saved artist preference/).first()).toBeVisible();
  await expect(review.getByText(/Matches a saved instrument preference/).first()).toBeVisible();
  await expect(review.getByText(/Preferred in your saved comparisons/).first()).toBeVisible();
  await review.getByRole('button', { name: 'Approve and save in this browser' }).click();
  await expect(page.getByText('Approved collection saved in this browser.')).toBeVisible();
  await review.getByRole('link', { name: 'Open in Checkout' }).click();

  const downloadCollection = async () => {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export JSON', exact: true }).click();
    const download = await pending;
    return JSON.parse(await readFile(await download.path(), 'utf8')) as {
      name: string; origin: string;
      tracks: { position: number; recordingId: string; title: string; version: string; editionIds: string[]; evidence: object }[];
    };
  };
  const initial = await downloadCollection();
  expect(initial.origin).toBe('walt');
  expect(initial.tracks.some(({ recordingId }) => recordingId === preferredRecordingId)).toBeTruthy();
  expect(initial.tracks.every(({ version, editionIds, evidence }) =>
    version === 'live' && editionIds.length === 2 && Object.keys(evidence).length > 0)).toBeTruthy();

  await page.getByLabel('Collection name', { exact: true }).fill('Regal encore');
  await page.getByRole('button', { name: 'Rename collection' }).click();
  const secondTrack = initial.tracks[1];
  expect(secondTrack).toBeDefined();
  await page.getByRole('button', { name: `Move ${secondTrack!.title} up` }).click();
  const editedOrder = page.getByRole('list', { name: 'Regal encore track order', exact: true });
  await expect(editedOrder.getByRole('listitem').first().getByText(secondTrack!.title, { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Reference collection' })).toHaveValue(/.+/);
  const edited = await downloadCollection();
  expect(edited.name).toBe('Regal encore');
  expect(edited.tracks[0]?.recordingId).toBe(secondTrack!.recordingId);
  expect(edited.tracks.map(({ position }) => position)).toEqual(initial.tracks.map(({ position }) => position));
});

test('legacy Walt approvals migrate once while fictional and provisional drafts stay isolated', async ({ page }) => {
  const knownId = '15fb7b37-bde3-46cb-9bb9-6b96b68fce9e';
  const corroboratedOverlap = '00e80381-2362-485c-aa47-942ff63f0ac0';
  const provisionalId = '97f92f44-f699-4622-9ee6-450beecb6be1';
  await page.addInitScript(({ knownId, corroboratedOverlap, provisionalId }) => {
    if (sessionStorage.getItem('crate-legacy-seeded')) return;
    sessionStorage.setItem('crate-legacy-seeded', 'yes');
    localStorage.setItem('crate-walt-draft-v1:legacy-approved', JSON.stringify({
      draftId: 'legacy-approved', revision: 1, recordingIds: [knownId],
    }));
    localStorage.setItem('crate-walt-draft-v1:legacy-unresolved', JSON.stringify({
      draftId: 'legacy-unresolved', revision: 1, recordingIds: [knownId, provisionalId],
    }));
    localStorage.setItem('crate-shop-v1', JSON.stringify({
      drafts: [{ id: 'demo-archive', name: 'Fictional archive', recordingIds: ['signal-at-dusk'] }],
      comparisons: [{ leftId: 'dry-creek-studio', rightId: 'south-of-sable', choice: 'left' }],
    }));
    localStorage.setItem('crate-independent-drafts-v1', JSON.stringify([
      { name: 'Research archive', recordingIds: [corroboratedOverlap, provisionalId] },
    ]));
  }, { knownId, corroboratedOverlap, provisionalId });

  await page.goto('/#checkout');
  const referenceCollection = page.getByRole('combobox', { name: 'Reference collection' });
  await expect(referenceCollection.getByRole('option', { name: 'Walt · Please Love Me' })).toHaveCount(1);
  await expect(referenceCollection.getByRole('option', { name: /Fictional archive|Research archive/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Remove Please Love Me' })).toBeVisible();
  await page.getByLabel('Collection name', { exact: true }).fill('Recovered Regal draft');
  await page.getByRole('button', { name: 'Rename collection' }).click();
  await expect(page.getByRole('heading', { name: 'Recovered Regal draft', exact: true })).toBeVisible();
  await page.reload();
  await expect(referenceCollection.getByRole('option', { name: 'Recovered Regal draft' })).toHaveCount(1);
  await expect(referenceCollection.getByRole('option', { name: 'Walt · Please Love Me' })).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('crate-walt-draft-v1:legacy-unresolved') ?? 'null')))
    .toMatchObject({ draftId: 'legacy-unresolved', recordingIds: [knownId, provisionalId] });

  await openDemo(page);
  await expect(page.getByRole('combobox', { name: 'Draft collection' }).getByRole('option', { name: 'Fictional archive' })).toHaveCount(1);
  await navigation(page).getByRole('link', { name: 'Staff Picks' }).click();
  await page.getByRole('button', { name: 'Research catalog', exact: true }).click();
  const research = page.getByRole('region', { name: 'Independent catalog' });
  await research.getByText('Saved independent drafts (1)', { exact: true }).click();
  await expect(research.getByText(/Research archive/)).toBeVisible();
});

test('reference Staff Picks saves the same recording identities used in Booth and Checkout', async ({ page }) => {
  await page.goto('/#staff-picks');
  const preset = page.getByRole('region', { name: 'Short set · 18 minutes' });
  await preset.getByRole('button', { name: 'Save collection to library' }).click();
  await expect(preset.getByRole('button', { name: 'Saved to library' })).toBeDisabled();
  await preset.getByRole('button', { name: /^Compare / }).first().click();
  const selected = page.getByRole('combobox', { name: 'First recording' });
  await expect(selected).toHaveValue(/^[a-f0-9-]{36}$/i);
  const recordingId = await selected.inputValue();

  await navigation(page).getByRole('link', { name: 'Checkout' }).click();
  const collection = page.getByRole('combobox', { name: 'Reference collection' });
  await collection.selectOption({ label: 'Short set · 18 minutes' });
  const pending = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export CSV', exact: true }).click();
  const csv = await readFile(await (await pending).path(), 'utf8');
  expect(csv).toContain(recordingId);
});
