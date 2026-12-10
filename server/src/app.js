const express = require('express');
const cors = require('cors');

const envConfig = require('./config/env');
const { JsonDatabase } = require('./config/database');
const { seedInitialData } = require('./config/seed');
const { RulesetModel } = require('./models/RulesetModel');
const { ScenarioModel } = require('./models/ScenarioModel');
const { SessionModel } = require('./models/SessionModel');
const { NightWatchEngine } = require('./services/nightWatchEngine');
const { createDecideController } = require('./controllers/decideController');
const { createRulesetController } = require('./controllers/rulesetController');
const { createSessionController } = require('./controllers/sessionController');
const { createScenarioController } = require('./controllers/scenarioController');
const { mountRoutes } = require('./routes');
const { createRequestLogger } = require('./middleware/requestLogger');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

async function createApp(options = {}) {
  const dataDir = options.dataDir || envConfig.dataDir;
  const logLevel = options.logLevel || envConfig.logLevel;

  const db = new JsonDatabase(dataDir);
  await db.init(seedInitialData);

  const rulesetModel = new RulesetModel(db);
  const scenarioModel = new ScenarioModel(db);
  const sessionModel = new SessionModel(db);

  const engine = new NightWatchEngine({
    sessionModel,
    persistAsync: options.persistSessions !== false
  });
  engine.hydrateFromSnapshots(sessionModel.list());

  const app = express();
  app.disable('x-powered-by');
  app.use(
    cors({
      origin: envConfig.corsOrigin === '*' ? true : envConfig.corsOrigin.split(',').map((s) => s.trim())
    })
  );
  app.use(
    express.json({
      limit: '2mb',
      strict: false,
      type: () => true,
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      }
    })
  );
  app.use(createRequestLogger(logLevel));

  const decideController = createDecideController(engine);
  const rulesetController = createRulesetController(rulesetModel);
  const sessionController = createSessionController(engine, sessionModel, rulesetModel);
  const scenarioController = createScenarioController(scenarioModel);

  mountRoutes(app, {
    decideController,
    rulesetController,
    sessionController,
    scenarioController
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, db, engine, models: { rulesetModel, scenarioModel, sessionModel } };
}

module.exports = { createApp };
