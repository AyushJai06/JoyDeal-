const app = require('./app');
const { env, validateEnv } = require('./config/env');
const prisma = require('./config/prisma');

async function startServer() {
  validateEnv();

  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('PostgreSQL database connection verified.');
  } catch (err) {
    console.error(
      `PostgreSQL startup check failed (${err.code || err.name || 'unknown error'}); API was not started.`
    );
    await prisma.$disconnect().catch(() => {});
    process.exitCode = 1;
    return;
  }

  app.listen(env.port, () => {
    console.log(`Joydeal.store API listening on http://localhost:${env.port}`);
    console.log(`Allowed CORS origin(s): ${env.frontendUrl}`);
  });
}

startServer();
