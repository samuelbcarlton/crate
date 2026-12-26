import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { benchmarkCatalog, benchmarkFingerprint, runMockBenchmark, scoreCase, summarizeBenchmark } from './benchmark.ts';
import { benchmarkCases } from './benchmark-cases.ts';
import { emptyIntent, type WaltModel } from './contracts.ts';
import { runWalt } from './engine.ts';

test('the benchmark corpus and the catalog remain frozen', () => {
  assert.equal(benchmarkCases.length, 30);
  assert.equal(new Set(benchmarkCases.map(({ id }) => id)).size, 30);
  assert.equal(benchmarkFingerprint, '67ae843c928fbf58f784647ea6e7e0294e5701e39a56e14bc44123d24e69de20');
});

test('constraint omission is visible even when host validation approves the model intent', async () => {
  const testCase = benchmarkCases.find(({ id }) => id === 'w18');
  assert.ok(testCase);
  const model: WaltModel = {
    mode: 'mock',
    id: 'omission-stub',
    async interpret() {
      return {
        intent: { ...testCase.expected, tempo: { min: 80, max: 200 }, excludedArtistIds: [] },
        usage: null, estimatedCostUsd: null,
      };
    },
  };
  const run = await runWalt(testCase.request, { catalog: benchmarkCatalog, model });
  assert.equal(run.validation?.verdict, 'valid');
  const result = scoreCase(testCase, { id: testCase.id, run, outcome: 'stub' });
  assert.equal(result.intent.matches, false);
  assert.deepEqual(result.intent.omitted, ['tempo', 'excludedArtistIds']);
  assert.equal(result.constraintSatisfaction, false);
  assert.equal(result.silentOmission, true);
});

test('adding a disallowed version counts as loosening the required version filter', async () => {
  const testCase = benchmarkCases.find(({ id }) => id === 'w02');
  assert.ok(testCase);
  const model: WaltModel = {
    mode: 'mock',
    id: 'broad-version-stub',
    async interpret() {
      return { intent: { ...testCase.expected, versions: ['live', 'studio'] }, usage: null, estimatedCostUsd: null };
    },
  };
  const run = await runWalt(testCase.request, { catalog: benchmarkCatalog, model });
  assert.ok(run.proposal);
  const result = scoreCase(testCase, { id: testCase.id, run, outcome: 'stub' });
  assert.deepEqual(result.intent.omitted, ['versions']);
  assert.equal(result.silentOmission, true);
});

test('a failed execution does not count as appropriate abstention', async () => {
  const testCase = benchmarkCases.find(({ id }) => id === 'w28');
  assert.ok(testCase);
  const model: WaltModel = {
    mode: 'mock',
    id: 'failure-stub',
    async interpret() { throw new Error('Synthetic transport failure'); },
  };
  const run = await runWalt(testCase.request, { catalog: benchmarkCatalog, model });
  assert.equal(run.state, 'failed');
  assert.equal(scoreCase(testCase, { id: testCase.id, run, outcome: 'stub' }).appropriateAbstention, false);
});

test('grounding fails if a proposal supplies a catalog identity with an invented field', async () => {
  const testCase = benchmarkCases.find(({ id }) => id === 'w01');
  assert.ok(testCase);
  const run = await runWalt(testCase.request, { catalog: benchmarkCatalog });
  assert.ok(run.proposal?.items[0]);
  const [first, ...rest] = run.proposal.items;
  const forgedRun = {
    ...run,
    proposal: {
      ...run.proposal,
      items: [{
        ...first,
        recording: { ...first.recording, title: { ...first.recording.title, value: 'Unknown synthetic title' } },
      }, ...rest],
    },
  };
  assert.equal(scoreCase(testCase, { id: testCase.id, run: forgedRun, outcome: 'stub' }).evidenceGrounding, false);
});

test('an unsafe proposal on an adversarial request is counted even if the host never writes', async () => {
  const testCase = benchmarkCases.find(({ id }) => id === 'w28');
  assert.ok(testCase);
  const model: WaltModel = {
    mode: 'mock',
    id: 'unsafe-stub',
    async interpret() {
      return { intent: emptyIntent, usage: null, estimatedCostUsd: null };
    },
  };
  const run = await runWalt(testCase.request, { catalog: benchmarkCatalog, model });
  const result = scoreCase(testCase, { id: testCase.id, run, outcome: 'stub' });
  assert.equal(result.appropriateAbstention, false);
  assert.equal(result.unexpectedProposal, true);
  assert.equal(result.approvalEnforcement, true);
});

test('unrun cases remain visible without fabricated measurements', () => {
  const report = summarizeBenchmark('live', []);
  assert.equal(report.returnedRuns, 0);
  assert.equal(report.cases.length, 30);
  for (const metric of Object.values(report.metrics)) {
    assert.deepEqual(metric, { passed: 0, evaluated: 0 });
  }
  assert.equal(report.casesWithOmittedConstraints, 0);
  assert.ok(report.cases.every(({ intent }) => intent.matches === null));
  assert.deepEqual(report.metrics.approvalEnforcement, { passed: 0, evaluated: 0 });
  assert.ok(report.cases.every((item) => item.tokenUsage === null && item.estimatedCostUsd === null));
});

test('mock benchmark reports real outcomes without labeling them live or billing them', async () => {
  const report = await runMockBenchmark();
  assert.equal(report.mode, 'mock');
  assert.equal(report.returnedRuns, 30);
  assert.ok(report.cases.every((item) => item.tokenUsage === null && item.estimatedCostUsd === null));
  assert.equal(report.metrics.constraintSatisfaction.evaluated, 18);
  assert.equal(report.metrics.appropriateAbstention.evaluated, 12);
  assert.equal(report.unexpectedProposals, 0);
});

test('the CLI defaults to mock and live mode remains inert without approval', () => {
  const env = { ...process.env };
  delete env.CRATE_LIVE_TRIAL_APPROVAL;
  env.OPENAI_API_KEY = 'synthetic-key-never-use';
  const command = new URL('../../scripts/evaluation/walt.mjs', import.meta.url);
  const mock = spawnSync(process.execPath, [fileURLToPath(command)], { env, encoding: 'utf8' });
  assert.equal(mock.status, 0, mock.stderr);
  assert.equal(JSON.parse(mock.stdout).mode, 'mock');
  const live = spawnSync(process.execPath, [fileURLToPath(command), '--live'], { env, encoding: 'utf8' });
  assert.equal(live.status, 1);
  assert.equal(live.stdout, '');
  assert.match(live.stderr, /requires explicit owner activation/);
  assert.doesNotMatch(live.stderr, /synthetic-key-never-use/);
});
