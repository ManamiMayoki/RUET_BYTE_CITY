const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { compileRule, compileRuleset, CompilationError } = require('../src/services/ruleCompiler');
const night0 = require('../src/config/night0.seed.json');

describe('Rule Compiler — Rule Language §1.7 & §2', () => {
  it('compiles Night 0 R-1 (SESSION_START) and R-2 (RULES_UPDATE) to exact ASTs from Rule Language p.8', () => {
    const startRules = night0.deliveries[0].event.config.rules;
    const compiledR1 = compileRuleset(startRules);
    assert.equal(compiledR1.enabledSorted.length, 1);
    assert.deepEqual(compiledR1.enabledSorted[0].when, {
      all: [
        { fact: 'f.mins_since_sim_swap', op: 'lte', value: 60 },
        { fact: 'counterparty.is_new', op: 'eq', value: true },
        {
          any: [
            { fact: 'event.amount', op: 'gte', value: 50000 },
            { fact: 'f.out_count_10m', op: 'gte', value: 1 }
          ]
        }
      ]
    });
    assert.deepEqual(compiledR1.enabledSorted[0].then, {
      decision: 'DECLINE',
      reason: 'ACCOUNT_TAKEOVER',
      freeze: true
    });
    assert.equal(compiledR1.enabledSorted[0].stop, true);

    const updateRules = night0.deliveries[4].event.rules;
    const compiledR2 = compileRuleset(updateRules);
    assert.equal(compiledR2.enabledSorted.length, 2);
    assert.equal(compiledR2.enabledSorted[0].id, 'R-ATO-02');
    assert.deepEqual(compiledR2.enabledSorted[0].when, compiledR1.enabledSorted[0].when);
    assert.deepEqual(compiledR2.enabledSorted[0].then, {
      decision: 'DECLINE',
      reason: 'ACCOUNT_TAKEOVER',
      freeze: true
    });
    assert.equal(compiledR2.enabledSorted[0].stop, true);

    assert.equal(compiledR2.enabledSorted[1].id, 'R-ATO-03');
    assert.deepEqual(compiledR2.enabledSorted[1].when, {
      all: [
        { fact: 'f.failed_logins_45m', op: 'gte', value: 2 },
        { fact: 'f.mins_since_sim_swap', op: 'lte', value: 60 }
      ]
    });
    assert.deepEqual(compiledR2.enabledSorted[1].then, {
      decision: 'HOLD',
      reason: 'ACCOUNT_TAKEOVER'
    });
    assert.equal(compiledR2.enabledSorted[1].stop, false);
  });

  it('handles strict type annotations ("the number 1", "the string \\"7000\\"")', () => {
    const r1 = compileRule({
      id: 'R-TYPE-1',
      priority: 1,
      enabled: true,
      text: 'If whether the payee is new equals the number 1, then hold it for the analysts as mule activity, and keep checking the rest.'
    });
    assert.deepEqual(r1.when, { fact: 'counterparty.is_new', op: 'eq', value: 1 });
    assert.strictEqual(typeof r1.when.value, 'number');

    const r2 = compileRule({
      id: 'R-TYPE-2',
      priority: 2,
      enabled: true,
      text: 'If the amount equals the string "7000", then decline it as card testing, and don\'t check any further rules.'
    });
    assert.deepEqual(r2.when, { fact: 'event.amount', op: 'eq', value: '7000' });
    assert.strictEqual(typeof r2.when.value, 'string');
  });

  it('handles lists (in, not_in, contains_any with Bangla & case preservation, empty lists)', () => {
    const r1 = compileRule({
      id: 'R-LIST-1',
      priority: 1,
      enabled: true,
      text: 'If both the merchant\'s country is none of these: "BD" and the memo contains any of these, ignoring case: "Cash", "জরুরি", then hold it as a social engineering scam, and keep checking the rest.'
    });
    assert.deepEqual(r1.when, {
      all: [
        { fact: 'event.merchant.country', op: 'not_in', value: ['BD'] },
        { fact: 'event.memo', op: 'contains_any', value: ['Cash', 'জরুরি'] }
      ]
    });

    const r2 = compileRule({
      id: 'R-EMPTY',
      priority: 2,
      enabled: true,
      text: 'If the amount is one of an empty list of values, which is never true, then approve it with no fraud reason, and don\'t check any further rules.'
    });
    assert.deepEqual(r2.when, { fact: 'event.amount', op: 'in', value: [] });

    const r3 = compileRule({
      id: 'R-EMPTY-ALL',
      priority: 3,
      enabled: true,
      text: 'If all of an empty list of conditions are met, which is always true, then approve it with no fraud reason, and keep checking the rest.'
    });
    assert.deepEqual(r3.when, { all: [] });
  });

  it('handles negation ("it is not the case that ..."), is_missing, and age_band 60+', () => {
    const r = compileRule({
      id: 'R-NEG',
      priority: 1,
      enabled: true,
      text: 'If it is not the case that both the customer is aged 60 or more and the payee\'s first payment date is missing or null, then hold it as a dormant reactivation, and keep checking the rest.'
    });
    assert.deepEqual(r.when, {
      not: {
        all: [
          { fact: 'event.customer.age_band', op: 'eq', value: '60+' },
          { fact: 'event.counterparty.first_seen', op: 'is_missing', value: null }
        ]
      }
    });
  });

  it('distinguishes tricky features (payers_60m vs senders_to_cp_60m, out_sum_30m vs out_sum_30m_inc, small_card_10m, dev_big_60m)', () => {
    const rPayers = compileRule({
      id: 'R-P60',
      priority: 1,
      enabled: true,
      text: 'If the number of different values of event.account_id among the earlier transfers of the same payee account in the 60 minutes before this event (the current event does not count) is 3 or more, then hold it as mule activity, and keep checking the rest.'
    });
    assert.equal(rPayers.when.fact, 'f.payers_60m');

    const rSendersInc = compileRule({
      id: 'R-S60',
      priority: 2,
      enabled: true,
      text: 'If the number of different values of event.account_id among the earlier transfers of the same payee account in the 60 minutes before this event (the current event also counts) is 3 or more, then hold it as mule activity, and keep checking the rest.'
    });
    assert.equal(rSendersInc.when.fact, 'f.senders_to_cp_60m');

    const rSmallCard = compileRule({
      id: 'R-SC10',
      priority: 3,
      enabled: true,
      text: 'If the number of earlier card payments of the same card whose event.amount is at most 100 in the 10 minutes before this event is 4 or more, then decline it as card testing, and don\'t check any further rules.'
    });
    assert.deepEqual(rSmallCard.when, { fact: 'f.small_card_10m', op: 'gte', value: 4 });

    const rDevBig = compileRule({
      id: 'R-DB60',
      priority: 4,
      enabled: true,
      text: 'If the number of earlier transfers or MFS cash-outs of the same device whose event.amount is at least 10000 in the 60 minutes before this event is 2 or more, then decline it as an account takeover, freeze the account, and don\'t check any further rules.'
    });
    assert.deepEqual(rDevBig.when, { fact: 'f.dev_big_60m', op: 'gte', value: 2 });

    const rDevPeople = compileRule({
      id: 'R-DP60',
      priority: 5,
      enabled: true,
      text: 'If the number of different customers among the earlier logins or transfers of the same device in the 60 minutes before this event is 3 or more, then hold it for the analysts as mule activity, and keep checking the rest.'
    });
    assert.deepEqual(rDevPeople.when, { fact: 'f.dev_people_60m', op: 'gte', value: 3 });

    const rCustDevices = compileRule({
      id: 'R-DC60',
      priority: 6,
      enabled: true,
      text: 'If the number of different devices among the earlier logins of the same customer in the 60 minutes before this event is 3 or more, then hold it for the analysts as an account takeover, and keep checking the rest.'
    });
    assert.deepEqual(rCustDevices.when, { fact: 'f.devices_60m', op: 'gte', value: 3 });
  });

  it('maps undefined facts and undefined windows to __unknown__ rather than throwing 422', () => {
    const rUnknown = compileRule({
      id: 'R-UNK',
      priority: 1,
      enabled: true,
      text: 'If both the customer\'s external risk score is 80 or more and the number of failed logins of the same customer in the 15 minutes before this event is 2 or more, then hold it as an account takeover, and keep checking the rest.'
    });
    assert.ok(rUnknown.when.all[0].fact.startsWith('__unknown__:'));
    assert.ok(rUnknown.when.all[1].fact.startsWith('__unknown__:'));
  });

  it('throws CompilationError for uncompilable rules missing outcome/stop', () => {
    assert.throws(
      () =>
        compileRule({
          id: 'R-BAD',
          priority: 1,
          enabled: true,
          text: 'Block this transaction if amount is huge.'
        }),
      CompilationError
    );
  });

  it('sorts tied priority rules by ascending Unicode code-point order', () => {
    const rs = compileRuleset({
      version: 'V-TIE',
      default: { decision: 'APPROVE', reason: 'NONE' },
      rules: [
        {
          id: 'R-b',
          priority: 10,
          enabled: true,
          text: 'If the amount is 100 or more, then hold it as card testing, and keep checking the rest.'
        },
        {
          id: 'R-A',
          priority: 10,
          enabled: true,
          text: 'If the amount is 100 or more, then hold it as mule activity, and keep checking the rest.'
        },
        {
          id: 'R-disabled',
          priority: 1,
          enabled: false,
          text: 'If the amount is 1 or more, then decline it as card testing, and don\'t check any further rules.'
        }
      ]
    });
    assert.deepEqual(
      rs.enabledSorted.map((r) => r.id),
      ['R-A', 'R-b']
    );
  });
});
