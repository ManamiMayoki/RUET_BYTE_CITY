const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { NightWatchEngine } = require('../src/services/nightWatchEngine');

function makeCustomer(id = 'C-1', overrides = {}) {
  return {
    id,
    segment: 'GENERAL',
    age_band: '26-35',
    account_age_days: 100,
    last_active_days: 5,
    avg_monthly_out: 0,
    home_geo: 'Rajshahi',
    ...overrides
  };
}

describe('Built-in Facts & All Feature Edge Cases', () => {
  it('computes built-in facts, window inclusive bounds, current-event inclusion, missing keys, and >32-bit math', async () => {
    const engine = new NightWatchEngine({ persistAsync: false });
    try {
      await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 1,
        type: 'SESSION_START',
        ts: '2026-12-10T22:00:00+06:00',
        received_at: '2026-12-10T22:00:00+06:00',
        config: {
          night_start: '2026-12-10T22:00:00+06:00',
          night_end: '2026-12-11T04:00:00+06:00',
          hold_capacity_per_hour: 5,
          gap_timeout_ms: 1500,
          accounts: [
            { account_id: 'A-1', customer_id: 'C-1', balance: 6000000000 },
            { account_id: 'A-2', customer_id: 'C-2', balance: 500000 }
          ],
          rules: {
            version: 'R-FEAT',
            default: { decision: 'APPROVE', reason: 'NONE' },
            rules: [
              {
                id: 'R-DISABLED',
                priority: 1,
                enabled: false,
                text: 'If the number of earlier bill payments of the same account in the 20 minutes before this event is 1 or more, then decline it as card testing, and don\'t check any further rules.'
              },
              {
                id: 'R-ALL-FACTS',
                priority: 10,
                enabled: true,
                text: [
                  'If all of these:',
                  'the available balance just before this event is 1000 or more,',
                  'the hour a clock in Dhaka showed when the event happened is 23 or more,',
                  'whether geo is exactly customer.home_geo equals false,',
                  'the amount as a percentage of the customer\'s average monthly outgoing is 100 or more,',
                  'the number of days ago the customer first paid this payee is 5 or more,',
                  'the full minutes since this customer last added this payee as a beneficiary is 10 or more,',
                  'the number of different MFS agents among the earlier MFS cash-outs of the same account in the 90 minutes before this event (the current event also counts) is 0 or more,',
                  'the sum of event.amount over the earlier outgoing payments (transfers, MFS cash-outs, card payments or bill payments) of the same account in the 30 minutes before this event (the current event also counts) is 100 or more,',
                  'the sum of event.amount over the earlier outgoing payments (transfers, MFS cash-outs, card payments or bill payments) of the same account in the 30 minutes before this event (the current event does not count) is 0 or more,',
                  'the number of different sending accounts among the earlier transfers of the same payee account in the 60 minutes before this event (the current event does not count) is 0 or more,',
                  'the number of different sending accounts among the earlier transfers of the same payee account in the 60 minutes before this event (the current event also counts) is 1 or more,',
                  'the number of earlier card payments of the same card in the 5 minutes before this event is 0 or more,',
                  'the memo of the latest earlier transfer of the same account is equal to "hi"',
                  'then hold it for the analysts as mule activity, and keep checking the rest.'
                ].join(' ')
              }
            ]
          }
        }
      });

      // seq 2: BENEFICIARY_ADD at 22:50
      await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 2,
        type: 'BENEFICIARY_ADD',
        ts: '2026-12-10T22:50:00+06:00',
        received_at: '2026-12-10T22:50:00+06:00',
        customer: makeCustomer('C-1'),
        beneficiary: { account_id: 'X-99', bank: 'City Bank', name: 'Payee X' }
      });

      // seq 3: Earlier transfer at 22:55 with memo "hi"
      await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 3,
        type: 'TRANSFER',
        ts: '2026-12-10T22:55:00+06:00',
        received_at: '2026-12-10T22:55:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 500,
        rail: 'NPSB',
        device_id: 'D-1',
        geo: 'Dhaka',
        counterparty: { account_id: 'X-99', bank: 'City Bank', name: 'Payee X', first_seen: '2026-12-01' },
        memo: 'hi'
      });

      // seq 4: Transfer from A-2 to X-99 at exactly 22:30:00 (30m before 23:00? Wait, 60m window at 23:25!)
      await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 4,
        type: 'TRANSFER',
        ts: '2026-12-10T23:00:00+06:00',
        received_at: '2026-12-10T23:00:00+06:00',
        customer: makeCustomer('C-2'),
        account_id: 'A-2',
        amount: 300,
        rail: 'NPSB',
        device_id: 'D-2',
        geo: 'Rajshahi',
        counterparty: { account_id: 'X-99', bank: 'City Bank', name: 'Payee X', first_seen: null },
        memo: null
      });

      // seq 5: Earlier transfer from A-1 with NO memo at 23:10 (so latest transfer has no memo -> f.last_memo MUST be null!)
      await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 5,
        type: 'TRANSFER',
        ts: '2026-12-10T23:10:00+06:00',
        received_at: '2026-12-10T23:10:00+06:00',
        customer: makeCustomer('C-1'),
        account_id: 'A-1',
        amount: 200,
        rail: 'NPSB',
        device_id: 'D-1',
        geo: 'Dhaka',
        counterparty: { account_id: 'X-77', bank: 'City Bank', name: 'Other', first_seen: null },
        memo: null
      });

      // seq 6: Current huge transfer (>32-bit amount) at 23:25:00 from A-1 to X-99
      const res = await engine.processEvent({
        session_id: 'S-FEAT',
        seq: 6,
        type: 'TRANSFER',
        ts: '2026-12-10T23:25:00+06:00',
        received_at: '2026-12-10T23:25:00+06:00',
        customer: makeCustomer('C-1', { avg_monthly_out: 0 }),
        account_id: 'A-1',
        amount: 5000000000,
        rail: 'NPSB',
        device_id: 'D-1',
        geo: 'Dhaka',
        counterparty: { account_id: 'X-99', bank: 'City Bank', name: 'Payee X', first_seen: '2026-12-01' },
        memo: 'big'
      });

      assert.equal(res.status, 200);
      // R-ALL-FACTS fails because f.last_memo is null (latest transfer seq 5 had null memo)
      assert.equal(res.body.decision, 'APPROVE');

      const f = res.body.facts;
      // Disabled rule's f.bills_20m MUST NOT be in facts!
      assert.equal(Object.prototype.hasOwnProperty.call(f, 'f.bills_20m'), false);
      assert.equal(f['account.balance'], 6000000000 - 500 - 200);
      assert.equal(f['txn.hour'], 23);
      assert.equal(f['txn.geo_is_home'], false);
      assert.equal(f['txn.amount_pct_of_monthly_avg'], 5000000000 * 100);
      assert.equal(f['counterparty.first_seen_days'], 9);
      assert.equal(f['counterparty.mins_since_beneficiary_add'], 35);
      // Current event is TRANSFER, has account_id, no past MFS_CASHOUT -> 0
      assert.equal(f['f.agents_90m'], 0);
      // seq 3 (22:55) + seq 5 (23:10) both within [22:55, 23:25] inclusive!
      assert.equal(f['f.out_sum_30m'], 700);
      assert.equal(f['f.out_sum_30m_inc'], 5000000700);
      // Payee X-99 had A-1 (seq 3) and A-2 (seq 4) before current -> 2 distinct senders; current is A-1 -> still 2
      assert.equal(f['f.payers_60m'], 2);
      assert.equal(f['f.senders_to_cp_60m'], 2);
      // Key card_id is missing on TRANSFER -> f.card_cnt_5m MUST be null!
      assert.equal(f['f.card_cnt_5m'], null);
      // Latest transfer from A-1 was seq 5 with memo: null -> MUST be null!
      assert.equal(f['f.last_memo'], null);
    } finally {
      engine.shutdown();
    }
  });
});
