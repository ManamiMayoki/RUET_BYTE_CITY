const { validateEventPayload } = require('../models/EventValidator');
const { compileRuleset, CompilationError } = require('./ruleCompiler');
const { computeFactsForEvent } = require('./featureEngine');
const { evaluateRuleset } = require('./ruleEvaluator');
const { MONEY_IN_TYPES, MONEY_OUT_TYPES } = require('./keywordCatalog');
const { parseTimestamp } = require('../utils/time');
const { deepEqualCanonical, cloneJson } = require('../utils/canonical');

const ACK_BODY = Object.freeze({
  decision: 'ACK',
  reason_codes: ['NONE'],
  matched_rules: [],
  actions: []
});

function buildExplanation({ decision, reason_codes, matched_rules, actions, facts, systemStep }) {
  if (systemStep) {
    return `${decision} (${reason_codes.join(', ')}) at ${systemStep}.`;
  }
  const factEntries = Object.entries(facts || {}).map(([k, v]) => `${k}=${JSON.stringify(v)}`);
  const rulePart = matched_rules.length > 0 ? `by ${matched_rules.join(', ')}` : 'by ruleset default';
  const freezePart = actions.length > 0 ? '; froze source account' : '';
  const factsPart = factEntries.length > 0 ? `; facts: ${factEntries.join(', ')}` : '';
  return `${decision} ${rulePart} (${reason_codes.join(', ')})${freezePart}${factsPart}.`;
}

class NightWatchEngine {
  constructor(options = {}) {
    this.sessions = new Map();
    this.sessionModel = options.sessionModel || null;
    this.persistAsync = Boolean(options.persistAsync);
    this.maxBufferedWaitMs = typeof options.maxBufferedWaitMs === 'number' ? options.maxBufferedWaitMs : 6500;
  }

  /**
   * Hydrate persisted sessions on boot (for CRUD continuity across restarts).
   */
  hydrateFromSnapshots(snapshots = []) {
    for (const snap of snapshots) {
      if (!snap || !snap.session_id || !snap.config) continue;
      const session = this._createSessionShell(snap.session_id, snap.config, snap.label, snap.notes);
      session.nextExpectedSeq = snap.nextExpectedSeq || 1;
      session.ended = Boolean(snap.ended);
      session.createdAt = snap.createdAt || new Date().toISOString();
      session.updatedAt = snap.updatedAt || session.createdAt;

      if (Array.isArray(snap.accounts)) {
        session.accounts.clear();
        for (const a of snap.accounts) {
          session.accounts.set(a.account_id, { ...a });
        }
      }
      if (Array.isArray(snap.frozenAccounts)) {
        session.frozenAccounts = new Set(snap.frozenAccounts);
      }
      if (Array.isArray(snap.confirmedFraudPayees)) {
        session.confirmedFraudPayees = new Set(snap.confirmedFraudPayees);
      }
      if (snap.holdsByHour && typeof snap.holdsByHour === 'object') {
        session.holdsByHour = new Map(Object.entries(snap.holdsByHour));
      }
      if (Array.isArray(snap.openHolds)) {
        for (const h of snap.openHolds) {
          session.openHolds.set(h.seq, { ...h });
        }
      }
      if (Array.isArray(snap.skippedSeqs)) {
        session.skippedSeqs = new Set(snap.skippedSeqs);
      }
      if (Array.isArray(snap.history)) {
        for (const ev of snap.history) {
          const tsMeta = parseTimestamp(ev.ts);
          const item = { ...ev, _epochMs: tsMeta ? tsMeta.epochMs : 0 };
          session.history.push(item);
          session.historyBySeq.set(ev.seq, item);
        }
      }
      if (Array.isArray(snap.storedResponses)) {
        for (const r of snap.storedResponses) {
          session.storedResponses.set(r.seq, {
            payload: r.payload,
            status: r.status,
            body: r.body
          });
        }
      }
      if (snap.activeRuleset && snap.activeRuleset.rawRuleset) {
        try {
          const compiled = compileRuleset(snap.activeRuleset.rawRuleset);
          session.activeRuleset = { ...compiled, rawRuleset: snap.activeRuleset.rawRuleset };
        } catch (_err) {
          session.activeRuleset = {
            version: snap.activeRuleset.version || 'unknown',
            default: snap.activeRuleset.default || { decision: 'APPROVE', reason: 'NONE' },
            compiledRules: [],
            enabledSorted: [],
            rawRuleset: snap.activeRuleset.rawRuleset
          };
        }
      }

      this.sessions.set(snap.session_id, session);
    }
  }

  _createSessionShell(sessionId, config, label = '', notes = '') {
    const accounts = new Map();
    for (const a of config.accounts) {
      accounts.set(a.account_id, {
        account_id: a.account_id,
        customer_id: a.customer_id,
        balance: a.balance,
        opening_balance: a.balance
      });
    }

    const now = new Date().toISOString();
    return {
      session_id: sessionId,
      label: label || `Night ${sessionId}`,
      notes: notes || '',
      config: cloneJson(config),
      accounts,
      frozenAccounts: new Set(),
      confirmedFraudPayees: new Set(),
      holdsByHour: new Map(),
      openHolds: new Map(),
      history: [],
      historyBySeq: new Map(),
      activeRuleset: {
        version: config.rules ? config.rules.version : 'empty',
        default: (config.rules && config.rules.default) || { decision: 'APPROVE', reason: 'NONE' },
        compiledRules: [],
        enabledSorted: [],
        rawRuleset: config.rules ? cloneJson(config.rules) : null
      },
      nextExpectedSeq: 1,
      storedResponses: new Map(),
      skippedSeqs: new Set(),
      pendingBuffer: new Map(),
      gapTimer: null,
      gapTimerSeq: null,
      ended: false,
      createdAt: now,
      updatedAt: now
    };
  }

  getSession(sessionId) {
    return this.sessions.get(sessionId) || null;
  }

  listSessionSnapshots() {
    return Array.from(this.sessions.values()).map((s) => this.toSnapshot(s));
  }

  getSessionSnapshot(sessionId) {
    const s = this.sessions.get(sessionId);
    return s ? this.toSnapshot(s) : null;
  }

  toSnapshot(session) {
    const eventsSummary = [];
    for (const [seq, rec] of Array.from(session.storedResponses.entries()).sort((a, b) => a[0] - b[0])) {
      eventsSummary.push({
        seq,
        type: rec.payload.type,
        ts: rec.payload.ts,
        received_at: rec.payload.received_at,
        account_id: rec.payload.account_id || null,
        amount: rec.payload.amount || null,
        status: rec.status,
        body: cloneJson(rec.body),
        payload: cloneJson(rec.payload)
      });
    }

    return {
      session_id: session.session_id,
      label: session.label,
      notes: session.notes,
      ended: session.ended,
      nextExpectedSeq: session.nextExpectedSeq,
      pendingSeqs: Array.from(session.pendingBuffer.keys()).sort((a, b) => a - b),
      skippedSeqs: Array.from(session.skippedSeqs).sort((a, b) => a - b),
      config: cloneJson(session.config),
      accounts: Array.from(session.accounts.values()).map((a) => ({ ...a })),
      frozenAccounts: Array.from(session.frozenAccounts),
      confirmedFraudPayees: Array.from(session.confirmedFraudPayees),
      holdsByHour: Object.fromEntries(session.holdsByHour.entries()),
      openHolds: Array.from(session.openHolds.values()).map((h) => ({ ...h })),
      activeRuleset: {
        version: session.activeRuleset.version,
        default: cloneJson(session.activeRuleset.default),
        compiledRules: cloneJson(session.activeRuleset.compiledRules),
        rawRuleset: cloneJson(session.activeRuleset.rawRuleset)
      },
      history: session.history.map((ev) => {
        const copy = { ...ev };
        delete copy._epochMs;
        return copy;
      }),
      storedResponses: Array.from(session.storedResponses.entries()).map(([seq, rec]) => ({
        seq,
        payload: cloneJson(rec.payload),
        status: rec.status,
        body: cloneJson(rec.body)
      })),
      events: eventsSummary,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt
    };
  }

  updateSessionMeta(sessionId, patch) {
    const s = this.sessions.get(sessionId);
    if (!s) return null;
    if (patch.label !== undefined) s.label = String(patch.label);
    if (patch.notes !== undefined) s.notes = String(patch.notes);
    s.updatedAt = new Date().toISOString();
    if (this.sessionModel && this.persistAsync) {
      this.sessionModel.upsertSnapshot(this.toSnapshot(s)).catch(() => {});
    }
    return this.toSnapshot(s);
  }

  deleteSession(sessionId) {
    const s = this.sessions.get(sessionId);
    if (!s) return false;
    if (s.gapTimer) {
      clearTimeout(s.gapTimer);
      s.gapTimer = null;
    }
    for (const entry of s.pendingBuffer.values()) {
      for (const waiter of entry.waiters) {
        waiter.resolve({ status: 409, body: { error: 'SESSION_DELETED' } });
      }
    }
    s.pendingBuffer.clear();
    this.sessions.delete(sessionId);
    return true;
  }

  shutdown() {
    for (const sessionId of Array.from(this.sessions.keys())) {
      const s = this.sessions.get(sessionId);
      if (s && s.gapTimer) {
        clearTimeout(s.gapTimer);
        s.gapTimer = null;
      }
    }
  }

  _persistSession(session) {
    if (this.sessionModel && this.persistAsync) {
      this.sessionModel.upsertSnapshot(this.toSnapshot(session)).catch(() => {});
    }
  }

  /**
   * Main /decide entry point: validates, handles idempotency, out-of-order buffering,
   * gap timeouts, rule compilation, and exact decision pipeline.
   */
  async processEvent(event) {
    const validation = validateEventPayload(event, (id) => this.sessions.get(id));
    if (!validation.valid) {
      return { status: validation.status, body: { error: validation.error } };
    }

    // Special handling for SESSION_START
    if (event.type === 'SESSION_START') {
      const existing = this.sessions.get(event.session_id);
      if (existing) {
        const stored = existing.storedResponses.get(event.seq);
        if (stored) {
          if (deepEqualCanonical(stored.payload, event)) {
            return { status: stored.status, body: cloneJson(stored.body) };
          }
          return { status: 409, body: { error: 'PAYLOAD_MISMATCH' } };
        }
        return { status: 409, body: { error: 'PAYLOAD_MISMATCH' } };
      }

      if (event.seq !== 1) {
        return { status: 400, body: { error: 'INVALID_FIELD' } };
      }

      const session = this._createSessionShell(event.session_id, event.config);
      let resp;
      try {
        const compiled = compileRuleset(event.config.rules);
        session.activeRuleset = { ...compiled, rawRuleset: cloneJson(event.config.rules) };
        resp = { status: 200, body: cloneJson(ACK_BODY) };
      } catch (err) {
        if (err instanceof CompilationError || err.code === 'COMPILATION_FAILED') {
          // Rule Language §1.8: failed SESSION_START still creates night with config & accounts, no rules
          session.activeRuleset = {
            version: event.config.rules.version,
            default: cloneJson(event.config.rules.default),
            compiledRules: [],
            enabledSorted: [],
            rawRuleset: cloneJson(event.config.rules)
          };
          resp = { status: 422, body: { error: 'COMPILATION_FAILED' } };
        } else {
          throw err;
        }
      }

      const tsMeta = parseTimestamp(event.ts);
      const histItem = { ...cloneJson(event), _epochMs: tsMeta.epochMs };
      session.history.push(histItem);
      session.historyBySeq.set(event.seq, histItem);
      session.storedResponses.set(event.seq, {
        payload: cloneJson(event),
        status: resp.status,
        body: cloneJson(resp.body)
      });
      session.nextExpectedSeq = 2;
      session.updatedAt = new Date().toISOString();
      this.sessions.set(event.session_id, session);
      this._persistSession(session);
      return { status: resp.status, body: cloneJson(resp.body) };
    }

    const session = this.sessions.get(event.session_id);
    if (!session) {
      return { status: 400, body: { error: 'UNKNOWN_SESSION' } };
    }

    // 1. Check already-processed seq (idempotency / payload mismatch)
    if (session.storedResponses.has(event.seq)) {
      const stored = session.storedResponses.get(event.seq);
      if (deepEqualCanonical(stored.payload, event)) {
        return { status: stored.status, body: cloneJson(stored.body) };
      }
      return { status: 409, body: { error: 'PAYLOAD_MISMATCH' } };
    }

    // 2. Check stale / skipped seq
    if (session.skippedSeqs.has(event.seq) || event.seq < session.nextExpectedSeq) {
      return { status: 409, body: { error: 'STALE_SEQ' } };
    }

    // 3. Check currently buffered out-of-order seq
    if (session.pendingBuffer.has(event.seq)) {
      const pending = session.pendingBuffer.get(event.seq);
      if (!deepEqualCanonical(pending.payload, event)) {
        return { status: 409, body: { error: 'PAYLOAD_MISMATCH' } };
      }
      return new Promise((resolve, reject) => {
        pending.waiters.push({ resolve, reject });
      });
    }

    // 4. Enqueue event into pendingBuffer and drain in seq order
    return new Promise((resolve, reject) => {
      session.pendingBuffer.set(event.seq, {
        payload: cloneJson(event),
        arrivedAt: Date.now(),
        waiters: [{ resolve, reject }]
      });
      this._drainSessionQueue(session);
    });
  }

  _drainSessionQueue(session) {
    let processedAny = false;

    while (session.pendingBuffer.has(session.nextExpectedSeq)) {
      if (session.gapTimer) {
        clearTimeout(session.gapTimer);
        session.gapTimer = null;
        session.gapTimerSeq = null;
      }

      const seq = session.nextExpectedSeq;
      const entry = session.pendingBuffer.get(seq);
      session.pendingBuffer.delete(seq);

      const resp = this._executeEventInOrder(session, entry.payload);
      session.storedResponses.set(seq, {
        payload: cloneJson(entry.payload),
        status: resp.status,
        body: cloneJson(resp.body)
      });
      session.nextExpectedSeq += 1;
      session.updatedAt = new Date().toISOString();
      processedAny = true;

      for (const waiter of entry.waiters) {
        waiter.resolve({ status: resp.status, body: cloneJson(resp.body) });
      }
    }

    if (processedAny) {
      this._persistSession(session);
    }

    if (session.pendingBuffer.size > 0) {
      this._ensureGapTimer(session);
    }
  }

  _ensureGapTimer(session) {
    if (session.gapTimer && session.gapTimerSeq === session.nextExpectedSeq) {
      return;
    }
    if (session.gapTimer) {
      clearTimeout(session.gapTimer);
      session.gapTimer = null;
    }

    const missingSeq = session.nextExpectedSeq;
    const baseGapMs = session.config.gap_timeout_ms;

    // Prevent buffered requests from ever hitting the 8s HTTP timeout if multiple consecutive seqs were dropped
    let earliestArrival = Date.now();
    for (const entry of session.pendingBuffer.values()) {
      if (entry.arrivedAt < earliestArrival) earliestArrival = entry.arrivedAt;
    }
    const elapsed = Date.now() - earliestArrival;
    const remainingBudget = Math.max(0, this.maxBufferedWaitMs - elapsed);
    const delayMs = Math.min(baseGapMs, remainingBudget);

    session.gapTimerSeq = missingSeq;
    session.gapTimer = setTimeout(() => {
      session.gapTimer = null;
      session.gapTimerSeq = null;
      if (session.nextExpectedSeq === missingSeq && !session.pendingBuffer.has(missingSeq)) {
        session.skippedSeqs.add(missingSeq);
        session.nextExpectedSeq += 1;
        session.updatedAt = new Date().toISOString();
        this._persistSession(session);
        this._drainSessionQueue(session);
      }
    }, delayMs);
  }

  _recordHistory(session, event) {
    const tsMeta = parseTimestamp(event.ts);
    const item = { ...cloneJson(event), _epochMs: tsMeta.epochMs };
    session.history.push(item);
    session.historyBySeq.set(event.seq, item);
  }

  _executeEventInOrder(session, event) {
    if (event.type === 'RULES_UPDATE') {
      try {
        const compiled = compileRuleset(event.rules);
        session.activeRuleset = { ...compiled, rawRuleset: cloneJson(event.rules) };
        this._recordHistory(session, event);
        return { status: 200, body: cloneJson(ACK_BODY) };
      } catch (err) {
        if (err instanceof CompilationError || err.code === 'COMPILATION_FAILED') {
          // §1.8: previous ruleset stays in force
          return { status: 422, body: { error: 'COMPILATION_FAILED' } };
        }
        throw err;
      }
    }

    if (event.type === 'SESSION_END') {
      session.ended = true;
      this._recordHistory(session, event);
      return { status: 200, body: cloneJson(ACK_BODY) };
    }

    if (event.type === 'ANALYST_VERDICT') {
      const refEvent = session.historyBySeq.get(event.ref_seq);
      if (refEvent && refEvent.type === 'TRANSFER' && event.verdict === 'FRAUD' && refEvent.counterparty) {
        session.confirmedFraudPayees.add(refEvent.counterparty.account_id);
      }

      const hold = session.openHolds.get(event.ref_seq);
      if (hold && !hold.resolved) {
        hold.resolved = true;
        hold.verdict = event.verdict;
        if (event.verdict === 'FRAUD') {
          const senderAcct = session.accounts.get(hold.account_id);
          if (senderAcct) senderAcct.balance += hold.amount;
        } else if (event.verdict === 'LEGIT') {
          if (hold.type === 'TRANSFER' && hold.rail === 'INTERNAL' && hold.counterparty_account_id) {
            const recvAcct = session.accounts.get(hold.counterparty_account_id);
            if (recvAcct) recvAcct.balance += hold.amount;
          }
        }
      }

      this._recordHistory(session, event);
      return { status: 200, body: cloneJson(ACK_BODY) };
    }

    // Non-money events
    if (!MONEY_IN_TYPES.has(event.type) && !MONEY_OUT_TYPES.has(event.type)) {
      this._recordHistory(session, event);
      return { status: 200, body: cloneJson(ACK_BODY) };
    }

    const acct = session.accounts.get(event.account_id);

    // Step 1: Money coming in
    if (MONEY_IN_TYPES.has(event.type)) {
      acct.balance += event.amount;
      this._recordHistory(session, event);
      return {
        status: 200,
        body: {
          decision: 'APPROVE',
          reason_codes: ['NONE'],
          matched_rules: [],
          actions: [],
          balance_after: acct.balance,
          explanation: buildExplanation({
            decision: 'APPROVE',
            reason_codes: ['NONE'],
            matched_rules: [],
            actions: [],
            systemStep: 'Step 1 (Money incoming)'
          })
        }
      };
    }

    // Step 2: Frozen account
    if (session.frozenAccounts.has(event.account_id)) {
      this._recordHistory(session, event);
      return {
        status: 200,
        body: {
          decision: 'DECLINE',
          reason_codes: ['ACCOUNT_FROZEN'],
          matched_rules: [],
          actions: [],
          balance_after: acct.balance,
          explanation: buildExplanation({
            decision: 'DECLINE',
            reason_codes: ['ACCOUNT_FROZEN'],
            matched_rules: [],
            actions: [],
            systemStep: 'Step 2 (Frozen account)'
          })
        }
      };
    }

    // Step 3: Funds check
    if (acct.balance < event.amount) {
      this._recordHistory(session, event);
      return {
        status: 200,
        body: {
          decision: 'DECLINE',
          reason_codes: ['INSUFFICIENT_FUNDS'],
          matched_rules: [],
          actions: [],
          balance_after: acct.balance,
          explanation: buildExplanation({
            decision: 'DECLINE',
            reason_codes: ['INSUFFICIENT_FUNDS'],
            matched_rules: [],
            actions: [],
            systemStep: 'Step 3 (Insufficient funds)'
          })
        }
      };
    }

    // Step 4: Rule engine
    const { facts, resolveFact } = computeFactsForEvent(
      event,
      session,
      session.activeRuleset.enabledSorted
    );
    const evalResult = evaluateRuleset(session.activeRuleset, resolveFact);

    // Step 5: Hold capacity
    let finalDecision = evalResult.decision;
    let finalReasons = evalResult.reason_codes;
    if (finalDecision === 'HOLD') {
      const tsMeta = parseTimestamp(event.ts);
      const usedHolds = session.holdsByHour.get(tsMeta.dhakaHourKey) || 0;
      if (usedHolds >= session.config.hold_capacity_per_hour) {
        finalDecision = 'APPROVE';
        finalReasons = ['HOLD_CAPACITY_EXCEEDED'];
      } else {
        session.holdsByHour.set(tsMeta.dhakaHourKey, usedHolds + 1);
      }
    }

    // Step 6: Freeze
    const actions = [];
    if (finalDecision === 'DECLINE' && evalResult.shouldFreeze) {
      actions.push({ type: 'FREEZE', account_id: event.account_id });
      session.frozenAccounts.add(event.account_id);
    }

    // Step 7: Apply money effect and store
    if (finalDecision === 'APPROVE') {
      acct.balance -= event.amount;
      if (event.type === 'TRANSFER' && event.rail === 'INTERNAL') {
        const recvAcct = session.accounts.get(event.counterparty.account_id);
        if (recvAcct) recvAcct.balance += event.amount;
      }
    } else if (finalDecision === 'HOLD') {
      acct.balance -= event.amount;
      session.openHolds.set(event.seq, {
        seq: event.seq,
        account_id: event.account_id,
        amount: event.amount,
        type: event.type,
        rail: event.rail || null,
        counterparty_account_id: event.counterparty ? event.counterparty.account_id : null,
        resolved: false,
        verdict: null
      });
    }

    this._recordHistory(session, event);

    return {
      status: 200,
      body: {
        decision: finalDecision,
        reason_codes: finalReasons,
        matched_rules: evalResult.matched_rules,
        actions,
        balance_after: acct.balance,
        facts,
        explanation: buildExplanation({
          decision: finalDecision,
          reason_codes: finalReasons,
          matched_rules: evalResult.matched_rules,
          actions,
          facts
        })
      }
    };
  }
}

module.exports = {
  NightWatchEngine,
  ACK_BODY
};
