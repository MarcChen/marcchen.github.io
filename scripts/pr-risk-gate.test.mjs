import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  buildMap,
  buildSignals,
  buildState,
  buildQuestions,
  callDecisionModel,
  toVerdicts,
  decide,
  sanitizeHint,
  explainWithDeepSeek,
  renderCard,
  extractLinkedIssueNumbers,
} from './pr-risk-gate.mjs';

const goodFixture = JSON.parse(
  readFileSync(new URL('./fixtures/risk-gate/good.json', import.meta.url), 'utf8'),
);
const missingRollbackFixture = JSON.parse(
  readFileSync(new URL('./fixtures/risk-gate/missing-rollback.json', import.meta.url), 'utf8'),
);

describe('extractLinkedIssueNumbers', () => {
  it('extracts issue numbers from Closes/Fixes/Resolves keywords', () => {
    const body = 'Closes #12, fixes #34\nResolves #56 and relates to #78';
    assert.deepEqual(extractLinkedIssueNumbers(body), [12, 34, 56]);
  });
});

describe('buildMap', () => {
  it('groups files by risk area and sums additions/deletions', () => {
    const files = [
      { filename: '.github/workflows/deploy-site.yaml', additions: 10, deletions: 2 },
      { filename: 'scripts/upload-to-cloudinary.mjs', additions: 18, deletions: 4 },
      { filename: 'package.json', additions: 1, deletions: 1 },
      { filename: 'package-lock.json', additions: 50, deletions: 50 },
      { filename: 'src/components/Header.tsx', additions: 20, deletions: 5 },
      { filename: 'README.md', additions: 3, deletions: 0 },
    ];
    const map = buildMap(files);
    assert.equal(map.totalFiles, 6);
    assert.equal(map.totalAdditions, 102);
    assert.equal(map.totalDeletions, 62);
    assert.equal(map.groups.ci.length, 1);
    assert.equal(map.groups['media-pipeline'].length, 1);
    assert.equal(map.groups.dependencies.length, 2);
    assert.equal(map.groups.ui.length, 1);
    assert.equal(map.groups.content.length, 1);
  });
});

describe('buildSignals', () => {
  it('detects empty template sections, lockfile, and missing test changes', () => {
    const map = buildMap(missingRollbackFixture.files);
    const signals = buildSignals({ ...missingRollbackFixture, map });
    assert.equal(signals.testsChanged, false);
    assert.equal(signals.mediaPipelineChanged, true);
    assert.equal(signals.dependencyChanges.packageJson, true);
    assert.equal(signals.dependencyChanges.lockfile, true);
    assert.deepEqual(signals.emptyTemplateSections, ['Rollback', 'Error detection']);
  });

  it('detects unmentioned areas in title/description/issue', () => {
    const files = [
      ...goodFixture.files,
      { filename: 'scripts/upload-to-cloudinary.mjs', additions: 5, deletions: 1, patch: '@@ -1 +1 @@\n+foo' },
    ];
    const map = buildMap(files);
    const signals = buildSignals({ ...goodFixture, files, map });
    assert.ok(signals.unmentionedAreas.includes('media-pipeline'));
  });
});

describe('buildState', () => {
  it('omits lockfile diffs, prioritizes risky files, and respects budget', () => {
    const files = [
      { filename: 'README.md', additions: 1, deletions: 1, patch: 'A'.repeat(400) },
      { filename: 'package-lock.json', additions: 100, deletions: 100, patch: 'LOCKFILE_SECRET_NOISE' },
      { filename: '.github/workflows/deploy-site.yaml', additions: 2, deletions: 1, patch: 'WORKFLOW_PATCH' },
    ];
    const map = buildMap(files);
    const signals = buildSignals({ ...goodFixture, files, map });
    const state = buildState({ ...goodFixture, files, map, signals }, { budget: 1900 });
    assert.ok(state.length <= 1950);
    assert.ok(!state.includes('LOCKFILE_SECRET_NOISE'));
    assert.ok(state.includes('WORKFLOW_PATCH'));
    assert.ok(state.includes('<<<AUTHOR_CLAIMS'));
  });
});

describe('buildQuestions', () => {
  it('builds choice questions with object criteria and NA only on rollback/error_detection', () => {
    const q = buildQuestions();
    assert.equal(q.alignment.type, 'choice');
    assert.equal(typeof q.alignment.criteria, 'object');
    assert.ok(!Array.isArray(q.alignment.criteria));
    assert.equal(q.alignment.criteria.NA, undefined);
    assert.ok(q.rollback.criteria.NA);
    assert.ok(q.error_detection.criteria.NA);
    assert.ok(q.impact_area.criteria.ci);
  });
});

describe('callDecisionModel', () => {
  it('sends state + questions to /systemone and falls back to gemini-decision-1 on 5xx', async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, model: body.model, auth: init.headers.Authorization, hasState: 'state' in body });
      if (body.model === 'jev-1.14') {
        return { ok: false, status: 503, text: async () => 'upstream error' };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          model: 'gemini-decision-1',
          answers: {
            alignment: { type: 'choice', choice: 'GREEN', confidence: 0.9 },
            impact: { type: 'choice', choice: 'GREEN', confidence: 0.85 },
            verification: { type: 'choice', choice: 'GREEN', confidence: 0.88 },
            rollback: { type: 'choice', choice: 'NA', confidence: 0.91 },
            error_detection: { type: 'choice', choice: 'NA', confidence: 0.87 },
            impact_area: { type: 'choice', choice: 'ui', confidence: 0.92 },
          },
        }),
      };
    };

    const res = await callDecisionModel({
      model: 'jev-1.14',
      fallbackModel: 'gemini-decision-1',
      state: 'STATE',
      questions: buildQuestions(),
      apiKey: 'test-key',
      baseUrl: 'https://opencode.ai/zen/go/v1',
      fetchImpl,
    });

    assert.equal(calls.length, 3); // primary + 1 retry + fallback
    assert.equal(calls[0].hasState, true);
    assert.equal(calls[0].auth, 'Bearer test-key');
    assert.equal(res.modelUsed, 'gemini-decision-1');
    assert.equal(res.fallbackUsed, true);
    assert.equal(res.error, null);
    assert.equal(res.answers.alignment.choice, 'GREEN');
  });
});

describe('toVerdicts & decide', () => {
  it('downgrades RED below confidence threshold to AMBER and blocks only on RED >= threshold', () => {
    const verdicts = toVerdicts(
      {
        alignment: { choice: 'GREEN', confidence: 0.9 },
        impact: { choice: 'GREEN', confidence: 0.8 },
        verification: { choice: 'RED', confidence: 0.55 },
        rollback: { choice: 'NA', confidence: 0.95 },
        error_detection: { choice: 'NA', confidence: 0.95 },
      },
      { blockConfidence: 0.6 },
    );

    const verif = verdicts.find((v) => v.aspect === 'verification');
    assert.equal(verif.level, 'AMBER');
    assert.equal(verif.lowConfidence, true);

    const d1 = decide(verdicts, { labels: [] });
    assert.equal(d1.blocked, false);
    assert.equal(d1.status, 'passed');

    verdicts[0].level = 'RED';
    verdicts[0].confidence = 0.82;
    const d2 = decide(verdicts, { labels: [] });
    assert.equal(d2.blocked, true);
    assert.equal(d2.status, 'blocked');

    const d3 = decide(verdicts, { labels: [{ name: 'risk-gate:override' }] });
    assert.equal(d3.blocked, false);
    assert.equal(d3.status, 'overridden');
  });

  it('returns neutral on missing key/fork and advisory on provider error', () => {
    assert.equal(decide([], { skippedReason: 'No API key' }).status, 'neutral');
    const adv = decide([], { error: 'API down' });
    assert.equal(adv.status, 'advisory');
    assert.equal(adv.blocked, false);
  });
});

describe('sanitizeHint & explainWithDeepSeek', () => {
  it('strips html, links, and @mentions and caps length', () => {
    const raw = 'Hey @MarcChen check <script>alert(1)</script> [this](https://evil.test) https://bad.url ' + 'x'.repeat(250);
    const clean = sanitizeHint(raw);
    assert.ok(!clean.includes('<script>'));
    assert.ok(!clean.includes('https://'));
    assert.ok(!clean.includes('@MarcChen'));
    assert.ok(clean.length <= 200);
  });

  it('returns empty hints on DeepSeek failure without throwing', async () => {
    const hints = await explainWithDeepSeek({
      verdicts: [],
      state: 'STATE',
      apiKey: 'k',
      baseUrl: 'https://opencode.ai/zen/go/v1',
      hintModel: 'deepseek-v4.1-flash',
      sessionId: 's1',
      fetchImpl: async () => {
        throw new Error('network boom');
      },
    });
    assert.deepEqual(hints, {});
  });
});

describe('renderCard', () => {
  it('renders sticky marker, map, verdicts, and hints', () => {
    const map = buildMap(missingRollbackFixture.files);
    const verdicts = toVerdicts({
      alignment: { choice: 'GREEN', confidence: 0.9 },
      impact: { choice: 'AMBER', confidence: 0.7 },
      verification: { choice: 'GREEN', confidence: 0.8 },
      rollback: { choice: 'RED', confidence: 0.85 },
      error_detection: { choice: 'NA', confidence: 0.9 },
    });
    const decision = decide(verdicts, { labels: [] });
    const card = renderCard({
      pr: missingRollbackFixture.pr,
      map,
      verdicts,
      decision,
      hints: { rollback: { why: 'Rollback section is empty.', add: 'Explain Cloudinary cleanup.' } },
      modelUsed: 'jev-1.14',
      impactArea: 'media-pipeline',
    });
    assert.ok(card.startsWith('<!-- pr-risk-gate -->'));
    assert.ok(card.includes('Rollback section is empty.'));
    assert.ok(card.includes('`media-pipeline`'));
    assert.ok(card.includes('Blocked'));
  });
});
