const {
  EVENT_FIELD_SET,
  BUILTIN_FACT_SET,
  FEATURE_SET,
  VALID_DECISIONS,
  VALID_REASONS
} = require('./keywordCatalog');
const { compareCodePoints } = require('../utils/canonical');

class CompilationError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'CompilationError';
    this.status = 422;
    this.code = 'COMPILATION_FAILED';
    this.details = details;
  }
}

const NUMBER_WORDS = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10
};

const ENUM_SYNONYMS = {
  eventType: [
    [/\b(?:incoming\s+remittance|remittance\s+in(?:coming)?)\b/i, 'REMITTANCE_IN'],
    [/\bsalary\s+credit\b/i, 'SALARY_CREDIT'],
    [/\bmfs\s+cash[-\s]?out\b/i, 'MFS_CASHOUT'],
    [/\bcard\s+(?:payment|txn|transaction)\b/i, 'CARD_TXN'],
    [/\bbill\s+payment\b/i, 'BILL_PAY'],
    [/\bbeneficiary\s+add(?:ing)?\b/i, 'BENEFICIARY_ADD'],
    [/\bdevice\s+change\b/i, 'DEVICE_CHANGE'],
    [/\bpassword\s+reset\b/i, 'PASSWORD_RESET'],
    [/\bsim\s+swap\b/i, 'SIM_SWAP'],
    [/\banalyst\s+verdict\b/i, 'ANALYST_VERDICT'],
    [/\blog[\s-]?in\b/i, 'LOGIN'],
    [/\btransfer\b/i, 'TRANSFER']
  ],
  rail: [
    [/\bnpsb\b/i, 'NPSB'],
    [/\bbeftn\b/i, 'BEFTN'],
    [/\brtgs\b/i, 'RTGS'],
    [/\binternal\b/i, 'INTERNAL']
  ],
  segment: [
    [/\bexpat[\s_-]?family\b/i, 'EXPAT_FAMILY'],
    [/\bstudent\b/i, 'STUDENT'],
    [/\bsalaried\b/i, 'SALARIED'],
    [/\bbusiness\b/i, 'BUSINESS'],
    [/\belderly\b/i, 'ELDERLY'],
    [/\bgeneral\b/i, 'GENERAL']
  ],
  age_band: [
    [/\b18-25\b/, '18-25'],
    [/\b26-35\b/, '26-35'],
    [/\b36-45\b/, '36-45'],
    [/\b46-59\b/, '46-59'],
    [/\b60\+|(?:aged\s+)?60\s+(?:or\s+more|or\s+older|and\s+above|plus)\b/i, '60+']
  ],
  entry_mode: [
    [/\bonline\b/i, 'ONLINE'],
    [/\b(?:pos|point\s+of\s+sale)\b/i, 'POS']
  ],
  verdict: [
    [/\bfraud\b/i, 'FRAUD'],
    [/\blegit\b/i, 'LEGIT']
  ]
};

/**
 * Mask quoted string literals ("...") into __STR_k__ tokens.
 */
function maskQuotedStrings(text) {
  const strings = [];
  const masked = text.replace(/"((?:[^"\\]|\\.)*)"/g, (_, inner) => {
    const idx = strings.length;
    const unescaped = inner.replace(/\\"/g, '"').replace(/\\\\/g, '\\');
    strings.push(unescaped);
    return `__STR_${idx}__`;
  });
  return { masked, strings };
}

function unmaskStrings(text, strings) {
  return text.replace(/__STR_(\d+)__/g, (_, i) => `"${strings[Number(i)]}"`);
}

/**
 * Mask descriptive parentheticals that describe event sets or analyst notes
 * so internal commas/ors do not split boolean clauses.
 */
function maskDescriptorParens(text) {
  const descriptors = [];
  const masked = text.replace(/\(([^()]*)\)/g, (full, inner) => {
    const lower = inner.toLowerCase();
    const isDescriptor =
      lower.includes('transfers,') ||
      lower.includes('a transfer,') ||
      lower.includes('for the analysts') ||
      lower.includes('both ends') ||
      lower.includes('bill payment') ||
      lower.includes('cash-out') ||
      lower.includes('current event') ||
      lower.includes('this event counts') ||
      lower.includes('including this') ||
      lower.includes('excluding this') ||
      lower.includes('electricity') ||
      lower.includes('sms_otp') ||
      lower.includes('account_id') ||
      lower.includes('customer.id') ||
      lower.includes('first_seen') ||
      /^(?:transfer|mfs|card|bill|login)/i.test(lower.trim());

    if (!isDescriptor) {
      return full;
    }
    const idx = descriptors.length;
    descriptors.push(inner);
    return `__DESC_${idx}__`;
  });
  return { masked, descriptors };
}

function restoreDescriptors(text, descriptors) {
  return text.replace(/__DESC_(\d+)__/g, (_, i) => `(${descriptors[Number(i)]})`);
}

/**
 * Parse outcome components (decision, reason, freeze, stop) from rule text segments.
 */
function parseOutcomeParts(outcomeText) {
  const normalized = outcomeText.toLowerCase();

  let decision = null;
  if (/\bdecline\b/.test(normalized)) decision = 'DECLINE';
  else if (/\bhold\b/.test(normalized)) decision = 'HOLD';
  else if (/\bapprove\b/.test(normalized)) decision = 'APPROVE';

  let reason = null;
  if (/\baccount\s+takeover\b/.test(normalized)) reason = 'ACCOUNT_TAKEOVER';
  else if (/\bmule\s+activity\b/.test(normalized)) reason = 'MULE_ACTIVITY';
  else if (/\bsocial\s+engineering\s+scam\b/.test(normalized)) reason = 'SOCIAL_ENGINEERING_SCAM';
  else if (/\bcard\s+testing\b/.test(normalized)) reason = 'CARD_TESTING';
  else if (/\bdormant\s+reactivation\b/.test(normalized)) reason = 'DORMANT_REACTIVATION';
  else if (/\bno\s+fraud\s+reason\b/.test(normalized)) reason = 'NONE';

  const freeze = /\bfreeze\s+the\s+account\b/.test(normalized);

  let stop = null;
  if (/\b(?:don't|do\s+not)\s+check\s+(?:any\s+)?further\s+rules\b/.test(normalized)) {
    stop = true;
  } else if (/\bkeep\s+checking(?:\s+the\s+rest|\s+any\s+further\s+rules|\s+further\s+rules)?\b/.test(normalized)) {
    stop = false;
  }

  return { decision, reason, freeze, stop };
}

/**
 * Split full rule text into { conditionText, outcome }.
 * Supports condition-first ("If X, then Y.") and outcome-first ("Decline it ... when X. Once that matches, ...") forms.
 */
function splitConditionAndOutcome(maskedText) {
  const trimmed = maskedText.trim();

  // Extract trailing stop sentence if split across two sentences
  // e.g. "<HEAD>. Once that matches, don't check any further rules."
  let working = trimmed;
  let stopTail = '';

  const tailMatch = working.match(
    /(?:^|[.,;])\s*(?:(?:once|when)\s+that\s+matches\s*,?\s*|and\s+)((?:don't|do\s+not)\s+check\s+(?:any\s+)?further\s+rules|keep\s+checking(?:\s+the\s+rest|\s+further\s+rules)?)\s*\.?\s*$/i
  );

  // Check whether the sentence starts with an outcome clause ("Approve/Hold/Decline it ...")
  const startsWithOutcome = /^(?:approve|hold|decline)\s+(?:it|the\s+(?:event|transaction|payment|transfer))\b/i.test(
    working
  );

  let conditionText = '';
  let outcomeCombined = '';

  if (startsWithOutcome) {
    if (tailMatch) {
      stopTail = tailMatch[1];
      working = working.slice(0, tailMatch.index).trim();
    }
    // Find "when" or "if" separating outcome-head from condition
    const splitMatch = working.match(/\b(?:when|if|whenever)\b/i);
    if (!splitMatch) {
      throw new CompilationError('Outcome-first rule missing condition connector ("when"/"if")', {
        text: maskedText
      });
    }
    const head = working.slice(0, splitMatch.index).trim();
    conditionText = working.slice(splitMatch.index + splitMatch[0].length).trim();
    outcomeCombined = `${head}. ${stopTail}`.trim();
  } else {
    // Condition-first: "If <COND>, then <OUTCOME>" or "When <COND>, <OUTCOME>" or "<COND>, then <OUTCOME>"
    // Locate outcome start: ", then approve/hold/decline" or ", approve/hold/decline it" or ". Then approve/hold/decline"
    const outIdxMatch = working.match(
      /(?:,?\s*\bthen\s+|,\s+|\.\s*(?:then\s+)?)((?:approve|hold|decline)\s+(?:it|the\s+(?:event|transaction|payment|transfer))\b.*)$/i
    );
    if (!outIdxMatch) {
      throw new CompilationError('Could not separate condition from outcome', { text: maskedText });
    }
    conditionText = working.slice(0, outIdxMatch.index).trim();
    outcomeCombined = outIdxMatch[1].trim();
    conditionText = conditionText.replace(/^(?:if|when|whenever)\s+/i, '').trim();
  }

  conditionText = conditionText.replace(/[.\s]+$/, '').trim();
  const outcome = parseOutcomeParts(outcomeCombined);

  if (!outcome.decision || !VALID_DECISIONS.has(outcome.decision)) {
    throw new CompilationError('Missing or invalid rule decision', { text: maskedText });
  }
  if (!outcome.reason || !VALID_REASONS.has(outcome.reason)) {
    throw new CompilationError('Missing or invalid rule reason', { text: maskedText });
  }
  if (outcome.stop === null) {
    throw new CompilationError('Missing rule stop flag', { text: maskedText });
  }
  if (outcome.freeze && outcome.decision !== 'DECLINE') {
    throw new CompilationError('Freeze is only permitted on DECLINE rules', { text: maskedText });
  }
  if (!conditionText) {
    throw new CompilationError('Rule condition is empty', { text: maskedText });
  }

  const thenObj = {
    decision: outcome.decision,
    reason: outcome.reason
  };
  if (outcome.decision === 'DECLINE') {
    thenObj.freeze = Boolean(outcome.freeze);
  }

  return {
    conditionText,
    then: thenObj,
    stop: outcome.stop
  };
}

/**
 * Parse a single literal value token (string token, number, boolean, null, or typed literal).
 */
function parseScalarValue(raw, strings, expectedTypeHint = null) {
  const s = raw.trim().replace(/[.;]+$/, '').trim();

  // Explicit typed wrappers per Rule Language §1.7: "the number 1", "the string \"7000\""
  const numWrap = s.match(/^(?:the\s+)?number\s+(-?\d+)$/i);
  if (numWrap) return Number(numWrap[1]);

  const strWrap = s.match(/^(?:the\s+)?string\s+__STR_(\d+)__$/i);
  if (strWrap) return strings[Number(strWrap[1])];

  const boolWrap = s.match(/^(?:the\s+)?boolean\s+(true|false)$/i);
  if (boolWrap) return boolWrap[1].toLowerCase() === 'true';

  const strTok = s.match(/^__STR_(\d+)__$/);
  if (strTok) return strings[Number(strTok[1])];

  if (/^true$/i.test(s)) return true;
  if (/^false$/i.test(s)) return false;
  if (/^null$/i.test(s)) return null;

  // Age bands before generic integer check!
  if (/^(?:18-25|26-35|36-45|46-59|60\+)$/.test(s)) return s;

  // Integer with optional unit "Taka" / "minutes" / "days" / "times"
  const intMatch = s.match(/^(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?|percent|%))?$/i);
  if (intMatch) {
    const num = Number(intMatch[1]);
    return Number.isSafeInteger(num) ? num : Number(intMatch[1]);
  }

  if (expectedTypeHint === 'eventType') {
    for (const [rx, val] of ENUM_SYNONYMS.eventType) {
      if (rx.test(s)) return val;
    }
  }
  if (expectedTypeHint === 'rail') {
    for (const [rx, val] of ENUM_SYNONYMS.rail) {
      if (rx.test(s)) return val;
    }
  }
  if (expectedTypeHint === 'segment') {
    for (const [rx, val] of ENUM_SYNONYMS.segment) {
      if (rx.test(s)) return val;
    }
  }
  if (expectedTypeHint === 'age_band') {
    for (const [rx, val] of ENUM_SYNONYMS.age_band) {
      if (rx.test(s)) return val;
    }
  }
  if (expectedTypeHint === 'entry_mode') {
    for (const [rx, val] of ENUM_SYNONYMS.entry_mode) {
      if (rx.test(s)) return val;
    }
  }
  if (expectedTypeHint === 'verdict') {
    for (const [rx, val] of ENUM_SYNONYMS.verdict) {
      if (rx.test(s)) return val;
    }
  }

  // Fallback enum matching when no hint specified
  for (const group of Object.values(ENUM_SYNONYMS)) {
    for (const [rx, val] of group) {
      if (rx.test(s)) return val;
    }
  }

  // Unquoted single identifier (e.g. RTGS, NPSB, ELECTRICITY)
  if (/^[A-Za-z0-9_+-]+$/.test(s)) {
    return s;
  }

  return s;
}

/**
 * Parse list values inside "is one of ...", "is none of ...", "contains any of these, ignoring case: ..."
 */
function parseValueList(rawList, strings, typeHint = null) {
  const s = rawList.trim();
  if (/^(?:an\s+)?empty\s+list(?:\s+of\s+values)?/i.test(s)) {
    return [];
  }

  // Split by comma or trailing ", or " / ", and " / " or " / " and "
  const parts = s
    .split(/\s*,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+/i)
    .map((p) => p.trim())
    .filter(Boolean);

  return parts.map((p) => parseScalarValue(p, strings, typeHint));
}

function getEnumHintForFact(fact) {
  if (fact === 'event.type') return 'eventType';
  if (fact === 'event.rail') return 'rail';
  if (fact === 'event.customer.segment') return 'segment';
  if (fact === 'event.customer.age_band') return 'age_band';
  if (fact === 'event.entry_mode') return 'entry_mode';
  if (fact === 'event.verdict') return 'verdict';
  return null;
}

/**
 * Resolve a descriptive natural-English fact phrase to an exact keyword from §2.
 * Returns a known keyword OR `__unknown__:<slug>` if intentionally outside the keyword table (§1.6 item 5).
 */
function resolveFactPhrase(phraseRaw, strings, descriptors) {
  const restored = restoreDescriptors(phraseRaw, descriptors);
  const text = unmaskStrings(restored, strings).toLowerCase().replace(/\s+/g, ' ').trim();

  // Direct keyword fallback (in case someone tests with literal keyword name)
  const rawToken = phraseRaw.trim();
  if (EVENT_FIELD_SET.has(rawToken) || BUILTIN_FACT_SET.has(rawToken) || FEATURE_SET.has(rawToken)) {
    return rawToken;
  }

  // Extract window in minutes if present
  const winMatch = text.match(/(?:in|over|during|within)\s+(?:the\s+)?(?:last|past)?\s*(\d+)\s+minutes?(?:\s+before\s+this(?:\s+(?:one|event))?)?/);
  const windowMins = winMatch ? Number(winMatch[1]) : null;
  const includesCurrent =
    /\b(?:current\s+event\s+(?:also\s+)?counts|including\s+(?:this|the\s+current)\b|this\s+(?:one|event|transfer|payment|cash-?out)\s+(?:also\s+)?counts)\b/.test(
      text
    );
  const excludesCurrent =
    /\b(?:current\s+event\s+does\s+not\s+count|excluding\s+(?:this|the\s+current)\s+(?:one|event)|already\s+(?:made|sent)|earlier)\b/.test(
      text
    );

  // --- FEATURES (check specific features before generic event fields!) ---

  // 1. Minutes since ...
  if (/\b(?:full\s+)?minutes?\s+(?:that\s+had\s+passed\s+)?since\b|\bmins?\s+since\b/.test(text)) {
    if (/\bbeneficiar(?:y|ies)\b/.test(text)) return 'counterparty.mins_since_beneficiary_add';
    if (/\bsim\s+swap\b/.test(text)) return 'f.mins_since_sim_swap';
    if (/\bdevice\s+change\b/.test(text)) return 'f.mins_since_device_change';
    if (/\bpassword\s+reset\b|\breset\b/.test(text)) return 'f.mins_since_reset';
    if (/\bfailed\s+log[\s-]?in\b|\bfail(?:ed)?\b/.test(text)) return 'f.mins_since_fail';
    if (/\bsuccessful\s+log[\s-]?in\b|\blog[\s-]?in\b/.test(text)) return 'f.mins_since_login';
    if (/\boutgoing\s+payment\b|\btransfer.*cash[-\s]?out\b/.test(text)) return 'f.mins_since_out';
    return `__unknown__:mins_since`;
  }

  // 2. Latest earlier memo / reset method / new device
  if (/\bmemo\b/.test(text) && /\b(?:latest|last|previous|most\s+recent|earlier)\b/.test(text)) {
    if (/\bmfs\s+cash[-\s]?out\b|\boutgoing\b/.test(text)) return 'f.last_out_memo';
    return 'f.last_memo';
  }
  if (
    /\b(?:latest|last|previous|most\s+recent|earlier)\b/.test(text) &&
    /\b(?:reset\s+method|how\s+(?:the\s+)?password\s+was\s+reset|method\b.*\bpassword\s+reset)\b/.test(text)
  ) {
    return 'f.last_reset_method';
  }
  if (
    /\b(?:latest|last|previous|most\s+recent|earlier)\b/.test(text) &&
    /\b(?:new\s+device|device\s+after\s+the\s+change)\b/.test(text)
  ) {
    return 'f.new_device';
  }

  // 3. Distinct counts (disambiguate the counted entity explicitly!)
  if (/\b(?:number\s+of\s+)?(?:different|distinct|unique)\b/.test(text)) {
    const distinctTarget = text.match(/\b(?:different|distinct|unique)\s+(?:values\s+of\s+(?:event\.)?)?([a-z0-9_.\s-]+?)(?:\s+(?:among|in|of|from|whose)\b|$)/);
    const targetPhrase = distinctTarget ? distinctTarget[1] : text;

    if (/\bagents?\b|\bagent_id\b/.test(targetPhrase)) {
      return windowMins === 90 ? 'f.agents_90m' : `__unknown__:agents_${windowMins}m`;
    }
    if (/\b(?:customers?|people|customer\.id)\b/.test(targetPhrase)) {
      return windowMins === 60 ? 'f.dev_people_60m' : `__unknown__:dev_people_${windowMins}m`;
    }
    if (/\bdevices?\b|\bdevice_id\b/.test(targetPhrase)) {
      return windowMins === 60 ? 'f.devices_60m' : `__unknown__:devices_${windowMins}m`;
    }
    if (/\b(?:senders?|payers?|accounts?|account_id)\b/.test(targetPhrase) && /\bpayee\b|\bcounterparty\b/.test(text)) {
      if (windowMins === 15) return 'f.senders_15m';
      if (windowMins === 30) return 'f.cp_senders_30m';
      if (windowMins === 60) {
        if (includesCurrent) return 'f.senders_to_cp_60m';
        if (excludesCurrent) return 'f.payers_60m';
        return 'f.payers_60m';
      }
      return `__unknown__:senders_${windowMins}m`;
    }
  }

  // 4. Sums
  if (/\b(?:sum|total(?:\s+(?:amount|taka))?)\b/.test(text)) {
    if (/\blog[\s-]?ins?\b/.test(text) && /\bcustomer\b/.test(text)) {
      return windowMins === 60 ? 'f.cust_amt_60m' : `__unknown__:cust_amt_${windowMins}m`;
    }
    if (
      /\bnew\s+payees?\b|\bfirst_seen\s+is\s+missing\b|\bfirst\s+payment\s+date\s+is\s+missing\b|\bnever\s+(?:been\s+)?paid\b.*\bbefore\b/.test(
        text
      )
    ) {
      return windowMins === 90 ? 'f.out_new_sum_90m' : `__unknown__:out_new_sum_${windowMins}m`;
    }
    if (/\boutgoing\s+payments?\b|\btransfers?,\s*mfs\s+cash/.test(text)) {
      if (windowMins === 30 && includesCurrent) return 'f.out_sum_30m_inc';
      if ([15, 30, 60, 90].includes(windowMins)) return `f.out_sum_${windowMins}m`;
      return `__unknown__:out_sum_${windowMins}m`;
    }
  }

  // 5. Max amounts
  if (/\b(?:largest|max(?:imum)?|highest)\b/.test(text) && /\bamount\b/.test(text)) {
    if (/\bcard\b/.test(text)) {
      if (windowMins === 120) return 'f.card_max_120m';
      if (windowMins === 30) return 'f.card_max_30m';
      return `__unknown__:card_max_${windowMins}m`;
    }
    if (/\bmfs\s+cash[-\s]?out\b/.test(text)) {
      return windowMins === 45 ? 'f.cash_max_45m' : `__unknown__:cash_max_${windowMins}m`;
    }
    if (/\btransfers?\b/.test(text)) {
      return windowMins === 60 ? 'f.tr_max_60m' : `__unknown__:tr_max_${windowMins}m`;
    }
  }

  // 6. Count features with windows
  if (windowMins !== null) {
    if (
      /\bfailed\s+log[\s-]?ins?\b|\bfailed\s+to\s+log\s+in\b|\bsuccess\s+(?:equals|is)\s+false\b|\blog[\s-]?ins?.*?\bfailed\b|\bdid\s+not\s+succeed\b/.test(
        text
      )
    ) {
      if (/\b(?:same|this)\s+device\b|\bfrom\s+this\s+device\b|\bon\s+(?:the\s+|this\s+)?device\b/.test(text)) {
        return windowMins === 30 ? 'f.dev_fail_30m' : `__unknown__:dev_fail_${windowMins}m`;
      }
      if (windowMins === 25) return 'f.failed_25m';
      if ([20, 30, 45, 60].includes(windowMins)) return `f.failed_logins_${windowMins}m`;
      return `__unknown__:failed_logins_${windowMins}m`;
    }

    if (/\boutgoing\s+payments?\b|\btransfers?,\s*mfs\s+cash/.test(text)) {
      if (windowMins === 60) return 'f.out_cnt_60m';
      if ([10, 15, 20, 25, 30].includes(windowMins)) return `f.out_count_${windowMins}m`;
      return `__unknown__:out_count_${windowMins}m`;
    }

    if (/\b(?:same|this)\s+device\b/.test(text) && /\b10000\b/.test(text)) {
      return windowMins === 60 ? 'f.dev_big_60m' : `__unknown__:dev_big_${windowMins}m`;
    }

    if (/\bcard\s+payments?\b/.test(text)) {
      if (/\b(?:at\s+most\s+100|100\s+(?:taka\s+)?or\s+less|small)\b/.test(text)) {
        return windowMins === 10 ? 'f.small_card_10m' : `__unknown__:small_card_${windowMins}m`;
      }
      if (windowMins === 5) return 'f.card_cnt_5m';
      if (windowMins === 10) return 'f.card_count_10m';
      if (windowMins === 15) return 'f.card_txn_15m';
      if (windowMins === 30) return 'f.card_30m';
      return `__unknown__:card_${windowMins}m`;
    }

    if (/\bbill\s+payments?\b/.test(text)) {
      return windowMins === 20 ? 'f.bills_20m' : `__unknown__:bills_${windowMins}m`;
    }

    if (/\bmfs\s+cash[-\s]?outs?\b/.test(text)) {
      if (/\bsame\s+customer\b/.test(text)) {
        return windowMins === 60 ? 'f.cash_count_60m' : `__unknown__:cash_cust_${windowMins}m`;
      }
      if (/\bsame\s+account\b/.test(text)) {
        return windowMins === 10 ? 'f.cashouts_10m' : `__unknown__:cash_acct_${windowMins}m`;
      }
    }

    return `__unknown__:window_${windowMins}m`;
  }

  // --- BUILT-IN FACTS ---
  if (/\b(?:available\s+balance|could\s+still\s+spend|balance\s+just\s+before)\b/.test(text)) {
    return 'account.balance';
  }
  if (/\b(?:dhaka\s+hour|hour\s+a\s+clock\s+in\s+dhaka|hour\s+in\s+dhaka)\b/.test(text)) {
    return 'txn.hour';
  }
  if (
    /\b(?:geo_is_home|geo\s+is\s+(?:exactly\s+)?(?:the\s+)?(?:customer\.)?home_geo|same\s+as\s+(?:the\s+)?customer'?s?\s+(?:home|usual)\s+(?:city|district|geo)|(?:whether|made|event\s+was)\s+.*\bfrom\s+(?:the\s+)?customer'?s?\s+(?:home|usual)\s+(?:city|district))\b/.test(
      text
    )
  ) {
    return 'txn.geo_is_home';
  }
  if (
    /\b(?:percentage|percent)\s+of\s+(?:the\s+)?(?:customer'?s?\s+)?average\s+monthly\s+outgoing\b|\bamount_pct_of_monthly_avg\b|\bamount\s*\*\s*100\b|\bamount\s+times\s+100\b/.test(
      text
    )
  ) {
    return 'txn.amount_pct_of_monthly_avg';
  }
  if (/\b(?:whether\s+the\s+payee\s+is\s+new|payee\s+is\s+new|first_seen\s+is\s+null|never\s+paid\s+(?:this\s+payee\s+)?before)\b/.test(text)) {
    return 'counterparty.is_new';
  }
  if (/\b(?:days\s+ago.*first\s+paid|days\s+since.*first\s+paid|first_seen_days)\b/.test(text)) {
    return 'counterparty.first_seen_days';
  }
  if (/\b(?:confirmed\s+(?:this\s+)?payee\s+as\s+a\s+fraudster|confirmed\s+fraudster?|confirmed_fraud)\b/.test(text)) {
    return 'counterparty.confirmed_fraud';
  }

  // --- EVENT FIELDS ---
  if (/\b(?:event\s+type|kind\s+of\s+event)\b/.test(text)) return 'event.type';
  if (/\baverage\s+monthly\s+outgoing\b/.test(text)) return 'event.customer.avg_monthly_out';
  if (/\bamount\b/.test(text)) return 'event.amount';
  if (/\bsaved\s+payee'?s?\s+account\b|\bbeneficiary(?:'s)?\s+account\b/.test(text)) return 'event.beneficiary.account_id';
  if (/\bsaved\s+payee'?s?\s+bank\b|\bbeneficiary(?:'s)?\s+bank\b/.test(text)) return 'event.beneficiary.bank';
  if (/\bsaved\s+payee'?s?\s+name\b|\bbeneficiary(?:'s)?\s+name\b/.test(text)) return 'event.beneficiary.name';
  if (/\bpayee'?s?\s+account\b|\bcounterparty(?:'s)?\s+account\b/.test(text)) return 'event.counterparty.account_id';
  if (/\bpayee'?s?\s+bank\b|\bcounterparty(?:'s)?\s+bank\b/.test(text)) return 'event.counterparty.bank';
  if (/\bpayee'?s?\s+name\b|\bcounterparty(?:'s)?\s+name\b/.test(text)) return 'event.counterparty.name';
  if (/\bfirst\s+(?:payment\s+date|paid\s+date|seen)\b/.test(text)) return 'event.counterparty.first_seen';
  if (/\bcustomer'?s?\s+(?:own\s+)?account\b|\baccount_id\b/.test(text)) return 'event.account_id';
  if (/\bcustomer'?s?\s+segment\b|\bsegment\b/.test(text)) return 'event.customer.segment';
  if (/\bcustomer'?s?\s+age\s+band\b|\bage\s+band\b/.test(text)) return 'event.customer.age_band';
  if (/\baccount\s+age\b|\bdays\s+since\s+(?:the\s+)?(?:customer'?s?\s+)?account\s+was\s+opened\b/.test(text)) {
    return 'event.customer.account_age_days';
  }
  if (/\blast\s+activ(?:e|ity)\b|\bdays\s+since\s+(?:the\s+)?customer'?s?\s+last\s+activity\b/.test(text)) {
    return 'event.customer.last_active_days';
  }
  if (/\b(?:usual\s+city|home\s+city|home\s+district|home\s+geo|home_geo)\b/.test(text)) {
    return 'event.customer.home_geo';
  }
  if (/\bcustomer'?s?\s+id\b|\bcustomer\s+id\b/.test(text)) return 'event.customer.id';
  if (/\b(?:where\s+this\s+event\s+was\s+made|event(?:'s)?\s+(?:city|district|location|geo)|location)\b/.test(text)) {
    return 'event.geo';
  }
  if (/\b(?:old\s+device|device\s+before\s+the\s+change)\b/.test(text)) return 'event.old_device_id';
  if (/\b(?:new\s+device|device\s+after\s+the\s+change)\b/.test(text)) return 'event.new_device_id';
  if (/\bdevice\s+used\b|\bdevice\s+id\b|\bdevice\b/.test(text)) return 'event.device_id';
  if (/\brail\b/.test(text)) return 'event.rail';
  if (/\bmemo\b|\bfree\s+text\b/.test(text)) return 'event.memo';
  if (/\bmfs\s+agent\b|\bagent\s+id\b|\bagent\b/.test(text)) return 'event.agent_id';
  if (/\bcard\s+used\b|\bcard\s+id\b/.test(text)) return 'event.card_id';
  if (/\bmerchant(?:'s)?\s+category\b|\bwhat\s+the\s+merchant\s+sells\b/.test(text)) return 'event.merchant.category';
  if (/\bmerchant(?:'s)?\s+country\b/.test(text)) return 'event.merchant.country';
  if (/\bmerchant(?:'s)?\s+id\b|\bmerchant\b/.test(text)) return 'event.merchant.id';
  if (/\bentry\s+mode\b|\bhow\s+the\s+card\s+was\s+used\b/.test(text)) return 'event.entry_mode';
  if (/\bbiller\s+category\b|\bkind\s+of\s+bill\b/.test(text)) return 'event.biller_category';
  if (/\bsource\s+country\b|\bwhere\s+the\s+remittance\s+came\s+from\b/.test(text)) return 'event.source_country';
  if (/\bwho\s+paid\s+the\s+salary\b|\bsalary\s+source\b|\bsource\b/.test(text)) return 'event.source';
  if (/\bwhether\s+the\s+login\s+worked\b|\blogin\s+success\b/.test(text)) return 'event.success';
  if (/\bhow\s+the\s+password\s+was\s+reset\b|\breset\s+method\b|\bmethod\b/.test(text)) return 'event.method';
  if (/\breferenced\s+seq\b|\bref_seq\b/.test(text)) return 'event.ref_seq';
  if (/\bverdict\b/.test(text)) return 'event.verdict';

  // Unknown fact per §1.6 item 5 (e.g., risk score, velocity over undefined window)
  const slug = text.replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 48) || 'unknown';
  return `__unknown__:${slug}`;
}

/**
 * Parse a single natural-English leaf condition into { fact, op, value }.
 */
function compileLeaf(leafRaw, strings, descriptors) {
  const leaf = leafRaw.trim().replace(/^[,;.\s]+|[,;.\s]+$/g, '');
  if (!leaf) {
    throw new CompilationError('Empty leaf condition encountered');
  }

  const lower = leaf.toLowerCase();

  // Special empty conditions (§1.7)
  if (/\ball\s+of\s+an\s+empty\s+list\s+of\s+conditions\b/i.test(lower)) {
    return { all: [] };
  }
  if (/\bany(?:\s+one)?\s+of\s+an\s+empty\s+list\s+of\s+conditions\b/i.test(lower)) {
    return { any: [] };
  }

  // Idiomatic phrases first (from Rule Language §1.7 & §2)
  // 1. "it's a transfer to a payee they/this customer has/have never paid before"
  if (/^(?:it'?s|it\s+is|the\s+event\s+is)\s+a\s+transfer\s+to\s+a\s+payee\b.*\bnever\s+paid\b.*\bbefore\b/i.test(leaf)) {
    return { fact: 'counterparty.is_new', op: 'eq', value: true };
  }

  // 2. "the customer's SIM was swapped <BOUNDARY> minutes ago" / reset / device change / login / fail / out / beneficiary
  const subjOwner = "(?:(?:the|this|that)\\s+)?(?:(?:customer'?s?|their|his|her)\\s+)?";
  const agoPatterns = [
    {
      rx: new RegExp(`^${subjOwner}(?:latest\\s+)?sim\\s+swap\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}sim\\s+was\\s+swapped\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_sim_swap'
    },
    {
      rx: new RegExp(`^${subjOwner}(?:latest\\s+)?password\\s+reset\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}password\\s+was\\s+reset\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_reset'
    },
    {
      rx: new RegExp(`^${subjOwner}(?:latest\\s+)?device\\s+change\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}device\\s+was\\s+changed\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_device_change'
    },
    {
      rx: new RegExp(`^${subjOwner}(?:latest\\s+)?successful\\s+log[\\s-]?in\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}(?:customer\\s+)?(?:successfully\\s+)?logged\\s+in\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_login'
    },
    {
      rx: new RegExp(`^${subjOwner}(?:latest\\s+)?failed\\s+log[\\s-]?in\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}(?:customer\\s+)?failed\\s+to\\s+log\\s+in\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_fail'
    },
    {
      rx: new RegExp(`^${subjOwner}(?:account'?s?\\s+)?(?:latest\\s+)?outgoing\\s+payment(?:\\s+__DESC_\\d+__)?\\s+was\\s+(.+)$`, 'i'),
      altRx: new RegExp(`^${subjOwner}(?:account\\s+)?(?:last\\s+)?(?:sent|made)\\s+an\\s+outgoing\\s+payment(?:\\s+__DESC_\\d+__)?\\s+(.+)$`, 'i'),
      fact: 'f.mins_since_out'
    },
    {
      rx: /^(?:this\s+|the\s+)?(?:customer|they)\s+(?:last\s+)?added\s+this\s+payee\s+as\s+a\s+beneficiary\s+(.+)$/i,
      altRx: /^(?:the\s+)?payee\s+was\s+added\s+as\s+a\s+beneficiary\s+(.+)$/i,
      fact: 'counterparty.mins_since_beneficiary_add'
    },
    {
      rx: /^(?:this\s+|the\s+)?(?:customer|they)\s+first\s+paid\s+this\s+payee\s+(.+)$/i,
      altRx: /^first\s+payment\s+to\s+this\s+payee\s+was\s+(.+)$/i,
      fact: 'counterparty.first_seen_days'
    },
    {
      rx: new RegExp(`^${subjOwner}account\\s+was\\s+opened\\s+(.+)$`, 'i'),
      altRx: null,
      fact: 'event.customer.account_age_days'
    },
    {
      rx: /^(?:the\s+)?(?:customer|they)\s+(?:was|were)\s+last\s+active\s+(.+)$/i,
      altRx: null,
      fact: 'event.customer.last_active_days'
    }
  ];

  for (const pat of agoPatterns) {
    let m = leaf.match(pat.rx);
    if (!m && pat.altRx) m = leaf.match(pat.altRx);
    if (m) {
      const parsedBound = parseBoundaryPhrase(m[1]);
      if (parsedBound) {
        return { fact: pat.fact, op: parsedBound.op, value: parsedBound.value };
      }
    }
  }

  // 3. Embedded count pattern: "<subject> has [already] <verb> <BOUNDARY> [times] <event/filter> in the <W> minutes before this ..."
  const embeddedCountMatch = leaf.match(
    /^(.+?)\s+(?:has\s+(?:already\s+)?|already\s+)(?:failed\s+to\s+log\s+in|sent|made|had|done|attempted|logged\s+in)\s+((?:at\s+least|no\s+more\s+than|more\s+than|less\s+than)?\s*-?\d+(?:\s+(?:or\s+more|or\s+less))?)\s+(?:times?\s+)?(.+)$/i
  );
  if (embeddedCountMatch) {
    const subj = embeddedCountMatch[1];
    const boundStr = embeddedCountMatch[2];
    const rest = embeddedCountMatch[3];
    const bound = parseBoundaryPhrase(boundStr);
    if (bound) {
      const fact = resolveFactPhrase(`${subj} ${leaf.includes('failed to log in') ? 'failed to log in ' : ''}${rest}`, strings, descriptors);
      return { fact, op: bound.op, value: bound.value };
    }
  }

  // 4. Direct boolean / enum shortcuts
  if (/^(?:the\s+)?payee\s+(?:has\s+been\s+confirmed|is\s+confirmed)(?:\s+as)?\s+a?\s*fraud(?:ster)?$/i.test(leaf) ||
      /^(?:the\s+)?analysts?\s+have\s+confirmed\s+this\s+payee\s+as\s+a\s+fraudster$/i.test(leaf)) {
    return { fact: 'counterparty.confirmed_fraud', op: 'eq', value: true };
  }

  if (/^(?:it'?s|it\s+is)\s+(?:made\s+)?from\s+(?:the\s+)?customer'?s?\s+(?:home|usual)\s+(?:city|district|geo)$/i.test(leaf) ||
      /^(?:the\s+)?(?:location|geo)\s+is\s+(?:the\s+)?customer'?s?\s+(?:home|usual)\s+(?:city|district|geo)$/i.test(leaf)) {
    return { fact: 'txn.geo_is_home', op: 'eq', value: true };
  }

  if (/^(?:the\s+)?log[\s-]?in\s+(?:succeeded|worked)$/i.test(leaf)) {
    return { fact: 'event.success', op: 'eq', value: true };
  }
  if (/^(?:the\s+)?log[\s-]?in\s+failed$/i.test(leaf)) {
    return { fact: 'event.success', op: 'eq', value: false };
  }

  // "the customer is aged 60 or more" / "the customer is elderly"
  const agedMatch = leaf.match(/^(?:the\s+)?customer\s+is\s+aged\s+(.+)$/i);
  if (agedMatch) {
    const val = parseScalarValue(agedMatch[1], strings, 'age_band');
    return { fact: 'event.customer.age_band', op: 'eq', value: val };
  }
  const custSegMatch = leaf.match(/^(?:the\s+)?customer\s+is\s+(?:an?\s+)?(elderly|student|salaried|business|expat[\s_-]?family|general)(?:\s+customer)?$/i);
  if (custSegMatch) {
    return {
      fact: 'event.customer.segment',
      op: 'eq',
      value: parseScalarValue(custSegMatch[1], strings, 'segment')
    };
  }

  // "sent by RTGS" / "over RTGS" / "it's a transfer" / "the card was used online"
  const railShort = leaf.match(/^(?:it'?s\s+)?(?:sent\s+by|sent\s+over|over|via)\s+(npsb|beftn|rtgs|internal)$/i);
  if (railShort) {
    return { fact: 'event.rail', op: 'eq', value: railShort[1].toUpperCase() };
  }

  const cardModeShort = leaf.match(/^(?:the\s+)?card\s+was\s+used\s+(online|at\s+a\s+point\s+of\s+sale|pos)$/i);
  if (cardModeShort) {
    const val = /online/i.test(cardModeShort[1]) ? 'ONLINE' : 'POS';
    return { fact: 'event.entry_mode', op: 'eq', value: val };
  }

  const eventTypeShort = leaf.match(
    /^(?:it'?s|it\s+is|this\s+is|the\s+(?:event|payment|transaction)\s+is)\s+(?:an?\s+)?(transfer|mfs\s+cash[-\s]?out|card\s+(?:payment|transaction)|bill\s+payment|log[\s-]?in|device\s+change|sim\s+swap|password\s+reset|beneficiary\s+add|salary\s+credit|incoming\s+remittance|analyst\s+verdict)$/i
  );
  if (eventTypeShort) {
    return {
      fact: 'event.type',
      op: 'eq',
      value: parseScalarValue(eventTypeShort[1], strings, 'eventType')
    };
  }

  // 5. General "<FACT PHRASE> <OP PHRASE> <VALUE>"
  // Order of operator checks matters (most specific first)

  // is_missing
  const missingMatch = leaf.match(/^(.+?)\s+(?:is\s+)?missing\s+or\s+null$/i);
  if (missingMatch) {
    const fact = resolveFactPhrase(missingMatch[1], strings, descriptors);
    return { fact, op: 'is_missing', value: null };
  }

  // contains_any
  const containsMatch = leaf.match(
    /^(.+?)\s+contains\s+any\s+of\s+(?:these|the\s+following)(?:\s*,\s*ignoring\s+case)?\s*:?\s*(.+)$/i
  );
  if (containsMatch) {
    const fact = resolveFactPhrase(containsMatch[1], strings, descriptors);
    const list = parseValueList(containsMatch[2], strings, null).map((v) => String(v));
    return { fact, op: 'contains_any', value: list };
  }

  // not_in ("is none of these:" / "is none of:")
  const notInMatch = leaf.match(/^(.+?)\s+(?:is\s+)?none\s+of(?:\s+these|\s+the\s+following)?\s*:?\s*(.+)$/i);
  if (notInMatch) {
    const fact = resolveFactPhrase(notInMatch[1], strings, descriptors);
    const hint = getEnumHintForFact(fact);
    const list = parseValueList(notInMatch[2], strings, hint);
    return { fact, op: 'not_in', value: list };
  }

  // in ("is one of:" / "is one of these:")
  const inMatch = leaf.match(/^(.+?)\s+(?:is\s+)?one\s+of(?:\s+these|\s+the\s+following)?\s*:?\s*(.+)$/i);
  if (inMatch) {
    const fact = resolveFactPhrase(inMatch[1], strings, descriptors);
    const hint = getEnumHintForFact(fact);
    const list = parseValueList(inMatch[2], strings, hint);
    return { fact, op: 'in', value: list };
  }

  // neq ("is not equal to" / "is something other than" / "does not equal")
  const neqMatch = leaf.match(
    /^(.+?)\s+(?:is\s+not\s+equal\s+to|is\s+something\s+other\s+than|does\s+not\s+equal|!==?|neq)\s+(.+)$/i
  );
  if (neqMatch) {
    const fact = resolveFactPhrase(neqMatch[1], strings, descriptors);
    const hint = getEnumHintForFact(fact);
    const val = parseScalarValue(neqMatch[2], strings, hint);
    return { fact, op: 'neq', value: val };
  }

  // Boundaries & eq: split at last top-level "is" / "was" / "equals" / "equal to"
  // Protect known internal "is" inside feature descriptions (e.g., "whose amount is at least 10000", "whose first_seen is missing or null")
  const maskedInternal = maskInternalFactClauses(leaf);
  const eqSplit =
    maskedInternal.masked.match(/^(.+)\s+(?:is\s+equal\s+to|equals|==|=)\s+(.+)$/i) ||
    maskedInternal.masked.match(/^(.+)\s+(?:is|was)\s+(.+)$/i);

  if (eqSplit) {
    const factPart = restoreInternalFactClauses(eqSplit[1], maskedInternal.saved);
    const rhsRaw = restoreInternalFactClauses(eqSplit[2], maskedInternal.saved);
    const fact = resolveFactPhrase(factPart, strings, descriptors);
    const hint = getEnumHintForFact(fact);

    // Check if rhs is a numeric boundary (unless fact is age_band and rhs is 60+)
    if (fact !== 'event.customer.age_band') {
      const bound = parseBoundaryPhrase(rhsRaw);
      if (bound) {
        return { fact, op: bound.op, value: bound.value };
      }
    }

    const val = parseScalarValue(rhsRaw, strings, hint);
    return { fact, op: 'eq', value: val };
  }

  // Direct boundary without "is" (e.g. "the amount more than 50000")
  const bareBound = maskedInternal.masked.match(
    /^(.+?)\s+((?:at\s+least|no\s+more\s+than|more\s+than|less\s+than)\s+-?\d+(?:\s+\w+)?|-?\d+(?:\s+\w+)?\s+or\s+(?:more|less))$/i
  );
  if (bareBound) {
    const factPart = restoreInternalFactClauses(bareBound[1], maskedInternal.saved);
    const bound = parseBoundaryPhrase(bareBound[2]);
    if (bound) {
      const fact = resolveFactPhrase(factPart, strings, descriptors);
      return { fact, op: bound.op, value: bound.value };
    }
  }

  throw new CompilationError(`Could not parse rule condition leaf: "${unmaskStrings(leaf, strings)}"`, {
    leaf: unmaskStrings(leaf, strings)
  });
}

function maskInternalFactClauses(text) {
  const saved = [];
  const masked = text.replace(
    /\bwhose\s+(?:event\.)?(?:amount\s+is\s+(?:at\s+least\s+10000(?:\s+taka)?|10000(?:\s+taka)?\s+or\s+more|at\s+most\s+100(?:\s+taka)?|no\s+more\s+than\s+100(?:\s+taka)?|100(?:\s+taka)?\s+or\s+less)|(?:login\s+)?(?:success\s+(?:equals|is)\s+(?:true|false)|did\s+not\s+succeed)|(?:(?:counterparty\.)?first_seen|first\s+payment\s+date)\s+is\s+missing\s+or\s+null)|(?:to\s+a\s+payee\s+(?:the\s+customer\s+has|they\s+have)\s+never\s+paid\s+before)/gi,
    (m) => {
      const idx = saved.length;
      saved.push(m);
      return `__INT_${idx}__`;
    }
  );
  return { masked, saved };
}

function restoreInternalFactClauses(text, saved) {
  return text.replace(/__INT_(\d+)__/g, (_, i) => saved[Number(i)]);
}

function parseBoundaryPhrase(rhsRaw) {
  const s = rhsRaw.trim().replace(/[.;]+$/, '').trim();

  // "X or more" / "X minutes ago or more" / "X Taka or more"
  let m = s.match(/^(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?\s+or\s+more$/i);
  if (m) return { op: 'gte', value: Number(m[1]) };

  // "at least X"
  m = s.match(/^at\s+least\s+(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?$/i);
  if (m) return { op: 'gte', value: Number(m[1]) };

  // "X or less"
  m = s.match(/^(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?\s+or\s+less$/i);
  if (m) return { op: 'lte', value: Number(m[1]) };

  // "no more than X" / "at most X"
  m = s.match(/^(?:no\s+more\s+than|at\s+most)\s+(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?$/i);
  if (m) return { op: 'lte', value: Number(m[1]) };

  // "more than X"
  m = s.match(/^more\s+than\s+(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?$/i);
  if (m) return { op: 'gt', value: Number(m[1]) };

  // "less than X"
  m = s.match(/^less\s+than\s+(-?\d+)(?:\s+(?:taka|minutes?|mins?|days?|times?))?(?:\s+ago)?$/i);
  if (m) return { op: 'lt', value: Number(m[1]) };

  return null;
}

/**
 * Recursive-descent condition parser for §1.7 boolean grouping ("both ... and ...", "either ... or ...",
 * "all of these: ...", "any one of these: ...", "N things: ...", "it is not the case that ...").
 */
function parseConditionTree(conditionText, strings, descriptors) {
  let cursor = conditionText.trim();

  function skipWsAndPunct() {
    cursor = cursor.replace(/^[\s;]+/, '');
  }

  function stripLeadingConnector() {
    cursor = cursor
      .replace(/^,\s*and\s+on\s+top\s+of\s+(?:both\s+of\s+those|all\s+of\s+those|that)\s+/i, '')
      .replace(/^,\s*(?:and|or)\s+/i, '')
      .replace(/^\s*(?:and|or)\s+/i, '')
      .replace(/^,\s*/, '')
      .trim();
  }

  function startsWithGroupKeyword(str) {
    return /^(?:it\s+is\s+not\s+the\s+case\s+that\b|both\b|either\b|all\s+of\s+(?:these|the\s+following)\s*:|any(?:\s+one)?\s+of\s+(?:these|the\s+following)\s*:|at\s+least\s+one\s+of\s+(?:these|the\s+following)\s*:|(?:two|three|four|five|six|seven|eight|nine|ten|\d+)\s+things(?:\s+come\s+together)?\s*:)/i.test(
      str
    );
  }

  function peekCountHeader(str) {
    const m = str.match(
      /^(two|three|four|five|six|seven|eight|nine|ten|\d+)\s+things(?:\s+come\s+together)?\s*:\s*/i
    );
    if (!m) return null;
    const rawN = m[1].toLowerCase();
    const count = NUMBER_WORDS[rawN] || Number(rawN);
    return { count, len: m[0].length };
  }

  /**
   * Read a single leaf atom up to the next top-level boolean separator (", and", ", or", "and", "or", ";")
   * while NOT splitting inside list-operator RHS ("is one of ...", "is none of ...", "contains any of these..."),
   * boundaries ("or more", "or less"), or "missing or null".
   */
  function parseLeafAtom() {
    skipWsAndPunct();
    if (!cursor) {
      throw new CompilationError('Expected condition atom');
    }

    // Handle parenthesized condition group "( ... )"
    if (cursor.startsWith('(')) {
      let depth = 0;
      let endIdx = -1;
      for (let i = 0; i < cursor.length; i++) {
        if (cursor[i] === '(') depth++;
        else if (cursor[i] === ')') {
          depth--;
          if (depth === 0) {
            endIdx = i;
            break;
          }
        }
      }
      if (endIdx !== -1) {
        const inner = cursor.slice(1, endIdx).trim();
        cursor = cursor.slice(endIdx + 1).trim();
        return parseConditionTree(inner, strings, descriptors);
      }
    }

    // Find the end of the current leaf clause.
    // Scan for candidate split points (", and", ", or", " and ", " or ", ";", ",")
    // while keeping list items after "is one of", "is none of", "contains any of these" intact.
    const listOpCandidate = cursor.match(
      /^(.+?)\s+(?:is\s+(?:one|none)\s+of(?:\s+these|\s+the\s+following)?\s*:?|contains\s+any\s+of\s+(?:these|the\s+following)(?:\s*,\s*ignoring\s+case)?\s*:)\s*/i
    );
    const listOpMatch =
      listOpCandidate &&
      !/\b(?:is|was|equals|contains|swapped|reset|changed|paid|logged|failed|sent|made|added|opened|worked|succeeded)\b.*?(?:,\s*(?:and|or)\b|\s+(?:and|or)\s+)/i.test(
        listOpCandidate[1]
      )
        ? listOpCandidate
        : null;

    if (listOpMatch) {
      const prefixEnd = listOpMatch[0].length;
      const restAfterOp = cursor.slice(prefixEnd);

      // Empty list case
      const emptyListMatch = restAfterOp.match(
        /^(?:an\s+)?empty\s+list(?:\s+of\s+values)?(?:\s*,\s*which\s+is\s+(?:never|always)\s+true)?/i
      );
      if (emptyListMatch) {
        const fullLeaf = cursor.slice(0, prefixEnd + emptyListMatch[0].length);
        cursor = cursor.slice(fullLeaf.length).trim();
        return compileLeaf(fullLeaf, strings, descriptors);
      }

      // Consume list elements greedily while next item looks like a scalar literal, not a new clause
      let pos = 0;
      const consumeToken = () => {
        const sub = restAfterOp.slice(pos);
        const litMatch = sub.match(
          /^(?:(?:the\s+(?:number|string|boolean)\s+)?(?:__STR_\d+__|-?\d+|true|false|null)|(?:NPSB|BEFTN|RTGS|INTERNAL|ONLINE|POS|FRAUD|LEGIT|STUDENT|SALARIED|BUSINESS|ELDERLY|EXPAT_FAMILY|GENERAL|[A-Z0-9_-]{2,}))/
        );
        if (!litMatch) return false;
        pos += litMatch[0].length;
        return true;
      };

      if (consumeToken()) {
        while (pos < restAfterOp.length) {
          const rem = restAfterOp.slice(pos);
          const sepMatch = rem.match(/^(?:\s*,\s*(?:(?:or|and)\s+)?|\s+(?:or|and)\s+)/i);
          if (!sepMatch) break;
          const afterSep = rem.slice(sepMatch[0].length);
          // Check if what follows is another literal (not a clause like "the amount...", "it's...", "both...", "either...")
          if (
            /^(?:(?:the\s+(?:number|string|boolean)\s+)?(?:__STR_\d+__|-?\d+|true|false|null)|(?:NPSB|BEFTN|RTGS|INTERNAL|ONLINE|POS|FRAUD|LEGIT|STUDENT|SALARIED|BUSINESS|ELDERLY|EXPAT_FAMILY|GENERAL))(?=$|[\s,;.)])/i.test(
              afterSep
            )
          ) {
            pos += sepMatch[0].length;
            consumeToken();
          } else {
            break;
          }
        }
        const fullLeaf = cursor.slice(0, prefixEnd + pos);
        cursor = cursor.slice(fullLeaf.length).trim();
        return compileLeaf(fullLeaf, strings, descriptors);
      }
    }

    // Standard leaf scan: stop before top-level clause separators
    const sepRegex =
      /(?:,\s*and\s+on\s+top\s+of\s+(?:both\s+of\s+those|all\s+of\s+those|that)\b|,\s*(?:and|or)\b|\s*;\s*|\s+(?:and|or)\s+|,\s+)/gi;

    let splitAt = cursor.length;
    let m;
    while ((m = sepRegex.exec(cursor)) !== null) {
      const idx = m.index;
      const before = cursor.slice(0, idx);
      const token = m[0];
      const after = cursor.slice(idx + token.length).trim();

      // Never split inside "X or more", "X or less", "missing or null", "ignoring case", "both ... and ..."
      if (/^\s+or\s+$/i.test(token)) {
        if (/^(?:more|less|null|older|above|below)\b/i.test(after)) continue;
        if (/\b(?:missing|more|less)\s*$/i.test(before) && /^(?:null|less|more)\b/i.test(after)) continue;
        if (/\b(?:__STR_\d+__|-?\d+)\s*$/i.test(before) && /^(?:more|less)\b/i.test(after)) continue;
        if (/\bfailed\s+to\s+log\s+in\b|\bsent\b|\bmade\b/i.test(before) && /^(?:more|less)\b/i.test(after)) continue;
      }

      // Never split on "and" inside "on top of both of those" or "and freeze" (already stripped)
      // Never split if `before` is incomplete like "whose amount is at least 10000" -> wait, that uses comma sometimes:
      // e.g., "whose amount is at least 10000, in the 60 minutes before this event"
      if (token.trim() === ',') {
        if (/^(?:in|over|during|within|before|after|of|ignoring\s+case)\b/i.test(after)) continue;
        if (/^(?:which\s+is\s+(?:never|always)\s+true)/i.test(after)) continue;
      }

      // Never split inside "amount * 100 / max(1, avg_monthly_out)"
      if (/\bmax\s*\([^)]*$/.test(before)) continue;

      // Never split right after "and" if it looks like "transfers, MFS cash-outs, card payments or bill payments" (unmasked)
      if (/^(?:mfs\s+cash|card\s+payment|bill\s+payment)/i.test(after) && /\b(?:transfers?|outgoing)\b/i.test(before)) {
        continue;
      }

      // Check if `after` starts a new condition or group; if `token` is `, and` / `, or` / `;` / ` and ` / ` or `,
      // verify `before` actually has a predicate or idiomatic leaf
      if (hasLeafVerbOrOp(before) || startsWithGroupKeyword(after)) {
        splitAt = idx;
        break;
      }
    }

    const leafText = cursor.slice(0, splitAt).trim();
    cursor = cursor.slice(splitAt).trim();
    return compileLeaf(leafText, strings, descriptors);
  }

  function hasLeafVerbOrOp(str) {
    return /\b(?:is|was|equals?|contains|swapped|reset|changed|paid|logged|failed|sent|made|added|opened|worked|succeeded|missing|or\s+more|or\s+less|more\s+than|less\s+than|at\s+least|no\s+more\s+than|one\s+of|none\s+of|true|false)\b/i.test(
      str
    );
  }

  function parseGroupOrAtom(expectedCount = null) {
    skipWsAndPunct();

    // 1. "it is not the case that <child>"
    const notMatch = cursor.match(/^it\s+is\s+not\s+the\s+case\s+that\s+/i);
    if (notMatch) {
      cursor = cursor.slice(notMatch[0].length).trim();
      const child = parseGroupOrAtom(null);
      return { not: child };
    }

    // 2. Empty group shortcuts
    const emptyAll = cursor.match(/^all\s+of\s+an\s+empty\s+list\s+of\s+conditions(?:\s+are\s+met)?(?:\s*,\s*which\s+is\s+always\s+true)?/i);
    if (emptyAll) {
      cursor = cursor.slice(emptyAll[0].length).trim();
      return { all: [] };
    }
    const emptyAny = cursor.match(/^any(?:\s+one)?\s+of\s+an\s+empty\s+list\s+of\s+conditions(?:\s+is\s+met)?(?:\s*,\s*which\s+is\s+never\s+true)?/i);
    if (emptyAny) {
      cursor = cursor.slice(emptyAny[0].length).trim();
      return { any: [] };
    }

    // 3. "both <A> and <B>"
    const bothMatch = cursor.match(/^both\s+/i);
    if (bothMatch) {
      cursor = cursor.slice(bothMatch[0].length).trim();
      const left = parseGroupOrAtom(null);
      stripLeadingConnector();
      const right = parseGroupOrAtom(null);
      return { all: [left, right] };
    }

    // 4. "either <A> or <B> [or <C>...]"
    const eitherMatch = cursor.match(/^either\s+/i);
    if (eitherMatch) {
      cursor = cursor.slice(eitherMatch[0].length).trim();
      const items = [parseGroupOrAtom(null)];
      while (/^(?:,\s*)?or\s+/i.test(cursor)) {
        cursor = cursor.replace(/^(?:,\s*)?or\s+/i, '').trim();
        items.push(parseGroupOrAtom(null));
      }
      return { any: items };
    }

    // 5. "N things [come together]: ..."
    const countHdr = peekCountHeader(cursor);
    if (countHdr) {
      cursor = cursor.slice(countHdr.len).trim();
      return parseListBlock('all', countHdr.count);
    }

    // 6. "all of these: ..." / "all of the following: ..."
    const allColon = cursor.match(/^(?:all\s+of\s+these(?:\s+conditions)?|all\s+of\s+the\s+following)\s*:\s*/i);
    if (allColon) {
      cursor = cursor.slice(allColon[0].length).trim();
      return parseListBlock('all', expectedCount);
    }

    // 7. "any one of these: ..." / "any of these: ..."
    const anyColon = cursor.match(
      /^(?:any(?:\s+one)?\s+of\s+these(?:\s+conditions)?|any(?:\s+one)?\s+of\s+the\s+following|at\s+least\s+one\s+of\s+these(?:\s+conditions)?)\s*:\s*/i
    );
    if (anyColon) {
      cursor = cursor.slice(anyColon[0].length).trim();
      return parseListBlock('any', expectedCount);
    }

    return parseLeafAtom();
  }

  function parseListBlock(kind, countLimit) {
    const items = [];
    while (cursor.length > 0) {
      items.push(parseGroupOrAtom(null));
      if (countLimit !== null && items.length >= countLimit) break;
      if (!cursor) break;

      if (kind === 'all') {
        if (/^(?:,\s*and\s+on\s+top\s+of\s+(?:both\s+of\s+those|all\s+of\s+those|that)\b|,\s*and\b|\s+and\b|,\s*|;\s*)/i.test(cursor)) {
          // If inside an outer `or`, do not consume `, or`!
          if (/^(?:,\s*)?or\b/i.test(cursor)) break;
          stripLeadingConnector();
        } else {
          break;
        }
      } else {
        if (/^(?:,\s*or\b|\s+or\b|,\s*|;\s*)/i.test(cursor)) {
          if (/^(?:,\s*)?and\b/i.test(cursor)) break;
          stripLeadingConnector();
        } else {
          break;
        }
      }
    }
    return { [kind]: items };
  }

  // Parse top-level expression (may be sequence joined by `, and` or `, or` without outer keyword)
  const first = parseGroupOrAtom(null);
  skipWsAndPunct();
  if (!cursor) {
    return first;
  }

  // Top-level flat chaining (all `and` or all `or`)
  const items = [first];
  let mode = null;

  while (cursor.length > 0) {
    const isOr = /^(?:,\s*)?or\b/i.test(cursor);
    const isAnd = /^(?:,\s*and\b|\s+and\b|,\s*)/i.test(cursor);
    if (!isOr && !isAnd) break;

    const currentConn = isOr ? 'any' : 'all';
    if (mode === null) mode = currentConn;
    stripLeadingConnector();
    items.push(parseGroupOrAtom(null));
    skipWsAndPunct();
  }

  if (cursor.length > 0) {
    throw new CompilationError(
      `Unparsed trailing condition text: "${unmaskStrings(cursor, strings)}"`,
      { trailing: unmaskStrings(cursor, strings) }
    );
  }

  // Flatten if first was same type? Keep exact structure or wrap in { [mode]: items }
  if (items.length === 1) return items[0];
  return { [mode || 'all']: items };
}

/**
 * Compile a single Night Watch rule { id, priority, enabled, text }.
 */
function compileRule(rule) {
  if (!rule || typeof rule !== 'object' || typeof rule.text !== 'string') {
    throw new CompilationError('Rule is missing text field', { id: rule && rule.id });
  }
  const { masked: strMasked, strings } = maskQuotedStrings(rule.text);
  const { masked: fullMasked, descriptors } = maskDescriptorParens(strMasked);
  const { conditionText, then: thenClause, stop } = splitConditionAndOutcome(fullMasked);
  const when = parseConditionTree(conditionText, strings, descriptors);

  return {
    id: rule.id,
    priority: rule.priority,
    enabled: rule.enabled !== false,
    when,
    then: thenClause,
    stop
  };
}

/**
 * Compile an entire ruleset ({ version, default, rules }) and sort enabled rules by priority + code-point id.
 */
function compileRuleset(ruleset) {
  if (!ruleset || typeof ruleset !== 'object' || !Array.isArray(ruleset.rules)) {
    throw new CompilationError('Invalid ruleset structure');
  }

  const compiledRules = ruleset.rules.map((r) => compileRule(r));
  const enabledSorted = compiledRules
    .filter((r) => r.enabled)
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority - b.priority;
      return compareCodePoints(String(a.id), String(b.id));
    });

  return {
    version: ruleset.version || 'unknown',
    default: {
      decision: ruleset.default && VALID_DECISIONS.has(ruleset.default.decision) ? ruleset.default.decision : 'APPROVE',
      reason: ruleset.default && VALID_REASONS.has(ruleset.default.reason) ? ruleset.default.reason : 'NONE'
    },
    compiledRules,
    enabledSorted
  };
}

module.exports = {
  CompilationError,
  compileRule,
  compileRuleset
};
