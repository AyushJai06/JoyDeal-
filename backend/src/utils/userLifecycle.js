const prisma = require('../config/prisma');

let neonUserLifecycleColumnsConfirmed = false;

/**
 * Checks safely whether additive User lifecycle columns (isActive, lastLoginAt)
 * exist in PostgreSQL so deployments and local Neon checks never fail before migration.
 */
async function isUserLifecycleColumnsReady(db = prisma) {
  if (db === prisma && neonUserLifecycleColumnsConfirmed) return true;
  if (typeof db?.$queryRaw !== 'function') {
    return true;
  }

  try {
    const rows = await db.$queryRaw`
      SELECT COUNT(*)::int AS "count"
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name = 'User'
        AND column_name IN ('isActive', 'lastLoginAt')
    `;
    const ready = Number(rows?.[0]?.count || 0) === 2;
    if (ready && db === prisma) {
      neonUserLifecycleColumnsConfirmed = true;
    }
    return ready;
  } catch {
    return false;
  }
}

module.exports = { isUserLifecycleColumnsReady };
