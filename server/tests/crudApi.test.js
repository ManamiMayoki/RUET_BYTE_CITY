const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const path = require('path');
const fsp = require('fs/promises');
const { createApp } = require('../src/app');

describe('MVC REST API & Full CRUD Integration Tests', () => {
  let server;
  let baseUrl;
  let tmpDir;
  let appBundle;

  before(async () => {
    tmpDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'nw-test-'));
    appBundle = await createApp({ dataDir: tmpDir, logLevel: 'silent' });
    await new Promise((resolve) => {
      server = appBundle.app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(async () => {
    appBundle.engine.shutdown();
    await new Promise((resolve) => server.close(resolve));
    await fsp.rm(tmpDir, { recursive: true, force: true });
  });

  it('serves GET /health -> {"status":"ok"} and handles POST /decide malformed JSON', async () => {
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: 'ok' });

    const badJsonRes = await fetch(`${baseUrl}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json'
    });
    assert.equal(badJsonRes.status, 400);
    assert.deepEqual(await badJsonRes.json(), { error: 'MALFORMED_JSON' });

    const arrJsonRes = await fetch(`${baseUrl}/decide`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '[1, 2, 3]'
    });
    assert.equal(arrJsonRes.status, 400);
    assert.deepEqual(await arrJsonRes.json(), { error: 'MALFORMED_JSON' });
  });

  it('runs GET /api/night0 and POST /api/night0/run with 100% pass', async () => {
    const getRes = await fetch(`${baseUrl}/api/night0`);
    assert.equal(getRes.status, 200);
    const night0 = await getRes.json();
    assert.equal(night0.night, 'P-03');

    const runRes = await fetch(`${baseUrl}/api/night0/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oooStaggerMs: 10 })
    });
    assert.equal(runRes.status, 200);
    const report = await runRes.json();
    assert.equal(report.passed, true);
    assert.equal(report.passedChecks, report.totalChecks);
  });

  it('supports full CRUD for /api/rulesets and rule compilation preview', async () => {
    // CREATE
    const createRes = await fetch(`${baseUrl}/api/rulesets`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'CRUD Test Ruleset',
        version: 'R-CRUD-1',
        description: 'Testing ruleset CRUD',
        default: { decision: 'APPROVE', reason: 'NONE' },
        rules: [
          {
            id: 'R-C1',
            priority: 10,
            enabled: true,
            text: 'If the amount is 25000 Taka or more, then hold it for the analysts as card testing, and keep checking the rest.'
          }
        ]
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.id);
    assert.ok(created.compiledPreview);

    // READ LIST & SINGLE
    const listRes = await fetch(`${baseUrl}/api/rulesets`);
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.ok(listData.rulesets.some((r) => r.id === created.id));

    const getRes = await fetch(`${baseUrl}/api/rulesets/${created.id}`);
    assert.equal(getRes.status, 200);
    assert.equal((await getRes.json()).version, 'R-CRUD-1');

    // UPDATE (PATCH)
    const patchRes = await fetch(`${baseUrl}/api/rulesets/${created.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'CRUD Updated Ruleset', version: 'R-CRUD-2' })
    });
    assert.equal(patchRes.status, 200);
    const updated = await patchRes.json();
    assert.equal(updated.name, 'CRUD Updated Ruleset');
    assert.equal(updated.version, 'R-CRUD-2');

    // COMPILE ENDPOINT
    const compRes = await fetch(`${baseUrl}/api/rulesets/compile`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'R-TMP',
        text: 'If the payee has been confirmed as a fraudster, then decline it as mule activity, freeze the account, and don\'t check any further rules.'
      })
    });
    assert.equal(compRes.status, 200);
    const compBody = await compRes.json();
    assert.equal(compBody.valid, true);
    assert.equal(compBody.compiledRule.when.fact, 'counterparty.confirmed_fraud');

    // DELETE
    const delRes = await fetch(`${baseUrl}/api/rulesets/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/rulesets/${created.id}`)).status, 404);
  });

  it('supports full CRUD for /api/sessions and event dispatch', async () => {
    const createRes = await fetch(`${baseUrl}/api/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        session_id: 'S-CRUD-1',
        label: 'CRUD Session',
        hold_capacity_per_hour: 3,
        accounts: [{ account_id: 'A-900', customer_id: 'C-900', balance: 40000 }],
        rulesetId: 'rs-bytecity-shield'
      })
    });
    assert.equal(createRes.status, 201);

    const dispatchRes = await fetch(`${baseUrl}/api/sessions/S-CRUD-1/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'BILL_PAY',
        customer: {
          id: 'C-900',
          segment: 'GENERAL',
          age_band: '26-35',
          account_age_days: 200,
          last_active_days: 1,
          avg_monthly_out: 10000,
          home_geo: 'Dhaka'
        },
        account_id: 'A-900',
        amount: 2000,
        biller_category: 'ELECTRICITY'
      })
    });
    assert.equal(dispatchRes.status, 200);
    const dispData = await dispatchRes.json();
    assert.equal(dispData.response.decision, 'APPROVE');
    assert.equal(dispData.response.balance_after, 38000);

    const patchRes = await fetch(`${baseUrl}/api/sessions/S-CRUD-1`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ label: 'Updated CRUD Session', notes: 'Verified' })
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).label, 'Updated CRUD Session');

    const delRes = await fetch(`${baseUrl}/api/sessions/S-CRUD-1`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
    assert.equal((await fetch(`${baseUrl}/api/sessions/S-CRUD-1`)).status, 404);
  });

  it('supports full CRUD for /api/scenarios and running custom scenarios', async () => {
    const createRes = await fetch(`${baseUrl}/api/scenarios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Custom Smoke Night',
        night: 'C-01',
        deliveries: [
          {
            wave: 'seq',
            status: 200,
            body: { decision: 'ACK', reason_codes: ['NONE'], matched_rules: [], actions: [] },
            event: {
              session_id: 'S-C01',
              seq: 1,
              type: 'SESSION_START',
              ts: '2026-12-10T22:00:00+06:00',
              received_at: '2026-12-10T22:00:00+06:00',
              config: {
                night_start: '2026-12-10T22:00:00+06:00',
                night_end: '2026-12-11T04:00:00+06:00',
                hold_capacity_per_hour: 2,
                gap_timeout_ms: 1000,
                accounts: [{ account_id: 'A-1', customer_id: 'C-1', balance: 10000 }],
                rules: { version: 'R-1', default: { decision: 'APPROVE', reason: 'NONE' }, rules: [] }
              }
            }
          }
        ]
      })
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    const runRes = await fetch(`${baseUrl}/api/scenarios/${created.id}/run`, { method: 'POST' });
    assert.equal(runRes.status, 200);
    const report = await runRes.json();
    assert.equal(report.passed, true);

    const patchRes = await fetch(`${baseUrl}/api/scenarios/${created.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Custom Smoke Night v2',
        deliveries: created.deliveries
      })
    });
    assert.equal(patchRes.status, 200);
    assert.equal((await patchRes.json()).name, 'Custom Smoke Night v2');

    const delRes = await fetch(`${baseUrl}/api/scenarios/${created.id}`, { method: 'DELETE' });
    assert.equal(delRes.status, 200);
  });
});
