const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { NightWatchEngine } = require('../src/services/nightWatchEngine');
const { runScenario } = require('../src/services/scenarioRunner');
const { evaluateLeaf } = require('../src/services/ruleEvaluator');
const night0 = require('../src/config/night0.seed.json');

function baseSessionStart(overrides = {}) {
  return {
    session_id: overrides.session_id || 'S-TEST',
    seq: 1,
    type: 'SESSION_START',
    ts: '2026-12-10T22:00:00+06:00',
    received_at: '2026-12-10T22:00:00+06:00',
    config: {
      night_start: '2026-12-10T22:00:00+06:00',
      night_end: '2026-12-11T04:00:00+06:00',
      hold_capacity_per_hour: overrides.hold_capacity_per_hour ?? 2,
      gap_timeout_ms: overrides.gap_timeout_ms ?? 150,
      accounts: overrides.accounts || [
        { account_id: 'A-1', customer_id: 'C-1', balance: 50000 },
        { account_id: 'A-2', customer_id: 'C-2', balance: 10000 }
      ],
      rules: overrides.rules || {
        version: 'R-TEST',
        default: { decision: 'APPROVE', reason: 'NONE' },
        rules: []
      }
    }
  };
}

function makeCustomer(id = 'C-1', overrides = {}) {
  return {
    id,
    segment: 'SALARIED',
    age_band: '26-35',
    account_age_days: 365,
    last_active_days: 2,
    avg_monthly_out: 20000,
    home_geo: 'Dhaka',
    ...overrides
  };
}

describe('Night Watch Engine — Full Specification & Edge Cases', () => {
  it('passes Night_Watch_Night_0.json (P-03) 100% field-for-field including ooo wave [4, 3]', async () => {
    const report = await runScenario(night0, { oooStaggerMs: 20 });
    assert.equal(report.passed, true, JSON.stringify(report.deliveries, null, 2));
    assert.equal(report.passedDeliveries, 7);
    assert.equal(report.passedChecks, report.totalChecks);
  });

  it('enforces strict pipeline: money-in on frozen, ACCOUNT_FROZEN, INSUFFICIENT_FUNDS, HOLD capacity, FREEZE, INTERNAL credit & ANALYST_VERDICT', async () => {
    const engine = new NightWatchEngine({ persistAsync: false });
    try {
      await engine.processEvent(
        baseSessionStart({
          hold_capacity_per_hour: 1,
          rules: {
            version: 'R-PIPE',
            default: { decision: 'APPROVE', reason: 'NONE' },
            rules: [
              {
                id: 'R-HOLD-ALL-MFS',
                priority: 10,
                enabled: true,
                text: "If it's an MFS cash-out, then hold it for the analysts as mule activity, and keep checking the rest."
              },
              {
                id: 'R-FREEZE-CARD',
                priority: 20,
                enabled: true,
                text: 'If the amount is 30000 Taka or more, then decline it as card testing, freeze the account, and don\'t check any further rules.'
              }
            ]
          }
        })
      );

      // seq 2: INTERNAL transfer APPROVED -> debits A-1, credits A-2 immediately
      const r2 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 2,
        type: 'TRANSFER',
        ts: '2026-12-10T22:05:00+06:00',
        received_at: '2026-12-10T22:05:01+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 5000,
        rail: 'INTERNAL',
        device_id: 'D-1',
        geo: 'Dhaka',
        counterparty: { account_id: 'A-2', bank: 'Byte City Bank', name: 'User 2', first_seen: null },
        memo: null
      });
      assert.equal(r2.body.decision, 'APPROVE');
      assert.equal(r2.body.balance_after, 45000);
      assert.equal(engine.getSession('S-TEST').accounts.get('A-2').balance, 15000);

      // seq 3: MFS_CASHOUT -> HOLD (uses 1/1 capacity in 22:00 hour), balance reserved
      const r3 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 3,
        type: 'MFS_CASHOUT',
        ts: '2026-12-10T22:10:00+06:00',
        received_at: '2026-12-10T22:10:01+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 5000,
        agent_id: 'AG-1',
        geo: 'Dhaka'
      });
      assert.equal(r3.body.decision, 'HOLD');
      assert.equal(r3.body.balance_after, 40000);

      // seq 4: ANALYST_VERDICT FRAUD on seq 3 -> releases reserved 5000, capacity in hour does NOT return!
      const r4 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 4,
        type: 'ANALYST_VERDICT',
        ts: '2026-12-10T22:12:00+06:00',
        received_at: '2026-12-10T22:12:00+06:00',
        ref_seq: 3,
        verdict: 'FRAUD'
      });
      assert.equal(r4.body.decision, 'ACK');
      assert.equal(engine.getSession('S-TEST').accounts.get('A-1').balance, 45000);

      // seq 5: Another MFS_CASHOUT in same hour -> HOLD_CAPACITY_EXCEEDED -> APPROVE
      const r5 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 5,
        type: 'MFS_CASHOUT',
        ts: '2026-12-10T22:15:00+06:00',
        received_at: '2026-12-10T22:15:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 5000,
        agent_id: 'AG-1',
        geo: 'Dhaka'
      });
      assert.equal(r5.body.decision, 'APPROVE');
      assert.deepEqual(r5.body.reason_codes, ['HOLD_CAPACITY_EXCEEDED']);
      assert.deepEqual(r5.body.matched_rules, ['R-HOLD-ALL-MFS']);
      assert.equal(r5.body.balance_after, 40000);

      // seq 6: Insufficient funds on A-1 (available 40000 < 45000)
      const r6 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 6,
        type: 'BILL_PAY',
        ts: '2026-12-10T22:20:00+06:00',
        received_at: '2026-12-10T22:20:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 45000,
        biller_category: 'ELECTRICITY'
      });
      assert.equal(r6.body.decision, 'DECLINE');
      assert.deepEqual(r6.body.reason_codes, ['INSUFFICIENT_FUNDS']);
      assert.equal(r6.body.balance_after, 40000);

      // seq 7: CARD_TXN 35000 -> DECLINE & FREEZE
      const r7 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 7,
        type: 'CARD_TXN',
        ts: '2026-12-10T22:25:00+06:00',
        received_at: '2026-12-10T22:25:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 35000,
        card_id: 'CARD-1',
        merchant: { id: 'M-1', category: 'ELECTRONICS', country: 'BD' },
        entry_mode: 'ONLINE'
      });
      assert.equal(r7.body.decision, 'DECLINE');
      assert.deepEqual(r7.body.actions, [{ type: 'FREEZE', account_id: 'A-1' }]);
      assert.equal(r7.body.balance_after, 40000);

      // seq 8: Later money-out on frozen account -> ACCOUNT_FROZEN
      const r8 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 8,
        type: 'BILL_PAY',
        ts: '2026-12-10T22:30:00+06:00',
        received_at: '2026-12-10T22:30:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 100,
        biller_category: 'GAS'
      });
      assert.equal(r8.body.decision, 'DECLINE');
      assert.deepEqual(r8.body.reason_codes, ['ACCOUNT_FROZEN']);

      // seq 9: Money-in (SALARY_CREDIT) still credits even frozen account!
      const r9 = await engine.processEvent({
        session_id: 'S-TEST',
        seq: 9,
        type: 'SALARY_CREDIT',
        ts: '2026-12-10T22:35:00+06:00',
        received_at: '2026-12-10T22:35:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 10000,
        source: 'ACME Corp'
      });
      assert.equal(r9.body.decision, 'APPROVE');
      assert.equal(r9.body.balance_after, 50000);

      // seq 10: ANALYST_VERDICT FRAUD on seq 2 (which was APPROVED) still marks counterparty A-2 as confirmed_fraud!
      await engine.processEvent({
        session_id: 'S-TEST',
        seq: 10,
        type: 'ANALYST_VERDICT',
        ts: '2026-12-10T22:40:00+06:00',
        received_at: '2026-12-10T22:40:00+06:00',
        ref_seq: 2,
        verdict: 'FRAUD'
      });
      assert.equal(engine.getSession('S-TEST').confirmedFraudPayees.has('A-2'), true);
      // And A-2's balance was NOT rolled back since seq 2 was APPROVE, not an open HOLD
      assert.equal(engine.getSession('S-TEST').accounts.get('A-2').balance, 15000);
    } finally {
      engine.shutdown();
    }
  });

  it('handles gap timeout -> STALE_SEQ, duplicate idempotency across RULES_UPDATE, and PAYLOAD_MISMATCH', async () => {
    const engine = new NightWatchEngine({ persistAsync: false });
    try {
      await engine.processEvent(
        baseSessionStart({
          session_id: 'S-OOO',
          gap_timeout_ms: 80,
          rules: {
            version: 'R-V1',
            default: { decision: 'APPROVE', reason: 'NONE' },
            rules: [
              {
                id: 'R-1',
                priority: 10,
                enabled: true,
                text: 'If the amount is 1000 Taka or more, then hold it for the analysts as card testing, and keep checking the rest.'
              }
            ]
          }
        })
      );

      // Send seq 3 while seq 2 is dropped -> should wait ~80ms, skip seq 2, process seq 3
      const ev3 = {
        session_id: 'S-OOO',
        seq: 3,
        type: 'BILL_PAY',
        ts: '2026-12-10T22:05:00+06:00',
        received_at: '2026-12-10T22:05:01+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 2000,
        biller_category: 'INTERNET'
      };
      const r3 = await engine.processEvent(ev3);
      assert.equal(r3.status, 200);
      assert.equal(r3.body.decision, 'HOLD');
      assert.equal(r3.body.balance_after, 48000);

      // Late arrival of dropped seq 2 -> 409 STALE_SEQ
      const r2Late = await engine.processEvent({
        session_id: 'S-OOO',
        seq: 2,
        type: 'SIM_SWAP',
        ts: '2026-12-10T22:02:00+06:00',
        received_at: '2026-12-10T22:08:00+06:00',
        customer: makeCustomer('C-1')
      });
      assert.equal(r2Late.status, 409);
      assert.equal(r2Late.body.error, 'STALE_SEQ');

      // Update ruleset at seq 4
      await engine.processEvent({
        session_id: 'S-OOO',
        seq: 4,
        type: 'RULES_UPDATE',
        ts: '2026-12-10T22:09:00+06:00',
        received_at: '2026-12-10T22:09:00+06:00',
        rules: {
          version: 'R-V2',
          default: { decision: 'DECLINE', reason: 'NONE' },
          rules: []
        }
      });

      // Duplicate of seq 3 MUST return exact original response (HOLD), even after RULES_UPDATE
      const r3Dup = await engine.processEvent(ev3);
      assert.equal(r3Dup.status, 200);
      assert.deepEqual(r3Dup.body, r3.body);

      // Different payload on seq 3 -> 409 PAYLOAD_MISMATCH
      const r3Mismatch = await engine.processEvent({ ...ev3, amount: 2500 });
      assert.equal(r3Mismatch.status, 409);
      assert.equal(r3Mismatch.body.error, 'PAYLOAD_MISMATCH');
    } finally {
      engine.shutdown();
    }
  });

  it('handles 30 concurrent money-out requests without race condition or overdraft', async () => {
    const engine = new NightWatchEngine({ persistAsync: false });
    try {
      await engine.processEvent(
        baseSessionStart({
          session_id: 'S-RUSH',
          accounts: [{ account_id: 'A-1', customer_id: 'C-1', balance: 10000 }]
        })
      );

      // Launch 30 concurrent BILL_PAY of 1000 Taka each (seq 2..31) in shuffled arrival order!
      // Only first 10 can succeed (10 * 1000 = 10000), remaining 20 must decline INSUFFICIENT_FUNDS
      const seqs = Array.from({ length: 30 }, (_, idx) => idx + 2).reverse();
      const responses = await Promise.all(
        seqs.map((seq) =>
          engine.processEvent({
            session_id: 'S-RUSH',
            seq,
            type: 'BILL_PAY',
            ts: `2026-12-10T22:${String(seq).padStart(2, '0')}:00+06:00`,
            received_at: `2026-12-10T22:${String(seq).padStart(2, '0')}:00+06:00`,
            customer: makeCustomer('C-1'),
            account_id: 'A-1',
            amount: 1000,
            biller_category: 'UTILITY'
          })
        )
      );

      const approved = responses.filter((r) => r.body.decision === 'APPROVE');
      const insufficient = responses.filter((r) => r.body.reason_codes[0] === 'INSUFFICIENT_FUNDS');
      assert.equal(approved.length, 10);
      assert.equal(insufficient.length, 20);
      assert.equal(engine.getSession('S-RUSH').accounts.get('A-1').balance, 0);
    } finally {
      engine.shutdown();
    }
  });

  it('handles 400 validation errors without consuming seq, and 422 COMPILATION_FAILED rules', async () => {
    const engine = new NightWatchEngine({ persistAsync: false });
    try {
      // Failed SESSION_START -> 422, night exists with config & default, no rules
      const badStart = await engine.processEvent(
        baseSessionStart({
          session_id: 'S-422',
          rules: {
            version: 'R-BROKEN',
            default: { decision: 'HOLD', reason: 'MULE_ACTIVITY' },
            rules: [{ id: 'R-X', priority: 1, enabled: true, text: 'Not valid rule English' }]
          }
        })
      );
      assert.equal(badStart.status, 422);
      assert.equal(badStart.body.error, 'COMPILATION_FAILED');

      // Invalid event on seq 2 (UNKNOWN_ACCOUNT) -> 400, does NOT take seq 2!
      const badAcct = await engine.processEvent({
        session_id: 'S-422',
        seq: 2,
        type: 'BILL_PAY',
        ts: '2026-12-10T22:01:00+06:00',
        received_at: '2026-12-10T22:01:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-NOPE',
        amount: 500,
        biller_category: 'GAS'
      });
      assert.equal(badAcct.status, 400);
      assert.equal(badAcct.body.error, 'UNKNOWN_ACCOUNT');

      // Valid seq 2 still takes seq 2 and gets default decision (HOLD, MULE_ACTIVITY)
      const valid2 = await engine.processEvent({
        session_id: 'S-422',
        seq: 2,
        type: 'BILL_PAY',
        ts: '2026-12-10T22:02:00+06:00',
        received_at: '2026-12-10T22:02:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 500,
        biller_category: 'GAS'
      });
      assert.equal(valid2.status, 200);
      assert.equal(valid2.body.decision, 'HOLD');
      assert.deepEqual(valid2.body.reason_codes, ['MULE_ACTIVITY']);
    } finally {
      engine.shutdown();
    }
  });

  it('enforces strict type checking, missing facts, and NFC contains_any in ruleEvaluator', () => {
    const resolve = (name) => {
      if (name === 'counterparty.is_new') return true;
      if (name === 'event.memo') return 'Cafe\u0301 জরুরি';
      if (name === 'event.merchant.country') return null;
      return null;
    };

    // Boolean compared to integer 1 -> false for BOTH eq and neq!
    assert.equal(evaluateLeaf({ fact: 'counterparty.is_new', op: 'eq', value: 1 }, resolve), false);
    assert.equal(evaluateLeaf({ fact: 'counterparty.is_new', op: 'neq', value: 1 }, resolve), false);
    assert.equal(evaluateLeaf({ fact: 'counterparty.is_new', op: 'neq', value: false }, resolve), true);

    // Missing fact -> false for neq and not_in, true for is_missing
    assert.equal(evaluateLeaf({ fact: 'event.merchant.country', op: 'neq', value: 'BD' }, resolve), false);
    assert.equal(evaluateLeaf({ fact: 'event.merchant.country', op: 'not_in', value: ['BD'] }, resolve), false);
    assert.equal(evaluateLeaf({ fact: 'event.merchant.country', op: 'is_missing', value: null }, resolve), true);

    // Unicode NFC normalization + case-insensitive contains_any
    assert.equal(evaluateLeaf({ fact: 'event.memo', op: 'contains_any', value: ['caf\u00e9'] }, resolve), true);
  });
});
