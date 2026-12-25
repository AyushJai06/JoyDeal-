const prisma = require('../config/prisma');

let neonUserLifecycleColumnsConfirmed = false;
let neonUserLifecycleColumnsCheck = null;

async function checkUserLifecycleColumns(db) {
  try {
    const rows = await db.$queryRaw`
      SELECT COUNT(*)::int AS "count"
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'User'
        AND column_name IN ('isActive', 'lastLoginAt')
    `;
    return Number(rows?.[0]?.count || 0) === 2;
  } catch {
    return false;
  }
}

/**
 * Checks safely whether additive User lifecycle columns (isActive, lastLoginAt)
 * exist in PostgreSQL so deployments and local Neon checks never fail before migration.
 */
async function isUserLifecycleColumnsReady(db = prisma) {
  if (db === prisma && neonUserLifecycleColumnsConfirmed) return true;
  if (typeof db?.$queryRaw !== 'function') {
    return true;
  }

  if (db !== prisma) {
    return checkUserLifecycleColumns(db);
  }

  if (!neonUserLifecycleColumnsCheck) {
    neonUserLifecycleColumnsCheck = checkUserLifecycleColumns(db)
      .then((ready) => {
        if (ready) neonUserLifecycleColumnsConfirmed = true;
        return ready;
      })
      .finally(() => {
        if (!neonUserLifecycleColumnsConfirmed) {
          neonUserLifecycleColumnsCheck = null;
        }
      });
  }

  return neonUserLifecycleColumnsCheck;
}

module.exports = { isUserLifecycleColumnsReady };
