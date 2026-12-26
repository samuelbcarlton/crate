import { benchmarkCases } from '../../src/walt/benchmark-cases.ts';
import { benchmarkCatalog, runMockBenchmark, summarizeBenchmark } from '../../src/walt/benchmark.ts';

const [mode = '--mock', ...rest] = process.argv.slice(2);

if (rest.length || !['--mock', '--live'].includes(mode)) {
  process.stderr.write('Usage: node scripts/evaluation/walt.mjs --mock | --live\n');
  process.exitCode = 2;
} else if (mode === '--mock') {
  const report = await runMockBenchmark();
  const clarifications = report.cases.filter(({ state }) => state === 'needs-clarification');
  const clarificationObservations = {
    evaluatedRuns: report.returnedRuns,
    requestsForClarification: clarifications.length,
    caseIds: clarifications.map(({ id }) => id),
    onLegacyAbstentionCases: clarifications.filter(({ appropriateAbstention }) => appropriateAbstention !== null).length,
  };
  process.stdout.write(JSON.stringify({ ...report, clarificationObservations }, null, 2) + '\n');
} else if (!process.env.CRATE_LIVE_TRIAL_APPROVAL) {
  process.stderr.write('Live evaluation requires explicit owner activation. No requests were sent.\n');
  process.exitCode = 1;
} else {
  try {
    const { liveTrialActivation, runLiveTrial } = await import('../../src/walt/trial.ts');
    if (process.env.CRATE_LIVE_TRIAL_APPROVAL !== liveTrialActivation) {
      process.stderr.write('Live evaluation requires explicit owner activation. No requests were sent.\n');
      process.exitCode = 1;
    } else {
      const trial = await runLiveTrial({
        cases: benchmarkCases.map(({ id, request }) => ({ id, request })),
        catalog: benchmarkCatalog,
        activation: liveTrialActivation,
        apiKey: process.env.OPENAI_API_KEY,
      });
      const live = summarizeBenchmark('live', trial.results);
      const mock = await runMockBenchmark();
      process.stdout.write(JSON.stringify({ mock, live, accounting: trial.accounting, stopReason: trial.stopReason }, null, 2) + '\n');
      if (trial.stopReason !== 'complete') process.exitCode = 1;
    }
  } catch {
    process.stderr.write('Live trial could not start or complete. Check the activation, local ledger and restricted project configuration.\n');
    process.exitCode = 1;
  }
}
