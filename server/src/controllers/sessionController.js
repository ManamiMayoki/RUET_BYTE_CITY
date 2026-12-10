const crypto = require('crypto');

function nowDhakaIso() {
  const now = new Date(Date.now() + 6 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getUTCFullYear()}-${pad(now.getUTCMonth() + 1)}-${pad(now.getUTCDate())}T${pad(
    now.getUTCHours()
  )}:${pad(now.getUTCMinutes())}:${pad(now.getUTCSeconds())}+06:00`;
}

function addMinutesDhakaIso(baseIso, mins) {
  const baseMs = Date.parse(baseIso);
  const target = new Date(baseMs + mins * 60000 + 6 * 3600 * 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${target.getUTCFullYear()}-${pad(target.getUTCMonth() + 1)}-${pad(target.getUTCDate())}T${pad(
    target.getUTCHours()
  )}:${pad(target.getUTCMinutes())}:${pad(target.getUTCSeconds())}+06:00`;
}

function createSessionController(engine, sessionModel, rulesetModel) {
  return {
    list(_req, res) {
      const sessions = engine.listSessionSnapshots();
      return res.status(200).json({ sessions, count: sessions.length });
    },

    getById(req, res) {
      const snap = engine.getSessionSnapshot(req.params.id);
      if (!snap) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
      }
      return res.status(200).json(snap);
    },

    async create(req, res, next) {
      try {
        const body = req.body || {};
        if (typeof body !== 'object' || Array.isArray(body)) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Body must be a JSON object' });
        }

        // Accept either raw SESSION_START event or ergonomic workspace creation payload
        let startEvent;
        if (body.type === 'SESSION_START') {
          startEvent = body;
        } else {
          const sessionId = body.session_id || `S-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
          if (engine.getSession(sessionId)) {
            return res.status(409).json({ error: 'CONFLICT', message: `Session "${sessionId}" already exists` });
          }

          let rulesPayload = body.rules;
          if (!rulesPayload && body.rulesetId) {
            const rs = rulesetModel.findById(body.rulesetId);
            if (!rs) {
              return res.status(404).json({ error: 'NOT_FOUND', message: `Ruleset "${body.rulesetId}" not found` });
            }
            rulesPayload = {
              version: rs.version,
              default: rs.default,
              rules: rs.rules
            };
          }
          if (!rulesPayload) {
            rulesPayload = {
              version: 'R-CUSTOM-1',
              default: { decision: 'APPROVE', reason: 'NONE' },
              rules: []
            };
          }

          const ts = body.ts || nowDhakaIso();
          const accounts = Array.isArray(body.accounts) && body.accounts.length > 0
            ? body.accounts
            : [{ account_id: 'A-101', customer_id: 'C-101', balance: 100000 }];

          startEvent = {
            session_id: sessionId,
            seq: 1,
            type: 'SESSION_START',
            ts,
            received_at: body.received_at || ts,
            config: {
              night_start: body.night_start || ts,
              night_end: body.night_end || addMinutesDhakaIso(ts, 360),
              hold_capacity_per_hour: body.hold_capacity_per_hour ?? 5,
              gap_timeout_ms: body.gap_timeout_ms ?? 1500,
              accounts,
              rules: rulesPayload
            }
          };
        }

        const result = await engine.processEvent(startEvent);
        if (result.status >= 400 && result.status !== 422) {
          return res.status(result.status).json(result.body);
        }

        if (body.label || body.notes) {
          engine.updateSessionMeta(startEvent.session_id, {
            label: body.label,
            notes: body.notes
          });
        }

        const snap = engine.getSessionSnapshot(startEvent.session_id);
        await sessionModel.upsertSnapshot(snap);
        return res.status(result.status === 422 ? 422 : 201).json({
          session: snap,
          decisionResponse: result.body
        });
      } catch (err) {
        return next(err);
      }
    },

    async update(req, res, next) {
      try {
        const sessionId = req.params.id;
        const body = req.body;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Body must be a JSON object' });
        }

        const existing = engine.getSession(sessionId);
        if (!existing) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
        }

        if (body.label !== undefined || body.notes !== undefined) {
          engine.updateSessionMeta(sessionId, {
            label: body.label,
            notes: body.notes
          });
        }

        // Optional live rules push via PUT/PATCH
        if (body.rules) {
          const ts = body.ts || nowDhakaIso();
          const updateEvent = {
            session_id: sessionId,
            seq: existing.nextExpectedSeq,
            type: 'RULES_UPDATE',
            ts,
            received_at: ts,
            rules: body.rules
          };
          const result = await engine.processEvent(updateEvent);
          if (result.status >= 400) {
            return res.status(result.status).json(result.body);
          }
        }

        const snap = engine.getSessionSnapshot(sessionId);
        await sessionModel.upsertSnapshot(snap);
        return res.status(200).json(snap);
      } catch (err) {
        return next(err);
      }
    },

    async dispatchEvent(req, res, next) {
      try {
        const sessionId = req.params.id;
        const existing = engine.getSession(sessionId);
        if (!existing) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
        }

        const body = req.body;
        if (!body || typeof body !== 'object' || Array.isArray(body)) {
          return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Event body must be a JSON object' });
        }

        const lastTs = existing.history.length > 0
          ? existing.history[existing.history.length - 1].ts
          : existing.config.night_start;
        const nextTs = body.ts || addMinutesDhakaIso(lastTs, 1);

        const eventPayload = {
          ...body,
          session_id: body.session_id || sessionId,
          seq: body.seq !== undefined ? body.seq : existing.nextExpectedSeq,
          ts: nextTs,
          received_at: body.received_at || nextTs
        };

        const result = await engine.processEvent(eventPayload);
        const snap = engine.getSessionSnapshot(sessionId);
        if (snap) {
          await sessionModel.upsertSnapshot(snap);
        }

        return res.status(result.status).json({
          status: result.status,
          response: result.body,
          session: snap
        });
      } catch (err) {
        return next(err);
      }
    },

    async remove(req, res, next) {
      try {
        const sessionId = req.params.id;
        const deletedEngine = engine.deleteSession(sessionId);
        const deletedDb = await sessionModel.remove(sessionId);
        if (!deletedEngine && !deletedDb) {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Session not found' });
        }
        return res.status(200).json({ deleted: true, session_id: sessionId });
      } catch (err) {
        return next(err);
      }
    }
  };
}

module.exports = { createSessionController };
