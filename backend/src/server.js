const app = require('./app');
const { env, validateEnv } = require('./config/env');
const prisma = require('./config/prisma');

async function startServer() {
  validateEnv();

  app.listen(env.port, () => {
    console.log(`Joydeal.store API listening on http://localhost:${env.port}`);
    console.log(`Allowed CORS origin(s): ${env.frontendUrl}`);
  });

  // Optional non-blocking DB connectivity check
  try {
    await prisma.$queryRaw`SELECT 1`;
    console.log('PostgreSQL database connection verified.');
  } catch (err) {
    console.warn(
      'PostgreSQL is not reachable yet. Update backend/.env DATABASE_URL and ensure PostgreSQL is running.'
    );
  }
}

startServer();
