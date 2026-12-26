import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, type TestContext } from 'node:test';
import { syntheticCatalog } from './eval-fixture.ts';
import { openAIWaltModelId } from './openai.ts';
import { liveTrialActivation, liveTrialLimits, runLiveTrial, type LiveTrialOptions } from './trial.ts';

const oneCase = { id: 'A', request: 'Build 1 track by Juniper Bell' };
const twoCases = [oneCase, { id: 'B', request: 'Build a collection of live recordings' }];
const testKey = 'only-a-fake-api-key';

function counted(inputTokens = 200) {
  return Response.json({ object: 'response.input_tokens', input_tokens: inputTokens });
}

function completed(fields: Record<string, unknown> = {}, interpretation: Record<string, unknown> = {}) {
  const args = {
    kind: 'collection', artistNames: [], instrumentNames: [],
    versions: [], tempo: null, trackDurationMs: null, durationLimitMs: null,
    excludedArtistNames: [], excludedRecordingNames: [], excludedInstrumentNames: [], limit: 1, ...interpretation,
  };
  return Response.json({
    model: openAIWaltModelId, status: 'completed', service_tier: 'default',
    usage: { input_tokens: 200, output_tokens: 60 },
    output: [{ type: 'reasoning', summary: ['private reasoning marker'] },
      { type: 'function_call', name: 'interpret_collection_request', arguments: JSON.stringify(args) }],
    ...fields,
  });
}

async function options(t: TestContext, fetcher: typeof fetch): Promise<LiveTrialOptions & { ledgerPath: string }> {
  const directory = await mkdtemp(join(tmpdir(), 'crate-trial-test-'));
  t.after(async () => rm(directory, { recursive: true, force: true }));
  return {
    cases: twoCases, catalog: syntheticCatalog, activation: liveTrialActivation,
    apiKey: testKey, ledgerPath: join(directory, 'ledger.ndjson'), fetcher,
  };
}

test('approval, bounded unique cases and a key are required before a request or ledger creation', async (t) => {
  let network = 0;
  const valid = await options(t, async () => { network++; return counted(); });
  await assert.rejects(runLiveTrial({ ...valid, activation: undefined }), /approval/);
  await assert.rejects(runLiveTrial({ ...valid, apiKey: undefined }), /key/);
  await assert.rejects(runLiveTrial({ ...valid, cases: [oneCase, { ...oneCase, id: 'B' }] }), /Duplicate/);
  await assert.rejects(runLiveTrial({ ...valid, cases: Array.from({ length: 31 }, (_, id) => ({ id: String(id), request: 'draft' })) }), /1–30/);
  await assert.rejects(stat(valid.ledgerPath), { code: 'ENOENT' });
  assert.equal(network, 0);
});

test('trial serializes metering, syncs reservation before generation and stores no prompts or credentials', async (t) => {
  let calls = 0;
  const valid = await options(t, async (url, init) => {
    calls++;
    const body = JSON.parse(String(init?.body));
    assert.equal(init?.redirect, 'error');
    assert.equal(new Headers(init?.headers).get('authorization'), 'Bearer ' + testKey);
    const lines = (await readFile(valid.ledgerPath, 'utf8')).trim().split('\n').map((line) => JSON.parse(line));
    if (calls % 2 === 1) {
      assert.equal(url, 'https://api.openai.com/v1/responses/input_tokens');
      assert.equal(lines.at(-1).type, 'count-reserved');
      assert.equal(body.tools[0].strict, true);
      assert.equal(body.max_output_tokens, undefined);
      return counted();
    }
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(lines.at(-1).type, 'generation-reserved');
    assert.equal(body.service_tier, 'default');
    assert.equal(body.max_output_tokens, liveTrialLimits.outputTokensPerRequest);
    assert.equal(body.store, false);
    return calls === 2 ? completed({}, { artistNames: ['Juniper Bell'] }) :
      completed({}, { versions: ['live'], limit: 8 });
  });
  const report = await runLiveTrial(valid);
  assert.equal(report.stopReason, 'complete');
  assert.ok(report.results.every(({ run }) => run.state === 'awaiting-approval'));
  assert.equal(report.accounting.generationAttempts, 2);
  assert.equal(report.accounting.countAttempts, 2);
  assert.equal(report.accounting.reservedMicros, 2 * liveTrialLimits.reservationMicros);
  assert.equal(report.accounting.estimatedCostMicros, 1000);
  assert.equal(report.accounting.measuredInputTokens, 400);
  assert.doesNotMatch(JSON.stringify(report), /private reasoning marker|only-a-fake-api-key|Build 1 track/);
  const log = await readFile(valid.ledgerPath, 'utf8');
  assert.doesNotMatch(log, /private reasoning marker|only-a-fake-api-key|Build 1 track/);
  assert.equal((await stat(valid.ledgerPath)).mode & 0o777, 0o600);
  assert.equal(calls, 4);
});

test('an exclusive persistent ledger rejects both an overlapping invocation and a later replay', async (t) => {
  let calls = 0;
  let started = () => {};
  let release = () => {};
  const pending = new Promise<void>((done) => { started = done; });
  const hold = new Promise<void>((done) => { release = done; });
  const valid = await options(t, async (url) => {
    calls++;
    if (String(url).endsWith('/input_tokens')) {
      started();
      await hold;
      return counted();
    }
    return completed();
  });
  const first = runLiveTrial({ ...valid, cases: [oneCase] });
  await pending;
  await assert.rejects(runLiveTrial(valid), /ledger could not be claimed/);
  release();
  await first;
  await assert.rejects(runLiveTrial(valid), /ledger could not be claimed/);
  assert.equal(calls, 2);
});

test('over-limit preflight and rate-limited preflight stop without generation or retry', async (t) => {
  for (const [expected, reply] of [
    ['input-budget', () => counted(liveTrialLimits.inputTokensPerRequest + 1)],
    ['rate-limited', () => new Response('confidential provider detail', { status: 429 })],
  ] as const) {
    const valid = await options(t, async (url) => {
      assert.equal(url, 'https://api.openai.com/v1/responses/input_tokens');
      return reply();
    });
    const report = await runLiveTrial(valid);
    assert.equal(report.results[0]?.outcome, expected);
    assert.equal(report.stopReason, 'provider-stopped');
    assert.equal(report.accounting.countAttempts, 1);
    assert.equal(report.accounting.generationAttempts, 0);
    assert.equal(report.accounting.estimatedCostMicros, null);
    assert.equal(report.accounting.reservedMicros, liveTrialLimits.reservationMicros);
    assert.doesNotMatch(JSON.stringify(report), /confidential provider detail/);
  }
});

test('model refusal and incomplete output stay out of collection planning and retain metered usage', async (t) => {
  let generations = 0;
  const valid = await options(t, async (url) => {
    if (String(url).endsWith('/input_tokens')) return counted();
    generations++;
    return generations === 1
      ? completed({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'private refusal' }] }] })
      : completed({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } });
  });
  const report = await runLiveTrial(valid);
  assert.deepEqual(report.results.map(({ outcome, run }) => [outcome, run.proposal, run.steps.length]), [
    ['refusal', null, 1], ['incomplete', null, 1],
  ]);
  assert.equal(report.accounting.meteredGenerations, 2);
  assert.doesNotMatch(JSON.stringify(report), /private refusal/);
});

test('unverifiable generation ends the entire trial with held reservation and no retries', async (t) => {
  const responses = [
    ['model-or-tier-mismatch', () => completed({ model: 'private-model-value' })],
    ['usage-unverified', () => completed({ usage: { input_tokens: 201, output_tokens: 8 } })],
    ['provider-error', () => new Response('private upstream text', { status: 503 })],
    ['invalid-response', () => new Response('{bad provider payload')],
    ['rate-limited', () => new Response('private upstream text', { status: 429 })],
  ] as const;

  for (const [outcome, reply] of responses) {
    const valid = await options(t, async (url) => String(url).endsWith('/input_tokens') ? counted() : reply());
    const report = await runLiveTrial(valid);
    assert.equal(report.results[0]?.outcome, outcome);
    assert.equal(report.results[0]?.run.proposal, null);
    assert.equal(report.stopReason, 'uncertain-usage');
    assert.equal(report.accounting.generationAttempts, 1);
    assert.equal(report.accounting.estimatedCostMicros, null);
    assert.doesNotMatch(JSON.stringify(report), /private-model-value|private upstream text|bad provider payload/);
  }
});

test('a response deadline aborts transport without replay and keeps its reservation', async (t) => {
  let aborted = false;
  const valid = await options(t, async (url, init) => {
    if (String(url).endsWith('/input_tokens')) return counted();
    const signal = init?.signal;
    assert.ok(signal);
    return new Promise<Response>((_, reject) => {
      signal.addEventListener('abort', () => {
        aborted = true;
        reject(new Error('transport abort detail'));
      }, { once: true });
    });
  });
  const report = await runLiveTrial(valid);
  assert.equal(aborted, true);
  assert.equal(report.stopReason, 'uncertain-usage');
  assert.equal(report.results[0]?.outcome, 'timeout');
  assert.equal(report.accounting.generationAttempts, 1);
  assert.equal(report.accounting.reservedMicros, liveTrialLimits.reservationMicros);
  assert.equal(report.accounting.estimatedCostMicros, null);
  assert.doesNotMatch(JSON.stringify(report), /transport abort detail/);
});
