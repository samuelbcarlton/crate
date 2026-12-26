import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runWalt } from './engine.ts';
import { syntheticCatalog } from './eval-fixture.ts';
import { createOpenAIWaltModel, openAIWaltModelId } from './openai.ts';

const modelArgs = {
  kind: 'collection', artistNames: ['Juniper Bell'], instrumentNames: [],
  versions: [], tempo: null, trackDurationMs: null, durationLimitMs: null, excludedArtistNames: [],
  excludedRecordingNames: [], excludedInstrumentNames: [], limit: 1,
};

function fakeReply(args: unknown = modelArgs, inputTokens = 200, outputTokens = 60): Response {
  return Response.json({
    model: openAIWaltModelId,
    status: 'completed',
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    output: [
      { type: 'reasoning', summary: ['REASONING-MUST-STAY-IN-THE-PROVIDER-RESPONSE'] },
      { type: 'function_call', name: 'interpret_collection_request', arguments: JSON.stringify(args) },
    ],
  });
}

test('real transport cannot be constructed without a metered policy', () => {
  assert.throws(() => createOpenAIWaltModel('test-key'), /metered trial policy/);
});

test('OpenAI adapter offers one bounded intent tool and omits catalog contents and provider reasoning', async () => {
  const request = 'Build 1 track by Juniper Bell';
  let callCount = 0;
  const fetcher: typeof fetch = async (url, options) => {
    callCount++;
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options?.redirect, 'error');
    assert.equal(options?.method, 'POST');
    const body = JSON.parse(String(options?.body));
    assert.equal(body.model, openAIWaltModelId);
    assert.equal(body.input, request);
    assert.equal(body.parallel_tool_calls, false);
    assert.equal(body.store, false);
    assert.equal(body.tools.length, 1);
    assert.equal(body.tools[0].strict, true);
    assert.equal(body.tool_choice.name, 'interpret_collection_request');
    assert.equal(body.max_output_tokens, 1200);
    assert.ok(!JSON.stringify(body).includes('Bough'));
    return fakeReply();
  };
  const model = createOpenAIWaltModel('test-key', fetcher);
  const run = await runWalt(request, { catalog: syntheticCatalog, model });
  assert.equal(callCount, 1);
  assert.equal(run.state, 'awaiting-approval');
  assert.equal(run.model.mode, 'live');
  assert.deepEqual(run.model.usage, { inputTokens: 200, outputTokens: 60 });
  assert.equal(run.model.estimatedCostUsd, 0.0005);
  assert.equal(run.proposal?.items.length, 1);
  assert.doesNotMatch(JSON.stringify(run), /REASONING-MUST-STAY|test-key|Build 1 track/);
});

test('over-budget usage fails without another model call or proposal', async () => {
  let callCount = 0;
  const model = createOpenAIWaltModel('test-key', async () => {
    callCount++;
    return fakeReply(modelArgs, 400, 1201);
  });
  const run = await runWalt('Build 1 track by Juniper Bell', { catalog: syntheticCatalog, model });
  assert.equal(run.state, 'failed');
  assert.equal(run.reason, 'step-limit');
  assert.equal(run.steps[0]?.outcome, 'budget');
  assert.equal(run.steps.length, 1);
  assert.equal(run.proposal, null);
  assert.equal(callCount, 1);
});

test('a model-invented artist label cannot become intent or a collection', async () => {
  const model = createOpenAIWaltModel('test-key', async () =>
    fakeReply({ ...modelArgs, artistNames: ['Unknown Catalog Artist'] }));
  const run = await runWalt('Build a collection', { catalog: syntheticCatalog, model });
  assert.equal(run.reason, 'ambiguous-request');
  assert.equal(run.proposal, null);
  assert.doesNotMatch(JSON.stringify(run), /Unknown Catalog Artist/);
});

test('malformed provider function calls cannot select a tool or return a review proposal', async () => {
  const model = createOpenAIWaltModel('test-key', async () => Response.json({
    status: 'completed',
    output: [{ type: 'function_call', name: 'save_collection', arguments: '{}' }],
  }));
  const run = await runWalt('Build a collection', { catalog: syntheticCatalog, model });
  assert.equal(run.reason, 'invalid-output');
  assert.equal(run.proposal, null);
  assert.equal(run.steps.length, 1);
});
