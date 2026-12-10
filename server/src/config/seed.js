const night0Data = require('./night0.seed.json');
const { compileRuleset } = require('../services/ruleCompiler');
const { cloneJson } = require('../utils/canonical');

async function seedInitialData(db) {
  const now = new Date().toISOString();

  // Seed Night 0 scenario (P-03)
  const scenarios = db.getCollection('scenarios');
  if (!scenarios.some((s) => s.id === 'night-0-p03')) {
    scenarios.push({
      id: 'night-0-p03',
      name: 'Night 0 Practice (P-03)',
      night: night0Data.night,
      path: night0Data.path,
      description: 'Official Byte City Night Watch Night 0 reference scenario with out-of-order wave [4, 3] and mid-night rules update.',
      waves: cloneJson(night0Data.waves),
      saved_reference: night0Data.saved_reference,
      saved_if_answered: night0Data.saved_if_answered,
      night_taka: night0Data.night_taka,
      deliveries: cloneJson(night0Data.deliveries),
      isBuiltin: true,
      lastRunResult: null,
      createdAt: now,
      updatedAt: now
    });
  }

  // Seed default rulesets (Night 0 R-1, Night 0 R-2, and a Multi-Threat Desk Ruleset)
  const rulesets = db.getCollection('rulesets');
  const starterRulesets = [
    {
      id: 'rs-night0-r1',
      name: 'Night 0 Initial Ruleset (R-1)',
      description: 'Opening ruleset from Night 0 SESSION_START targeting SIM-swap + new-payee account takeovers.',
      tags: ['night-0', 'account-takeover'],
      version: 'R-1',
      default: { decision: 'APPROVE', reason: 'NONE' },
      rules: [
        {
          id: 'R-ATO-02',
          priority: 10,
          enabled: true,
          text: "If the customer's SIM was swapped 60 minutes ago or less, and it's a transfer to a payee they have never paid before, and on top of both of those either the amount is 50000 Taka or more or the account has already sent 1 or more outgoing payments (transfers, MFS cash-outs, card payments or bill payments) in the 10 minutes before this one, then decline it as an account takeover, freeze the account, and don't check any further rules."
        }
      ]
    },
    {
      id: 'rs-night0-r2',
      name: 'Night 0 Updated Ruleset (R-2)',
      description: 'Mid-night ruleset from Night 0 RULES_UPDATE adding failed-login + SIM-swap hold rule.',
      tags: ['night-0', 'account-takeover'],
      version: 'R-2',
      default: { decision: 'APPROVE', reason: 'NONE' },
      rules: [
        {
          id: 'R-ATO-02',
          priority: 10,
          enabled: true,
          text: "Decline it as an account takeover and freeze the account when three things come together: the customer's latest SIM swap was 60 minutes ago or less, it's a transfer to a payee this customer has never paid before, and either the amount is at least 50000 Taka or this account already made at least 1 outgoing payment (a transfer, MFS cash-out, card payment or bill payment) in the 10 minutes before this one. Once that matches, don't check any further rules."
        },
        {
          id: 'R-ATO-03',
          priority: 20,
          enabled: true,
          text: 'If the customer has failed to log in 2 or more times in the 45 minutes before this event, and their SIM was swapped 60 minutes ago or less, hold it for the analysts as an account takeover, and keep checking the rest.'
        }
      ]
    },
    {
      id: 'rs-bytecity-shield',
      name: 'Byte City Multi-Vector Shield',
      description: 'Starter ruleset covering confirmed-fraud payees, card testing bursts, mule fan-in, and elderly social engineering scams.',
      tags: ['template', 'multi-fraud'],
      version: 'R-SHIELD-1',
      default: { decision: 'APPROVE', reason: 'NONE' },
      rules: [
        {
          id: 'R-MULE-01',
          priority: 10,
          enabled: true,
          text: "If the payee has been confirmed as a fraudster, then decline it as mule activity, freeze the account, and don't check any further rules."
        },
        {
          id: 'R-CARD-01',
          priority: 20,
          enabled: true,
          text: 'If the number of earlier card payments of the same card whose event.amount is at most 100 in the 10 minutes before this event is 3 or more, and the amount is 5000 Taka or more, then decline it as card testing, freeze the account, and don\'t check any further rules.'
        },
        {
          id: 'R-SCAM-01',
          priority: 30,
          enabled: true,
          text: 'If both the customer is elderly and the memo contains any of these, ignoring case: "prize", "lottery", "urgent", "police", then hold it for the analysts as a social engineering scam, and keep checking the rest.'
        }
      ]
    }
  ];

  for (const rs of starterRulesets) {
    if (!rulesets.some((existing) => existing.id === rs.id)) {
      let compiledPreview = null;
      let compilationError = null;
      try {
        compiledPreview = compileRuleset({
          version: rs.version,
          default: rs.default,
          rules: rs.rules
        });
      } catch (err) {
        compilationError = err.message;
      }
      rulesets.push({
        ...rs,
        compiledPreview,
        compilationError,
        createdAt: now,
        updatedAt: now
      });
    }
  }
}

module.exports = { seedInitialData };
