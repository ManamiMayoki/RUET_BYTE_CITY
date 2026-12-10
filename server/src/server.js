const envConfig = require('./config/env');
const { createApp } = require('./app');

async function startServer() {
  const { app, engine } = await createApp();

  const server = app.listen(envConfig.port, () => {
    console.log(`Night Watch server listening on port ${envConfig.port} (${envConfig.nodeEnv})`);
  });

  const gracefulShutdown = (signal) => {
    console.log(`Received ${signal}, shutting down Night Watch server...`);
    engine.shutdown();
    server.close(() => {
      process.exit(0);
    });
  };

  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
}

startServer().catch((err) => {
  console.error('Failed to start Night Watch server:', err);
  process.exit(1);
});
