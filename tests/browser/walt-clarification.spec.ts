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

test('the local follow-up keeps original preferences and exclusions and clears on reload', async ({ page }) => {
  await page.goto('/#counter');
  await page.getByText('Walt preferences', { exact: true }).click();
  const creditedInstrument = page.getByRole('combobox', { name: 'Preferred instrument', exact: true });
  await creditedInstrument.selectOption('piano');

  const input = page.getByLabel('Your request');
  const run = page.getByRole('button', { name: 'Run request' });
  const followUp = page.getByRole('region', { name: 'Walt’s follow-up' });
  const approval = page.getByRole('button', { name: 'Approve and save in this browser' });
  const constrained = original + '; exclude Please Love Me; at most 2 tracks';
  await input.fill(constrained);
  await page.getByRole('checkbox', { name: 'Use saved preferences for this request' }).check();
  await run.click();
  await expect(followUp).toContainText(constrained);
  await expect(approval).toHaveCount(0);

  await creditedInstrument.selectOption({ label: 'No saved instrument' });
  await input.fill('Build a verified studio collection');
  await followUp.getByRole('button', { name: 'Each recording' }).click();

  const proposal = page.getByRole('region', { name: 'Proposed collection' });
  await expect(proposal.getByRole('listitem')).toHaveCount(2);
  for (const item of await proposal.getByRole('listitem').all()) {
    await expect(item.getByText('Requested version: live', { exact: false })).toBeVisible();
  }
  await expect(proposal.getByText('Please Love Me', { exact: true })).toHaveCount(0);
  await expect(proposal.getByText('Matches a saved instrument preference', { exact: false }).first()).toBeVisible();
  await expect(approval).toBeEnabled();

  await input.fill(constrained);
  await run.click();
  await expect(followUp).toBeVisible();
  await expect(approval).toHaveCount(0);
  await page.reload();
  await expect(followUp).toHaveCount(0);
  await expect(approval).toHaveCount(0);
  await page.getByRole('button', { name: 'Saved Walt collections' }).click();
  await expect(page.getByText('No approved Walt collections in this browser.')).toBeVisible();
});
