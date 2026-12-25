const DEFAULT_PRISMA_POOL_PARAMS = {
  connect_timeout: '15',
  connection_limit: '10',
  pool_timeout: '20',
};

function withPrismaPoolDefaults(databaseUrl) {
  if (!databaseUrl) return databaseUrl;

  const url = new URL(databaseUrl);
  for (const [key, value] of Object.entries(DEFAULT_PRISMA_POOL_PARAMS)) {
    if (!url.searchParams.has(key)) {
      url.searchParams.set(key, value);
    }
  }

  return url.toString();
}

module.exports = { DEFAULT_PRISMA_POOL_PARAMS, withPrismaPoolDefaults };
