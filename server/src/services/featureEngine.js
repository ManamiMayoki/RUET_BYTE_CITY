const {
  BUILTIN_FACT_SET,
  FEATURE_SET,
  MONEY_OUT_TYPES
} = require('./keywordCatalog');
const { parseTimestamp, parseDateDayIndex } = require('../utils/time');

const MS_PER_MIN = 60 * 1000;

/**
 * Safely read a dotted path (e.g. "event.customer.segment" -> event.customer.segment).
 * Missing or null returns null. Empty string "" is present.
 */
function readEventField(event, factName) {
  if (!factName.startsWith('event.')) return null;
  const parts = factName.slice('event.'.length).split('.');
  let cur = event;
  for (const part of parts) {
    if (cur === null || cur === undefined || typeof cur !== 'object' || Array.isArray(cur)) {
      return null;
    }
    if (!Object.prototype.hasOwnProperty.call(cur, part)) {
      return null;
    }
    cur = cur[part];
  }
  return cur === undefined ? null : cur;
}

/**
 * Collect all unique facts/features referenced in enabled rules of a compiled ruleset.
 */
function extractReferencedFacts(enabledCompiledRules) {
  const builtinAndFeatures = new Set();
  const allLeafFacts = new Set();

  function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node.all)) {
      node.all.forEach(walk);
    } else if (Array.isArray(node.any)) {
      node.any.forEach(walk);
    } else if (node.not) {
      walk(node.not);
    } else if (typeof node.fact === 'string') {
      allLeafFacts.add(node.fact);
      if (BUILTIN_FACT_SET.has(node.fact) || FEATURE_SET.has(node.fact)) {
        builtinAndFeatures.add(node.fact);
      }
    }
  }

  for (const rule of enabledCompiledRules) {
    if (rule.enabled !== false) {
      walk(rule.when);
    }
  }

  return {
    builtinAndFeatures: Array.from(builtinAndFeatures),
    allLeafFacts: Array.from(allLeafFacts)
  };
}

function getField(obj, pathParts) {
  let cur = obj;
  for (const p of pathParts) {
    if (cur === null || cur === undefined || typeof cur !== 'object') return null;
    cur = cur[p];
  }
  return cur === undefined ? null : cur;
}

function toBigIntIfSafe(n) {
  if (typeof n === 'bigint') return n;
  if (typeof n === 'number' && Number.isInteger(n)) return BigInt(n);
  return null;
}

function bigIntToJsonNumber(b) {
  if (b <= BigInt(Number.MAX_SAFE_INTEGER) && b >= BigInt(Number.MIN_SAFE_INTEGER)) {
    return Number(b);
  }
  return b;
}

/**
 * Compute a single Built-in Fact (§1.5, §2). Returns null when missing/inapplicable.
 */
function computeBuiltinFact(factName, event, sessionState, tsMeta) {
  const isMoneyOut = MONEY_OUT_TYPES.has(event.type);

  switch (factName) {
    case 'account.balance': {
      if (!isMoneyOut || !event.account_id) return null;
      const acct = sessionState.accounts.get(event.account_id);
      return acct ? acct.balance : null;
    }
    case 'txn.hour': {
      if (!isMoneyOut) return null;
      return tsMeta.dhakaHour;
    }
    case 'txn.geo_is_home': {
      if (!isMoneyOut) return null;
      if (typeof event.geo !== 'string' || !event.customer || typeof event.customer.home_geo !== 'string') {
        return null;
      }
      return event.geo === event.customer.home_geo;
    }
    case 'txn.amount_pct_of_monthly_avg': {
      if (!isMoneyOut || typeof event.amount !== 'number' || !event.customer) return null;
      const avg = event.customer.avg_monthly_out;
      if (typeof avg !== 'number') return null;
      const denom = avg > 1 ? BigInt(avg) : 1n;
      const val = (BigInt(event.amount) * 100n) / denom;
      return bigIntToJsonNumber(val);
    }
    case 'counterparty.is_new': {
      if (event.type !== 'TRANSFER' || !event.counterparty) return null;
      return event.counterparty.first_seen === null;
    }
    case 'counterparty.first_seen_days': {
      if (event.type !== 'TRANSFER' || !event.counterparty || event.counterparty.first_seen === null) {
        return null;
      }
      const firstSeenIdx = parseDateDayIndex(event.counterparty.first_seen);
      if (firstSeenIdx === null) return null;
      return tsMeta.dhakaDayIndex - firstSeenIdx;
    }
    case 'counterparty.confirmed_fraud': {
      if (event.type !== 'TRANSFER' || !event.counterparty) return null;
      return sessionState.confirmedFraudPayees.has(event.counterparty.account_id);
    }
    case 'counterparty.mins_since_beneficiary_add': {
      if (event.type !== 'TRANSFER' || !event.customer || !event.counterparty) return null;
      const custId = event.customer.id;
      const payeeId = event.counterparty.account_id;
      const history = sessionState.history;
      for (let i = history.length - 1; i >= 0; i--) {
        const prev = history[i];
        if (
          prev.type === 'BENEFICIARY_ADD' &&
          prev.customer &&
          prev.customer.id === custId &&
          prev.beneficiary &&
          prev.beneficiary.account_id === payeeId
        ) {
          return Math.floor((tsMeta.epochMs - prev._epochMs) / MS_PER_MIN);
        }
      }
      return null;
    }
    default:
      return null;
  }
}

const FEATURE_SPECS = {
  'f.agents_90m': {
    kind: 'distinct',
    targetField: ['agent_id'],
    types: new Set(['MFS_CASHOUT']),
    keyPath: ['account_id'],
    windowMins: 90,
    includeCurrent: true
  },
  'f.bills_20m': {
    kind: 'count',
    types: new Set(['BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 20,
    includeCurrent: false
  },
  'f.card_30m': {
    kind: 'count',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 30,
    includeCurrent: false
  },
  'f.card_cnt_5m': {
    kind: 'count',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 5,
    includeCurrent: false
  },
  'f.card_count_10m': {
    kind: 'count',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 10,
    includeCurrent: false
  },
  'f.card_max_120m': {
    kind: 'max',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 120,
    includeCurrent: true
  },
  'f.card_max_30m': {
    kind: 'max',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 30,
    includeCurrent: false
  },
  'f.card_txn_15m': {
    kind: 'count',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 15,
    includeCurrent: false
  },
  'f.cash_count_60m': {
    kind: 'count',
    types: new Set(['MFS_CASHOUT']),
    keyPath: ['customer', 'id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.cash_max_45m': {
    kind: 'max',
    types: new Set(['MFS_CASHOUT']),
    keyPath: ['account_id'],
    windowMins: 45,
    includeCurrent: false
  },
  'f.cashouts_10m': {
    kind: 'count',
    types: new Set(['MFS_CASHOUT']),
    keyPath: ['account_id'],
    windowMins: 10,
    includeCurrent: false
  },
  'f.cp_senders_30m': {
    kind: 'distinct',
    targetField: ['account_id'],
    types: new Set(['TRANSFER']),
    keyPath: ['counterparty', 'account_id'],
    windowMins: 30,
    includeCurrent: true
  },
  'f.cust_amt_60m': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.dev_big_60m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT']),
    keyPath: ['device_id'],
    windowMins: 60,
    includeCurrent: false,
    filter: (e) => typeof e.amount === 'number' && e.amount >= 10000
  },
  'f.dev_fail_30m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['device_id'],
    windowMins: 30,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.dev_people_60m': {
    kind: 'distinct',
    targetField: ['customer', 'id'],
    types: new Set(['LOGIN', 'TRANSFER']),
    keyPath: ['device_id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.devices_60m': {
    kind: 'distinct',
    targetField: ['device_id'],
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.failed_25m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 25,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.failed_logins_20m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 20,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.failed_logins_30m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 30,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.failed_logins_45m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 45,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.failed_logins_60m': {
    kind: 'count',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    windowMins: 60,
    includeCurrent: false,
    filter: (e) => e.success === false
  },
  'f.last_memo': {
    kind: 'latest_field',
    types: new Set(['TRANSFER']),
    keyPath: ['account_id'],
    targetField: ['memo']
  },
  'f.last_out_memo': {
    kind: 'latest_field',
    types: new Set(['TRANSFER', 'MFS_CASHOUT']),
    keyPath: ['account_id'],
    targetField: ['memo']
  },
  'f.last_reset_method': {
    kind: 'latest_field',
    types: new Set(['PASSWORD_RESET']),
    keyPath: ['customer', 'id'],
    targetField: ['method']
  },
  'f.mins_since_device_change': {
    kind: 'mins_since',
    types: new Set(['DEVICE_CHANGE']),
    keyPath: ['customer', 'id']
  },
  'f.mins_since_fail': {
    kind: 'mins_since',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    filter: (e) => e.success === false
  },
  'f.mins_since_login': {
    kind: 'mins_since',
    types: new Set(['LOGIN']),
    keyPath: ['customer', 'id'],
    filter: (e) => e.success === true
  },
  'f.mins_since_out': {
    kind: 'mins_since',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id']
  },
  'f.mins_since_reset': {
    kind: 'mins_since',
    types: new Set(['PASSWORD_RESET']),
    keyPath: ['customer', 'id']
  },
  'f.mins_since_sim_swap': {
    kind: 'mins_since',
    types: new Set(['SIM_SWAP']),
    keyPath: ['customer', 'id']
  },
  'f.new_device': {
    kind: 'latest_field',
    types: new Set(['DEVICE_CHANGE']),
    keyPath: ['customer', 'id'],
    targetField: ['new_device_id']
  },
  'f.out_cnt_60m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.out_count_10m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 10,
    includeCurrent: false
  },
  'f.out_count_15m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 15,
    includeCurrent: false
  },
  'f.out_count_20m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 20,
    includeCurrent: false
  },
  'f.out_count_25m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 25,
    includeCurrent: false
  },
  'f.out_count_30m': {
    kind: 'count',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 30,
    includeCurrent: false
  },
  'f.out_new_sum_90m': {
    kind: 'sum',
    types: new Set(['TRANSFER']),
    keyPath: ['account_id'],
    windowMins: 90,
    includeCurrent: false,
    filter: (e) => !e.counterparty || e.counterparty.first_seen === null || e.counterparty.first_seen === undefined
  },
  'f.out_sum_30m_inc': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 30,
    includeCurrent: true
  },
  'f.out_sum_15m': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 15,
    includeCurrent: false
  },
  'f.out_sum_30m': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 30,
    includeCurrent: false
  },
  'f.out_sum_60m': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.out_sum_90m': {
    kind: 'sum',
    types: new Set(['TRANSFER', 'MFS_CASHOUT', 'CARD_TXN', 'BILL_PAY']),
    keyPath: ['account_id'],
    windowMins: 90,
    includeCurrent: false
  },
  'f.payers_60m': {
    kind: 'distinct',
    targetField: ['account_id'],
    types: new Set(['TRANSFER']),
    keyPath: ['counterparty', 'account_id'],
    windowMins: 60,
    includeCurrent: false
  },
  'f.senders_15m': {
    kind: 'distinct',
    targetField: ['account_id'],
    types: new Set(['TRANSFER']),
    keyPath: ['counterparty', 'account_id'],
    windowMins: 15,
    includeCurrent: true
  },
  'f.senders_to_cp_60m': {
    kind: 'distinct',
    targetField: ['account_id'],
    types: new Set(['TRANSFER']),
    keyPath: ['counterparty', 'account_id'],
    windowMins: 60,
    includeCurrent: true
  },
  'f.small_card_10m': {
    kind: 'count',
    types: new Set(['CARD_TXN']),
    keyPath: ['card_id'],
    windowMins: 10,
    includeCurrent: false,
    filter: (e) => typeof e.amount === 'number' && e.amount <= 100
  },
  'f.tr_max_60m': {
    kind: 'max',
    types: new Set(['TRANSFER']),
    keyPath: ['account_id'],
    windowMins: 60,
    includeCurrent: false
  }
};

/**
 * Compute a single feature (§1.6, §2) over session history.
 */
function computeFeature(featureName, event, sessionState, tsMeta) {
  const spec = FEATURE_SPECS[featureName];
  if (!spec) return null;

  const currentKey = getField(event, spec.keyPath);
  // §1.6 item 3: "If the current event has no value there, the feature is missing."
  if (currentKey === null || currentKey === undefined) {
    return null;
  }

  const history = sessionState.history;

  if (spec.kind === 'mins_since') {
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (!spec.types.has(prev.type)) continue;
      if (spec.filter && !spec.filter(prev)) continue;
      const prevKey = getField(prev, spec.keyPath);
      if (prevKey !== currentKey) continue;
      return Math.floor((tsMeta.epochMs - prev._epochMs) / MS_PER_MIN);
    }
    return null;
  }

  if (spec.kind === 'latest_field') {
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (!spec.types.has(prev.type)) continue;
      const prevKey = getField(prev, spec.keyPath);
      if (prevKey !== currentKey) continue;
      const val = getField(prev, spec.targetField);
      return val === undefined ? null : val;
    }
    return null;
  }

  const windowStart = tsMeta.epochMs - spec.windowMins * MS_PER_MIN;
  const windowEnd = tsMeta.epochMs;

  const matchesEvent = (candidate, candidateEpochMs) => {
    if (!spec.types.has(candidate.type)) return false;
    if (candidateEpochMs < windowStart || candidateEpochMs > windowEnd) return false;
    const candidateKey = getField(candidate, spec.keyPath);
    if (candidateKey === null || candidateKey === undefined || candidateKey !== currentKey) return false;
    if (spec.filter && !spec.filter(candidate)) return false;
    return true;
  };

  if (spec.kind === 'count') {
    let count = 0;
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (prev._epochMs < windowStart) break;
      if (matchesEvent(prev, prev._epochMs)) count++;
    }
    if (spec.includeCurrent && matchesEvent(event, tsMeta.epochMs)) {
      count++;
    }
    return count;
  }

  if (spec.kind === 'distinct') {
    const seen = new Set();
    const record = (ev) => {
      const val = getField(ev, spec.targetField);
      if (val !== null && val !== undefined) {
        seen.add(`${typeof val}:${String(val)}`);
      }
    };
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (prev._epochMs < windowStart) break;
      if (matchesEvent(prev, prev._epochMs)) record(prev);
    }
    if (spec.includeCurrent && matchesEvent(event, tsMeta.epochMs)) {
      record(event);
    }
    return seen.size;
  }

  if (spec.kind === 'sum') {
    let total = 0n;
    const addAmt = (ev) => {
      const b = toBigIntIfSafe(ev.amount);
      if (b !== null) total += b;
    };
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (prev._epochMs < windowStart) break;
      if (matchesEvent(prev, prev._epochMs)) addAmt(prev);
    }
    if (spec.includeCurrent && matchesEvent(event, tsMeta.epochMs)) {
      addAmt(event);
    }
    return bigIntToJsonNumber(total);
  }

  if (spec.kind === 'max') {
    let maxVal = null;
    const checkAmt = (ev) => {
      if (typeof ev.amount === 'number' && (maxVal === null || ev.amount > maxVal)) {
        maxVal = ev.amount;
      }
    };
    for (let i = history.length - 1; i >= 0; i--) {
      const prev = history[i];
      if (prev._epochMs < windowStart) break;
      if (matchesEvent(prev, prev._epochMs)) checkAmt(prev);
    }
    if (spec.includeCurrent && matchesEvent(event, tsMeta.epochMs)) {
      checkAmt(event);
    }
    return maxVal;
  }

  return null;
}

/**
 * Compute all referenced built-in facts and features for an event reaching step 4.
 * Returns { facts, resolveFact }.
 */
function computeFactsForEvent(event, sessionState, enabledCompiledRules) {
  const tsMeta = parseTimestamp(event.ts);
  const { builtinAndFeatures } = extractReferencedFacts(enabledCompiledRules);
  const facts = {};

  for (const name of builtinAndFeatures) {
    if (BUILTIN_FACT_SET.has(name)) {
      facts[name] = computeBuiltinFact(name, event, sessionState, tsMeta);
    } else if (FEATURE_SET.has(name)) {
      facts[name] = computeFeature(name, event, sessionState, tsMeta);
    }
  }

  function resolveFact(factName) {
    if (Object.prototype.hasOwnProperty.call(facts, factName)) {
      return facts[factName];
    }
    if (factName.startsWith('event.')) {
      return readEventField(event, factName);
    }
    if (BUILTIN_FACT_SET.has(factName)) {
      return computeBuiltinFact(factName, event, sessionState, tsMeta);
    }
    if (FEATURE_SET.has(factName)) {
      return computeFeature(factName, event, sessionState, tsMeta);
    }
    // Unknown keyword per §1.6 item 5 -> missing
    return null;
  }

  return { facts, resolveFact };
}

module.exports = {
  FEATURE_SPECS,
  readEventField,
  extractReferencedFacts,
  computeBuiltinFact,
  computeFeature,
  computeFactsForEvent
};
