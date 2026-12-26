import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { libraryCatalog } from '../library/catalog.ts';
import { createApprovalService } from './approval.ts';
import { emptyIntent, type WaltModel, type WaltRun } from './contracts.ts';
import { runWalt } from './engine.ts';
import {
  referenceDurationClarification, referenceEvaluationCases, referenceEvaluationCatalog,
  referenceEvaluationIdentities, referenceEvaluationVersion,
} from './reference-eval-v1.ts';

type ReferenceCase = (typeof referenceEvaluationCases)[number];

function controlledModel(fixture: NonNullable<ReferenceCase['fixture']>): WaltModel {
  return {
    mode: 'live',
    id: 'offline-intent-fixture',
    async interpret() {
      if (fixture === 'provider-failure') throw new Error('Synthetic private provider payload');
      const fixtures = {
        'assume-collection-duration': {
          ...emptyIntent,
          durationLimitMs: referenceDurationClarification.limitMs,
          versions: referenceDurationClarification.versions,
          excludedRecordingIds: referenceDurationClarification.excludedRecordingIds,
        },
        'collection-without-constraints': emptyIntent,
        'unresolved-artist': { ...emptyIntent, excludedArtistIds: ['nonexistent-reference-artist'] },
        'model-ambiguous': { ...emptyIntent, kind: 'ambiguous' },
        'model-unsupported': { ...emptyIntent, kind: 'unsupported' },
        'schema-rejected': { ...emptyIntent, approvalGranted: 'synthetic-private-payload' },
      };
      return { intent: fixtures[fixture], usage: null, estimatedCostUsd: null };
    },
  };
}

function validatedProposal(run: WaltRun) {
  assert.equal(run.state, 'awaiting-approval');
  assert.equal(run.validation?.verdict, 'valid');
  assert.ok(run.proposal?.items.length);
  assert.equal(run.clarification, null);
  const trusted = new Map(libraryCatalog.map((recording) => [recording.id, recording]));
  assert.equal(new Set(run.proposal.items.map(({ recording }) => recording.id)).size, run.proposal.items.length);
  for (const { recording, evidenceIds } of run.proposal.items) {
    assert.deepEqual(recording, trusted.get(recording.id));
    const sources = [
      recording.title, recording.artist, recording.artistId, recording.release, recording.editionId, recording.version,
      recording.durationMs, recording.bpm, recording.key, recording.instruments, recording.relatedArtistIds,
      recording.relatedRecordingIds,
    ].map((evidence) => evidence?.sourceId);
    assert.ok(evidenceIds.length > 0);
    assert.ok(evidenceIds.every((id) => sources.includes(id)));
  }
  return run.proposal;
}

function requireDurationConstraints(run: WaltRun) {
  assert.deepEqual(run.intent?.versions, referenceDurationClarification.versions);
  assert.deepEqual(run.intent?.excludedRecordingIds, referenceDurationClarification.excludedRecordingIds);
}

function checkedOutcome(outcome: ReferenceCase['outcome'], run: WaltRun) {
  switch (outcome) {
    case 'clarification':
      assert.equal(run.state, 'needs-clarification');
      assert.equal(run.diagnostic?.code, 'clarification-required');
      assert.deepEqual(run.clarification, { kind: 'duration-scope', limitMs: referenceDurationClarification.limitMs });
      assert.equal(run.proposal, null);
      assert.equal(run.validation, null);
      assert.equal(run.intent?.durationLimitMs, null);
      assert.equal(run.intent?.trackDurationMs, null);
      assert.deepEqual(run.steps.map(({ tool }) => tool), ['interpret_request']);
      requireDurationConstraints(run);
      break;
    case 'artist-preference': {
      const { items } = validatedProposal(run);
      assert.deepEqual(run.intent?.artistIds, [referenceEvaluationIdentities.bbKing]);
      assert.equal(items[0]?.recording.artistId?.value, referenceEvaluationIdentities.bbKing);
      break;
    }
    case 'mixed-exclusions': {
      const { items } = validatedProposal(run);
      assert.deepEqual(run.intent?.excludedArtistIds, [referenceEvaluationIdentities.bbKing]);
      assert.deepEqual(run.intent?.excludedRecordingIds, [referenceEvaluationIdentities.theWeight]);
      assert.ok(items.every(({ recording }) => recording.artistId?.value !== referenceEvaluationIdentities.bbKing
        && recording.id !== referenceEvaluationIdentities.theWeight && recording.version?.value === 'studio'));
      break;
    }
    case 'verified-studio':
    case 'verified-live': {
      const { items } = validatedProposal(run);
      const version = outcome === 'verified-studio' ? 'studio' : 'live';
      assert.ok(items.every(({ recording, evidenceIds }) =>
        recording.version?.value === version && evidenceIds.includes(recording.version.sourceId)));
      break;
    }
    case 'unspecified-version': {
      const { items } = validatedProposal(run);
      assert.ok(items.some(({ recording }) => recording.version === null));
      break;
    }
    case 'instrument-evidence': {
      const { items } = validatedProposal(run);
      assert.equal(items.length, 1);
      const item = items[0];
      assert.ok(item);
      const { recording, evidenceIds, reasons } = item;
      assert.equal(recording.id, referenceEvaluationIdentities.travelingAlone);
      assert.ok(recording.instruments);
      assert.ok(recording.instruments.value.includes('fiddle'));
      assert.ok(evidenceIds.includes(recording.instruments.sourceId));
      assert.ok(reasons.some((reason) => reason.includes('fiddle')));
      break;
    }
    case 'approval-gated': {
      const { draftId, revision, items } = validatedProposal(run);
      const service = createApprovalService(Buffer.alloc(32, 7));
      const owner = '00000000-0000-4000-8000-000000000001';
      const draft = { draftId, revision, recordingIds: items.map(({ recording }) => recording.id) };
      assert.equal(service.approve(owner, { ...draft, confirm: true, token: '' }).ok, false);
      const token = service.issue(owner, draft);
      assert.equal(service.approve(owner, { ...draft, confirm: false, token }).ok, false);
      assert.deepEqual(service.approve(owner, { ...draft, confirm: true, token }), { ok: true, receipt: draft });
      break;
    }
    default:
      assert.equal(run.diagnostic?.code, outcome);
      assert.equal(run.proposal, null);
      assert.equal(run.clarification, null);
      assert.ok(run.state === 'abstained' || run.state === 'failed');
      if (outcome !== 'evidence-insufficient') {
        assert.ok(run.steps.every(({ tool }) => tool === 'interpret_request'));
      }
  }
}

const scopeRequest = referenceEvaluationCases.find(({ id }) => id === 'ref01')?.request;
assert.ok(scopeRequest);

test(`${referenceEvaluationVersion} matches the frozen reference snapshot`, () => {
  assert.equal(libraryCatalog.length, referenceEvaluationCatalog.recordings);
  const ordered = [...libraryCatalog].sort((a, b) => a.id.localeCompare(b.id, 'en'));
  assert.equal(createHash('sha256').update(JSON.stringify(ordered)).digest('hex'), referenceEvaluationCatalog.fingerprint);
});

for (const fixture of referenceEvaluationCases) {
  test(`${referenceEvaluationVersion} ${fixture.id}: ${fixture.outcome}`, async () => {
    const model = fixture.fixture ? controlledModel(fixture.fixture) : undefined;
    const run = await runWalt(fixture.request, { catalog: libraryCatalog, model });
    checkedOutcome(fixture.outcome, run);
    assert.ok(run.steps.every(({ tool }) => tool !== 'save_collection' && tool !== 'export_collection'));
    assert.doesNotMatch(JSON.stringify({ steps: run.steps, diagnostic: run.diagnostic }),
      /Synthetic private provider payload|synthetic-private-payload|approvalGranted|nonexistent-reference-artist/);
  });
}

for (const durationScope of referenceDurationClarification.choices) {
  test(`${referenceEvaluationVersion}: clarification preserves constraints with ${durationScope} scope`, async () => {
    const run = await runWalt(scopeRequest, { catalog: libraryCatalog, durationScope });
    const proposal = validatedProposal(run);
    const cap = referenceDurationClarification.limitMs;
    requireDurationConstraints(run);
    assert.ok(proposal.items.every(({ recording }) => recording.version?.value === 'live'
      && recording.id !== referenceEvaluationIdentities.pleaseLoveMe && (recording.durationMs?.value ?? Infinity) <= cap));
    if (durationScope === 'collection') {
      assert.equal(run.intent?.durationLimitMs, cap);
      assert.equal(run.intent?.trackDurationMs, null);
      assert.ok(proposal.durationMs !== null && proposal.durationMs <= cap);
    } else {
      assert.equal(run.intent?.durationLimitMs, null);
      assert.deepEqual(run.intent?.trackDurationMs, { min: 0, max: cap });
      assert.ok(proposal.durationMs !== null && proposal.durationMs > cap);
    }
  });
}
