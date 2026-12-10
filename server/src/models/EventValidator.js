const {
  EVENT_TYPES,
  VALID_RAILS,
  VALID_SEGMENTS,
  VALID_AGE_BANDS,
  VALID_ENTRY_MODES,
  VALID_VERDICTS,
  VALID_DECISIONS,
  VALID_REASONS,
  MONEY_TYPES
} = require('../services/keywordCatalog');
const { parseTimestamp, parseDateDayIndex } = require('../utils/time');

const EVENT_TYPE_SET = new Set(EVENT_TYPES);

function isPlainObject(val) {
  return val !== null && typeof val === 'object' && !Array.isArray(val);
}

function isNonEmptyString(val) {
  return typeof val === 'string' && val.length > 0;
}

function isWholeInt(val) {
  return typeof val === 'number' && Number.isFinite(val) && Math.floor(val) === val;
}

function makeErr(error) {
  return { valid: false, status: 400, error };
}

function checkRequiredField(obj, key) {
  if (!Object.prototype.hasOwnProperty.call(obj, key) || obj[key] === null || obj[key] === undefined) {
    return makeErr('MISSING_FIELD');
  }
  return null;
}

function validateCustomerBlock(customer) {
  if (!isPlainObject(customer)) {
    return customer === undefined || customer === null ? makeErr('MISSING_FIELD') : makeErr('INVALID_FIELD');
  }

  const requiredKeys = [
    'id',
    'segment',
    'age_band',
    'account_age_days',
    'last_active_days',
    'avg_monthly_out',
    'home_geo'
  ];
  for (const k of requiredKeys) {
    const miss = checkRequiredField(customer, k);
    if (miss) return miss;
  }

  if (!isNonEmptyString(customer.id)) return makeErr('INVALID_FIELD');
  if (!VALID_SEGMENTS.has(customer.segment)) return makeErr('INVALID_FIELD');
  if (!VALID_AGE_BANDS.has(customer.age_band)) return makeErr('INVALID_FIELD');
  if (!isWholeInt(customer.account_age_days) || customer.account_age_days < 0) return makeErr('INVALID_FIELD');
  if (!isWholeInt(customer.last_active_days) || customer.last_active_days < 0) return makeErr('INVALID_FIELD');
  if (!isWholeInt(customer.avg_monthly_out) || customer.avg_monthly_out < 0) return makeErr('INVALID_FIELD');
  if (!isNonEmptyString(customer.home_geo)) return makeErr('INVALID_FIELD');

  return null;
}

function validateRulesetShape(ruleset) {
  if (!isPlainObject(ruleset)) {
    return ruleset === undefined || ruleset === null ? makeErr('MISSING_FIELD') : makeErr('INVALID_FIELD');
  }
  for (const k of ['version', 'default', 'rules']) {
    const miss = checkRequiredField(ruleset, k);
    if (miss) return miss;
  }
  if (!isNonEmptyString(ruleset.version)) return makeErr('INVALID_FIELD');
  if (!isPlainObject(ruleset.default)) return makeErr('INVALID_FIELD');
  if (!VALID_DECISIONS.has(ruleset.default.decision)) return makeErr('INVALID_FIELD');
  if (!VALID_REASONS.has(ruleset.default.reason)) return makeErr('INVALID_FIELD');
  if (!Array.isArray(ruleset.rules)) return makeErr('INVALID_FIELD');

  for (const rule of ruleset.rules) {
    if (!isPlainObject(rule)) return makeErr('INVALID_FIELD');
    for (const rk of ['id', 'priority', 'enabled', 'text']) {
      const miss = checkRequiredField(rule, rk);
      if (miss) return miss;
    }
    if (!isNonEmptyString(rule.id)) return makeErr('INVALID_FIELD');
    if (!isWholeInt(rule.priority)) return makeErr('INVALID_FIELD');
    if (typeof rule.enabled !== 'boolean') return makeErr('INVALID_FIELD');
    if (typeof rule.text !== 'string') return makeErr('INVALID_FIELD');
  }
  return null;
}

/**
 * Strictly validate an incoming /decide event payload per Problem Statement §7 and §8.4.
 * Note: session existence and account membership checks can be passed via `getSession(sessionId)`.
 */
function validateEventPayload(event, getSession) {
  if (!isPlainObject(event)) {
    return makeErr('MALFORMED_JSON');
  }

  // Envelope checks (§7.2)
  for (const key of ['session_id', 'seq', 'type', 'ts', 'received_at']) {
    const miss = checkRequiredField(event, key);
    if (miss) return miss;
  }

  if (!isNonEmptyString(event.session_id)) return makeErr('INVALID_FIELD');
  if (!isWholeInt(event.seq) || event.seq < 1) return makeErr('INVALID_FIELD');
  if (typeof event.type !== 'string') return makeErr('INVALID_FIELD');
  if (!EVENT_TYPE_SET.has(event.type)) return makeErr('UNKNOWN_TYPE');
  if (parseTimestamp(event.ts) === null) return makeErr('INVALID_FIELD');
  if (parseTimestamp(event.received_at) === null) return makeErr('INVALID_FIELD');

  let session = null;
  if (event.type !== 'SESSION_START') {
    session = typeof getSession === 'function' ? getSession(event.session_id) : null;
    if (!session) {
      return makeErr('UNKNOWN_SESSION');
    }
  }

  // Type-specific validation (§7.3–7.7)
  switch (event.type) {
    case 'SESSION_START': {
      const missCfg = checkRequiredField(event, 'config');
      if (missCfg) return missCfg;
      if (!isPlainObject(event.config)) return makeErr('INVALID_FIELD');
      const cfg = event.config;
      for (const k of ['night_start', 'night_end', 'hold_capacity_per_hour', 'gap_timeout_ms', 'accounts', 'rules']) {
        const miss = checkRequiredField(cfg, k);
        if (miss) return miss;
      }
      if (parseTimestamp(cfg.night_start) === null) return makeErr('INVALID_FIELD');
      if (parseTimestamp(cfg.night_end) === null) return makeErr('INVALID_FIELD');
      if (!isWholeInt(cfg.hold_capacity_per_hour) || cfg.hold_capacity_per_hour < 0) return makeErr('INVALID_FIELD');
      if (!isWholeInt(cfg.gap_timeout_ms) || cfg.gap_timeout_ms < 0) return makeErr('INVALID_FIELD');
      if (!Array.isArray(cfg.accounts)) return makeErr('INVALID_FIELD');
      for (const acct of cfg.accounts) {
        if (!isPlainObject(acct)) return makeErr('INVALID_FIELD');
        for (const ak of ['account_id', 'customer_id', 'balance']) {
          const miss = checkRequiredField(acct, ak);
          if (miss) return miss;
        }
        if (!isNonEmptyString(acct.account_id) || !isNonEmptyString(acct.customer_id)) {
          return makeErr('INVALID_FIELD');
        }
        if (!isWholeInt(acct.balance) || acct.balance < 0) return makeErr('INVALID_FIELD');
      }
      const rulesErr = validateRulesetShape(cfg.rules);
      if (rulesErr) return rulesErr;
      break;
    }

    case 'SESSION_END':
      break;

    case 'RULES_UPDATE': {
      const missRules = checkRequiredField(event, 'rules');
      if (missRules) return missRules;
      const rulesErr = validateRulesetShape(event.rules);
      if (rulesErr) return rulesErr;
      break;
    }

    case 'ANALYST_VERDICT': {
      for (const k of ['ref_seq', 'verdict']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isWholeInt(event.ref_seq) || event.ref_seq < 1) return makeErr('INVALID_FIELD');
      if (!VALID_VERDICTS.has(event.verdict)) return makeErr('INVALID_FIELD');
      break;
    }

    case 'SIM_SWAP': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      break;
    }

    case 'LOGIN': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['device_id', 'geo', 'success']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.device_id) || !isNonEmptyString(event.geo)) return makeErr('INVALID_FIELD');
      if (typeof event.success !== 'boolean') return makeErr('INVALID_FIELD');
      break;
    }

    case 'DEVICE_CHANGE': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['old_device_id', 'new_device_id']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.old_device_id) || !isNonEmptyString(event.new_device_id)) {
        return makeErr('INVALID_FIELD');
      }
      break;
    }

    case 'PASSWORD_RESET': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['device_id', 'method']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.device_id) || !isNonEmptyString(event.method)) return makeErr('INVALID_FIELD');
      break;
    }

    case 'BENEFICIARY_ADD': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      const missBen = checkRequiredField(event, 'beneficiary');
      if (missBen) return missBen;
      if (!isPlainObject(event.beneficiary)) return makeErr('INVALID_FIELD');
      for (const bk of ['account_id', 'bank', 'name']) {
        const miss = checkRequiredField(event.beneficiary, bk);
        if (miss) return miss;
        if (!isNonEmptyString(event.beneficiary[bk])) return makeErr('INVALID_FIELD');
      }
      break;
    }

    case 'BILL_PAY': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'biller_category']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.biller_category)) {
        return makeErr('INVALID_FIELD');
      }
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      break;
    }

    case 'CARD_TXN': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'card_id', 'merchant', 'entry_mode']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.card_id)) return makeErr('INVALID_FIELD');
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      if (!VALID_ENTRY_MODES.has(event.entry_mode)) return makeErr('INVALID_FIELD');
      if (!isPlainObject(event.merchant)) return makeErr('INVALID_FIELD');
      for (const mk of ['id', 'category', 'country']) {
        const miss = checkRequiredField(event.merchant, mk);
        if (miss) return miss;
        if (!isNonEmptyString(event.merchant[mk])) return makeErr('INVALID_FIELD');
      }
      break;
    }

    case 'MFS_CASHOUT': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'agent_id', 'geo']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.agent_id) || !isNonEmptyString(event.geo)) {
        return makeErr('INVALID_FIELD');
      }
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      if (event.memo !== undefined && event.memo !== null && typeof event.memo !== 'string') {
        return makeErr('INVALID_FIELD');
      }
      break;
    }

    case 'REMITTANCE_IN': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'source_country']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.source_country)) {
        return makeErr('INVALID_FIELD');
      }
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      break;
    }

    case 'SALARY_CREDIT': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'source']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.source)) return makeErr('INVALID_FIELD');
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      break;
    }

    case 'TRANSFER': {
      const cErr = validateCustomerBlock(event.customer);
      if (cErr) return cErr;
      for (const k of ['account_id', 'amount', 'rail', 'device_id', 'geo', 'counterparty']) {
        const miss = checkRequiredField(event, k);
        if (miss) return miss;
      }
      if (!isNonEmptyString(event.account_id) || !isNonEmptyString(event.device_id) || !isNonEmptyString(event.geo)) {
        return makeErr('INVALID_FIELD');
      }
      if (!isWholeInt(event.amount) || event.amount <= 0) return makeErr('INVALID_FIELD');
      if (!VALID_RAILS.has(event.rail)) return makeErr('INVALID_FIELD');
      if (!isPlainObject(event.counterparty)) return makeErr('INVALID_FIELD');
      for (const ck of ['account_id', 'bank', 'name']) {
        const miss = checkRequiredField(event.counterparty, ck);
        if (miss) return miss;
        if (!isNonEmptyString(event.counterparty[ck])) return makeErr('INVALID_FIELD');
      }
      // §7.6: first_seen key itself is required, value may be date string or null
      if (!Object.prototype.hasOwnProperty.call(event.counterparty, 'first_seen')) {
        return makeErr('MISSING_FIELD');
      }
      if (event.counterparty.first_seen !== null) {
        if (parseDateDayIndex(event.counterparty.first_seen) === null) {
          return makeErr('INVALID_FIELD');
        }
      }
      if (event.memo !== undefined && event.memo !== null && typeof event.memo !== 'string') {
        return makeErr('INVALID_FIELD');
      }
      break;
    }

    default:
      return makeErr('UNKNOWN_TYPE');
  }

  // UNKNOWN_ACCOUNT check (§8.4)
  if (session && MONEY_TYPES.has(event.type)) {
    if (!session.accounts.has(event.account_id)) {
      return makeErr('UNKNOWN_ACCOUNT');
    }
    if (event.type === 'TRANSFER' && event.rail === 'INTERNAL') {
      if (!session.accounts.has(event.counterparty.account_id)) {
        return makeErr('UNKNOWN_ACCOUNT');
      }
    }
  }

  return { valid: true };
}

module.exports = {
  validateEventPayload,
  validateRulesetShape
};
