const { NightWatchEngine } = require('./nightWatchEngine');
const { deepEqualCanonical, cloneJson } = require('../utils/canonical');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Compare actual HTTP response against expected response field by field per Problem Statement §8 & §11.
 */
function compareDeliveryOutcome(expectedStatus, expectedBody, actualStatus, actualBody) {
  const checks = [];

  checks.push({
    field: 'status',
    passed: expectedStatus === actualStatus,
    expected: expectedStatus,
    actual: actualStatus
  });

  if (expectedStatus !== 200 || !expectedBody) {
    if (expectedBody && expectedBody.error) {
      checks.push({
        field: 'error',
        passed: actualBody && actualBody.error === expectedBody.error,
        expected: expectedBody.error,
        actual: actualBody ? actualBody.error : null
      });
    }
    return checks;
  }

  for (const field of ['decision', 'reason_codes', 'matched_rules', 'actions']) {
    if (Object.prototype.hasOwnProperty.call(expectedBody, field)) {
      checks.push({
        field,
        passed: Boolean(actualBody) && deepEqualCanonical(expectedBody[field], actualBody[field]),
        expected: expectedBody[field],
        actual: actualBody ? actualBody[field] : undefined
      });
    }
  }

  if (Object.prototype.hasOwnProperty.call(expectedBody, 'balance_after')) {
    checks.push({
      field: 'balance_after',
      passed: Boolean(actualBody) && actualBody.balance_after === expectedBody.balance_after,
      expected: expectedBody.balance_after,
      actual: actualBody ? actualBody.balance_after : undefined
    });
  }

  if (expectedBody.facts && typeof expectedBody.facts === 'object') {
    const actualFacts = (actualBody && actualBody.facts) || {};
    for (const [factKey, expVal] of Object.entries(expectedBody.facts)) {
      checks.push({
        field: `facts.${factKey}`,
        passed: Object.prototype.hasOwnProperty.call(actualFacts, factKey) && deepEqualCanonical(expVal, actualFacts[factKey]),
        expected: expVal,
        actual: Object.prototype.hasOwnProperty.call(actualFacts, factKey) ? actualFacts[factKey] : undefined
      });
    }
    // Also flag unexpected extra facts that weren't supposed to be echoed
    for (const extraKey of Object.keys(actualFacts)) {
      if (!Object.prototype.hasOwnProperty.call(expectedBody.facts, extraKey)) {
        checks.push({
          field: `facts.${extraKey} (unexpected)`,
          passed: false,
          expected: undefined,
          actual: actualFacts[extraKey]
        });
      }
    }
  }

  return checks;
}

/**
 * Execute an entire scenario (e.g., Night_Watch_Night_0.json) against an isolated NightWatchEngine,
 * faithfully simulating sequential and concurrent out-of-order (`ooo`) delivery blocks.
 */
async function runScenario(scenario, options = {}) {
  const deliveries = Array.isArray(scenario.deliveries) ? scenario.deliveries : [];
  const oooStaggerMs = typeof options.oooStaggerMs === 'number' ? options.oooStaggerMs : 15;
  const engine = new NightWatchEngine({ persistAsync: false });

  const results = new Array(deliveries.length);
  const startedAt = Date.now();

  try {
    let i = 0;
    while (i < deliveries.length) {
      const d = deliveries[i];

      if (d.wave === 'ooo' && d.block !== undefined && d.block !== null) {
        // Group consecutive deliveries belonging to the same ooo block and send concurrently with stagger
        const blockId = d.block;
        const blockIndices = [];
        while (i < deliveries.length && deliveries[i].wave === 'ooo' && deliveries[i].block === blockId) {
          blockIndices.push(i);
          i++;
        }

        const blockPromises = blockIndices.map(async (idx, offset) => {
          if (offset > 0 && oooStaggerMs > 0) {
            await sleep(offset * oooStaggerMs);
          }
          const delivery = deliveries[idx];
          const t0 = Date.now();
          const actual = await engine.processEvent(cloneJson(delivery.event));
          const durationMs = Date.now() - t0;
          const checks = compareDeliveryOutcome(delivery.status, delivery.body, actual.status, actual.body);
          results[idx] = {
            index: idx,
            seq: delivery.event && delivery.event.seq,
            type: delivery.event && delivery.event.type,
            wave: delivery.wave,
            block: delivery.block ?? null,
            durationMs,
            expectedStatus: delivery.status ?? null,
            expectedBody: delivery.body ?? null,
            actualStatus: actual.status,
            actualBody: actual.body,
            checks,
            passed: checks.every((c) => c.passed)
          };
        });

        await Promise.all(blockPromises);
      } else {
        const idx = i;
        i++;
        const t0 = Date.now();
        const actual = await engine.processEvent(cloneJson(d.event));
        const durationMs = Date.now() - t0;
        const checks = d.status !== undefined
          ? compareDeliveryOutcome(d.status, d.body, actual.status, actual.body)
          : [{ field: 'executed', passed: actual.status < 500, expected: '200/4xx', actual: actual.status }];
        results[idx] = {
          index: idx,
          seq: d.event && d.event.seq,
          type: d.event && d.event.type,
          wave: d.wave || 'seq',
          block: d.block ?? null,
          durationMs,
          expectedStatus: d.status ?? null,
          expectedBody: d.body ?? null,
          actualStatus: actual.status,
          actualBody: actual.body,
          checks,
          passed: checks.every((c) => c.passed)
        };
      }
    }
  } finally {
    engine.shutdown();
  }

  const totalDurationMs = Date.now() - startedAt;
  const allChecks = results.flatMap((r) => r.checks);
  const passedChecks = allChecks.filter((c) => c.passed).length;
  const totalChecks = allChecks.length;
  const passedDeliveries = results.filter((r) => r.passed).length;

  // Snapshot final session state if any session ran
  const sessionIds = Array.from(engine.sessions.keys());
  const finalSession = sessionIds.length > 0 ? engine.getSessionSnapshot(sessionIds[0]) : null;

  return {
    scenarioId: scenario.id || null,
    night: scenario.night || 'unknown',
    passed: passedDeliveries === results.length && passedChecks === totalChecks,
    passedDeliveries,
    totalDeliveries: results.length,
    passedChecks,
    totalChecks,
    totalDurationMs,
    saved_reference: scenario.saved_reference ?? null,
    saved_if_answered: scenario.saved_if_answered ?? null,
    finalSession,
    deliveries: results
  };
}

module.exports = {
  runScenario,
  compareDeliveryOutcome
};
