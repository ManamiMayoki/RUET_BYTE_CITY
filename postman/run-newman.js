const fs = require('fs');
const fsp = require('fs/promises');
const path = require('path');
const os = require('os');

const ROOT_DIR = path.resolve(__dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const newman = require(require.resolve('newman', { paths: [SERVER_DIR, __dirname] }));
const COLLECTION_PATH = path.join(__dirname, 'Night_Watch.postman_collection.json');
const DEFAULT_ENV_PATH = path.join(__dirname, 'Night_Watch_CI.postman_environment.json');
const CUSTOM_ENV_PATH = path.join(__dirname, 'custom.postman_environment.json');
const NIGHT0_PATH = path.join(ROOT_DIR, 'problem_set', 'Night_Watch_Night_0.json');
const REPORTS_DIR = path.join(ROOT_DIR, 'reports');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deepEqual(a, b) {
  if (Object.is(a, b)) return true;
  if (a === null || b === null || typeof a !== typeof b) return false;
  if (typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  }
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k]));
}

/**
 * Directly replays problem_set/Night_Watch_Night_0.json over HTTP POST /decide
 * including the real concurrent out-of-order wave [4, 3] against the target baseUrl.
 */
async function verifyProblemSetNight0Http(baseUrl) {
  const raw = await fsp.readFile(NIGHT0_PATH, 'utf8');
  const night0 = JSON.parse(raw);
  const runSessionId = `S-PS-N0-${Date.now()}`;

  const deliveries = night0.deliveries.map((d) => {
    const cloned = JSON.parse(JSON.stringify(d));
    cloned.event.session_id = runSessionId;
    return cloned;
  });

  const results = new Array(deliveries.length);
  let i = 0;
  while (i < deliveries.length) {
    const d = deliveries[i];
    if (d.wave === 'ooo' && d.block !== undefined && d.block !== null) {
      const blockId = d.block;
      const indices = [];
      while (i < deliveries.length && deliveries[i].wave === 'ooo' && deliveries[i].block === blockId) {
        indices.push(i);
        i++;
      }
      await Promise.all(
        indices.map(async (idx, offset) => {
          if (offset > 0) await sleep(offset * 20);
          const item = deliveries[idx];
          const res = await fetch(`${baseUrl}/decide`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(item.event)
          });
          const body = await res.json();
          results[idx] = { idx, item, status: res.status, body };
        })
      );
    } else {
      const idx = i++;
      const res = await fetch(`${baseUrl}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(d.event)
      });
      const body = await res.json();
      results[idx] = { idx, item: d, status: res.status, body };
    }
  }

  let passed = 0;
  const failures = [];
  for (const r of results) {
    const expStatus = r.item.status;
    const expBody = r.item.body;
    let ok = r.status === expStatus;
    for (const key of ['decision', 'reason_codes', 'matched_rules', 'actions', 'balance_after', 'facts']) {
      if (Object.prototype.hasOwnProperty.call(expBody, key)) {
        if (!deepEqual(r.body[key], expBody[key])) {
          ok = false;
          failures.push(`seq=${r.item.event.seq} field=${key} expected=${JSON.stringify(expBody[key])} actual=${JSON.stringify(r.body[key])}`);
        }
      }
    }
    if (ok) passed++;
  }

  // Cleanup test session
  await fetch(`${baseUrl}/api/sessions/${encodeURIComponent(runSessionId)}`, { method: 'DELETE' }).catch(() => {});

  return {
    night: night0.night,
    totalDeliveries: deliveries.length,
    passedDeliveries: passed,
    failures
  };
}

function runNewmanPromise(options) {
  return new Promise((resolve, reject) => {
    newman.run(options, (err, summary) => {
      if (err) return reject(err);
      return resolve(summary);
    });
  });
}

async function main() {
  let envRaw;
  if (process.env.POSTMAN_ENV_JSON && process.env.POSTMAN_ENV_JSON.trim()) {
    envRaw = JSON.parse(process.env.POSTMAN_ENV_JSON);
  } else if (process.env.POSTMAN_ENV_PATH) {
    envRaw = JSON.parse(fs.readFileSync(path.resolve(process.env.POSTMAN_ENV_PATH), 'utf8'));
  } else if (fs.existsSync(CUSTOM_ENV_PATH)) {
    envRaw = JSON.parse(fs.readFileSync(CUSTOM_ENV_PATH, 'utf8'));
  } else {
    envRaw = JSON.parse(fs.readFileSync(DEFAULT_ENV_PATH, 'utf8'));
  }

  const envVars = Array.isArray(envRaw.values) ? envRaw.values : [];
  const envBaseEntry = envVars.find((v) => v.key === 'baseUrl' && v.enabled !== false && v.value);
  const explicitApiUrl = process.env.API_BASE_URL ? process.env.API_BASE_URL.replace(/\/+$/, '') : null;
  const forceLocal = process.env.FORCE_LOCAL_SERVER === 'true';
  const useUploadedEnvBase =
    !forceLocal &&
    (process.env.POSTMAN_ENV_JSON || process.env.POSTMAN_ENV_PATH || fs.existsSync(CUSTOM_ENV_PATH)) &&
    envBaseEntry &&
    envBaseEntry.value;

  let serverHandle = null;
  let tmpDataDir = null;
  let targetBaseUrl = forceLocal
    ? null
    : explicitApiUrl || (useUploadedEnvBase ? String(envBaseEntry.value).replace(/\/+$/, '') : null);

  if (!targetBaseUrl) {
    // Boot isolated Night Watch server locally for Newman
    const { createApp } = require(path.join(SERVER_DIR, 'src', 'app'));
    tmpDataDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'nw-newman-'));
    const bundle = await createApp({ dataDir: tmpDataDir, logLevel: 'error' });
    await new Promise((resolve) => {
      const srv = bundle.app.listen(0, '127.0.0.1', () => {
        const addr = srv.address();
        targetBaseUrl = `http://127.0.0.1:${addr.port}`;
        serverHandle = { srv, engine: bundle.engine };
        resolve();
      });
    });
  }

  try {
    await fsp.mkdir(REPORTS_DIR, { recursive: true });
    console.log(`\n=== 1. Problem Set Night 0 Direct HTTP Replay (${targetBaseUrl}/decide) ===`);
    const night0Res = await verifyProblemSetNight0Http(targetBaseUrl);
    console.log(
      `Night 0 (${night0Res.night}): ${night0Res.passedDeliveries}/${night0Res.totalDeliveries} deliveries matched 100%`
    );
    if (night0Res.failures.length > 0) {
      console.error('Night 0 failures:', night0Res.failures);
      process.exitCode = 1;
    }

    console.log(`\n=== 2. Running Postman Collection via Newman ===`);
    const runId = `ci${Date.now().toString().slice(-6)}`;
    const updatedValues = envVars.map((v) => {
      if (v.key === 'baseUrl') return { ...v, value: targetBaseUrl };
      if (v.key === 'runId') return { ...v, value: runId };
      return v;
    });
    if (!updatedValues.some((v) => v.key === 'baseUrl')) {
      updatedValues.push({ key: 'baseUrl', value: targetBaseUrl, enabled: true });
    }
    if (!updatedValues.some((v) => v.key === 'runId')) {
      updatedValues.push({ key: 'runId', value: runId, enabled: true });
    }
    envRaw.values = updatedValues;

    const jsonReportPath = path.join(REPORTS_DIR, 'newman-report.json');
    const junitReportPath = path.join(REPORTS_DIR, 'newman-junit.xml');

    const summary = await runNewmanPromise({
      collection: require(COLLECTION_PATH),
      environment: envRaw,
      reporters: ['cli', 'json', 'junit'],
      reporter: {
        json: { export: jsonReportPath },
        junit: { export: junitReportPath }
      }
    });

    const stats = summary.run.stats;
    const failures = summary.run.failures || [];

    // Write detailed GitHub Actions Step Summary table when running in GitHub Actions
    if (process.env.GITHUB_STEP_SUMMARY) {
      const executions = summary.run.executions || [];
      const lines = [
        '## Night Watch — Postman / Newman Test Report',
        '',
        `- **Target Base URL:** \`${targetBaseUrl}\``,
        `- **Problem Set Night 0 (\`problem_set/Night_Watch_Night_0.json\`):** ${night0Res.passedDeliveries}/${night0Res.totalDeliveries} deliveries matched 100%`,
        `- **Requests:** ${stats.requests.total} total (${stats.requests.failed} failed)`,
        `- **Assertions:** ${stats.assertions.total} total (${stats.assertions.failed} failed)`,
        '',
        '| # | Test Case | Method | Status | Time (ms) | Assertions |',
        '|---|---|---|---|---|---|'
      ];
      executions.forEach((ex, i) => {
        const name = ex.item?.name || `Request ${i + 1}`;
        const method = ex.request?.method || '-';
        const code = ex.response ? ex.response.code : 'ERR';
        const time = ex.response ? ex.response.responseTime : '-';
        const asserts = ex.assertions || [];
        const failedCount = asserts.filter((a) => a.error).length;
        const statusIcon = failedCount === 0 && !ex.requestError ? `✅ ${asserts.length}/${asserts.length}` : `❌ ${asserts.length - failedCount}/${asserts.length}`;
        lines.push(`| ${i + 1} | ${name.replace(/\|/g, '\\|')} | \`${method}\` | ${code} | ${time} | ${statusIcon} |`);
      });
      lines.push('');
      if (failures.length > 0) {
        lines.push('### Failures', '');
        for (const f of failures) {
          lines.push(`- **${f.source?.name || 'Request'}**: ${f.error?.message || 'Assertion failed'}`);
        }
      }
      fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${lines.join('\n')}\n`);
    }

    if (failures.length > 0 || night0Res.failures.length > 0) {
      console.error(`\nNewman completed with ${failures.length} failure(s).`);
      process.exitCode = 1;
    } else {
      console.log(
        `\n✅ Newman passed: ${stats.requests.total} requests, ${stats.assertions.total} assertions (0 failures).`
      );
    }
  } finally {
    if (serverHandle) {
      serverHandle.engine.shutdown();
      await new Promise((resolve) => serverHandle.srv.close(resolve));
    }
    if (tmpDataDir) {
      await fsp.rm(tmpDataDir, { recursive: true, force: true });
    }
  }
}

main().catch((err) => {
  console.error('Newman execution failed:', err);
  process.exit(1);
});
