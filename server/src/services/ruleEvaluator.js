const { nfcLower } = require('../utils/canonical');

function isNumericValue(val) {
  return (typeof val === 'number' && Number.isFinite(val)) || typeof val === 'bigint';
}

function compareNumbers(a, b) {
  const ba = typeof a === 'bigint' ? a : BigInt(Math.trunc(a));
  const bb = typeof b === 'bigint' ? b : BigInt(Math.trunc(b));
  if (ba < bb) return -1;
  if (ba > bb) return 1;
  return 0;
}

function strictScalarEquals(a, b) {
  if (isNumericValue(a) && isNumericValue(b)) {
    return compareNumbers(a, b) === 0;
  }
  return typeof a === typeof b && a === b;
}

function isValidScalarType(val) {
  return typeof val === 'string' || typeof val === 'boolean' || isNumericValue(val);
}

/**
 * Evaluate a single leaf condition per Rule Language §1.4 (strict types & missing handling).
 */
function evaluateLeaf(leaf, resolveFact) {
  const factVal = resolveFact(leaf.fact);
  const op = leaf.op;
  const target = leaf.value;

  if (op === 'is_missing') {
    return factVal === null || factVal === undefined;
  }

  // Missing or null fact is always false for every operator except is_missing (including neq and not_in!)
  if (factVal === null || factVal === undefined) {
    return false;
  }

  switch (op) {
    case 'eq': {
      if (!isValidScalarType(factVal) || !isValidScalarType(target)) return false;
      return strictScalarEquals(factVal, target);
    }
    case 'neq': {
      // §1.4: "For every operator except is_missing, the leaf is false if the fact is missing, null, or of a type the operator or value does not accept. This includes neq and not_in."
      if (!isValidScalarType(factVal) || !isValidScalarType(target)) return false;
      if (isNumericValue(factVal) && isNumericValue(target)) {
        return compareNumbers(factVal, target) !== 0;
      }
      if (typeof factVal !== typeof target) return false;
      return factVal !== target;
    }
    case 'gt':
    case 'gte':
    case 'lt':
    case 'lte': {
      if (!isNumericValue(factVal) || !isNumericValue(target)) return false;
      const cmp = compareNumbers(factVal, target);
      if (op === 'gt') return cmp > 0;
      if (op === 'gte') return cmp >= 0;
      if (op === 'lt') return cmp < 0;
      return cmp <= 0;
    }
    case 'in': {
      if (!Array.isArray(target) || !isValidScalarType(factVal)) return false;
      return target.some((el) => isValidScalarType(el) && strictScalarEquals(factVal, el));
    }
    case 'not_in': {
      if (!Array.isArray(target) || !isValidScalarType(factVal)) return false;
      return !target.some((el) => isValidScalarType(el) && strictScalarEquals(factVal, el));
    }
    case 'contains_any': {
      if (typeof factVal !== 'string' || !Array.isArray(target)) return false;
      const hay = nfcLower(factVal);
      for (const item of target) {
        if (typeof item !== 'string') continue;
        if (hay.includes(nfcLower(item))) return true;
      }
      return false;
    }
    default:
      return false;
  }
}

/**
 * Evaluate a compiled condition tree (§1.3).
 */
function evaluateCondition(condition, resolveFact) {
  if (!condition || typeof condition !== 'object') return false;
  if (Array.isArray(condition.all)) {
    return condition.all.every((c) => evaluateCondition(c, resolveFact));
  }
  if (Array.isArray(condition.any)) {
    return condition.any.some((c) => evaluateCondition(c, resolveFact));
  }
  if (Object.prototype.hasOwnProperty.call(condition, 'not')) {
    return !evaluateCondition(condition.not, resolveFact);
  }
  return evaluateLeaf(condition, resolveFact);
}

const DECISION_SEVERITY = {
  APPROVE: 1,
  HOLD: 2,
  DECLINE: 3
};

/**
 * Evaluate compiled enabled ruleset against computed facts (§1.2, §10.2 step 4).
 */
function evaluateRuleset(compiledRuleset, resolveFact) {
  const matchedRules = [];
  const matchedDetails = [];
  const enabledSorted = compiledRuleset.enabledSorted || [];

  for (const rule of enabledSorted) {
    if (evaluateCondition(rule.when, resolveFact)) {
      matchedRules.push(rule.id);
      matchedDetails.push(rule);
      if (rule.stop) break;
    }
  }

  if (matchedDetails.length === 0) {
    const def = compiledRuleset.default || { decision: 'APPROVE', reason: 'NONE' };
    return {
      decision: def.decision,
      reason_codes: [def.reason || 'NONE'],
      matched_rules: [],
      shouldFreeze: false
    };
  }

  // Aggregate decision by severity (DECLINE > HOLD > APPROVE)
  let bestDecision = matchedDetails[0].then.decision;
  for (const m of matchedDetails) {
    if (DECISION_SEVERITY[m.then.decision] > DECISION_SEVERITY[bestDecision]) {
      bestDecision = m.then.decision;
    }
  }

  // Aggregate unique reason codes in evaluation order, omitting NONE unless nothing else
  const reasonSet = [];
  for (const m of matchedDetails) {
    const r = m.then.reason;
    if (r && r !== 'NONE' && !reasonSet.includes(r)) {
      reasonSet.push(r);
    }
  }
  const reason_codes = reasonSet.length > 0 ? reasonSet : ['NONE'];

  const shouldFreeze =
    bestDecision === 'DECLINE' &&
    matchedDetails.some((m) => m.then.decision === 'DECLINE' && Boolean(m.then.freeze));

  return {
    decision: bestDecision,
    reason_codes,
    matched_rules: matchedRules,
    shouldFreeze
  };
}

module.exports = {
  evaluateLeaf,
  evaluateCondition,
  evaluateRuleset
};
