import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const original = 'Build a live B.B. King collection under 12 minutes';

test('Walt asks for duration scope before proposing, then keeps original constraints', async ({ page }) => {
  await page.goto('/#counter');
  const input = page.getByLabel('Your request');
  await input.fill(original);
  await page.getByRole('button', { name: 'Run request' }).click();

  const followUp = page.getByRole('region', { name: 'Walt’s follow-up' });
  await expect(followUp.getByRole('heading')).toBeFocused();
  await expect(followUp.getByText('Does that time limit apply to each recording or the whole collection?')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approve and save in this browser' })).toHaveCount(0);
  expect((await new AxeBuilder({ page }).include('.walt-request').analyze()).violations).toEqual([]);

  await input.fill('This unsent edit is a different request');
  await followUp.getByRole('button', { name: 'Whole collection' }).click();
  const proposal = page.getByRole('region', { name: 'Proposed collection' });
  await expect(proposal.getByText('11:28 total')).toBeVisible();
  await expect(proposal.getByText('B.B. King', { exact: true }).first()).toBeVisible();
  await expect(proposal.getByRole('button', { name: 'Approve and save in this browser' })).toBeEnabled();

  await page.getByRole('button', { name: 'Saved Walt collections' }).click();
  await expect(page.getByText('No approved Walt collections in this browser.')).toBeVisible();
});

test('clarification API binds the original context and cannot approve a save', async ({ page, request, baseURL }) => {
  const headers = { origin: baseURL! };
  const preferences = { artistIds: [], instruments: ['guitar'], comparisonWinners: [] };
  const constrained = original + '; exclude Please Love Me; at most 2 tracks';
  const override = await page.request.post('/api/walt', {
    headers, data: { action: 'run', request: constrained, durationScope: 'recording' },
  });
  expect(override.status()).toBe(400);
  const initial = await page.request.post('/api/walt', { headers, data: { action: 'run', request: constrained, preferences } });
  expect(initial.ok()).toBeTruthy();
  const { run, token, continuation } = await initial.json();
  expect(run.state).toBe('needs-clarification');
  expect(run.proposal).toBeNull();
  expect(token).toBeNull();
  expect(typeof continuation).toBe('string');

  const followUp = { action: 'clarify', request: constrained, preferences, continuation, durationScope: 'recording' };
  expect((await request.post('/api/walt', { headers, data: followUp })).status()).toBe(403);
  expect((await page.request.post('/api/walt', { headers, data: { ...followUp, request: constrained + ' total' } })).status()).toBe(403);
  expect((await page.request.post('/api/walt', { headers, data: { ...followUp, preferences: undefined } })).status()).toBe(403);
  expect((await page.request.post('/api/walt', { headers, data: { ...followUp, durationScope: 'broader' } })).status()).toBe(400);
  expect((await page.request.post('/api/walt', { headers, data: { ...followUp, intent: { limit: 50 } } })).status()).toBe(400);
  expect((await page.request.post('/api/walt', { headers, data: {
    ...followUp, preferences: { ...preferences, instruments: [] },
  } })).status()).toBe(403);

  const approved = await page.request.post('/api/walt', { headers, data: {
    action: 'approve', confirm: true, token: continuation, draftId: 'draft', revision: 1, recordingIds: ['recording'],
  } });
  expect(approved.status()).toBe(403);
  const resolved = await page.request.post('/api/walt', { headers, data: followUp });
  expect(resolved.ok()).toBeTruthy();
  const result = await resolved.json();
  expect(result.continuation).toBeUndefined();
  expect(result.run.state).toBe('awaiting-approval');
  expect(result.run.intent.versions).toEqual(['live']);
  expect(result.run.intent.trackDurationMs.max).toBeLessThan(720000);
  expect(result.run.intent.durationLimitMs).toBeNull();
  expect(result.run.intent.limit).toBe(2);
  expect(result.run.intent.artistIds).toEqual(run.intent.artistIds);
  expect(result.run.intent.excludedRecordingIds).toEqual(run.intent.excludedRecordingIds);
  expect(result.run.intent.excludedRecordingIds).toHaveLength(1);
  expect(result.run.proposal.items).toHaveLength(2);
  expect(result.run.proposal.items.every(({ recording }: { recording: { title: { value: string } } }) =>
    recording.title.value !== 'Please Love Me')).toBeTruthy();
  expect(result.run.steps.find(({ tool }: { tool: string }) => tool === 'rank_candidates').arguments.savedInstrumentCount).toBe(1);
});
