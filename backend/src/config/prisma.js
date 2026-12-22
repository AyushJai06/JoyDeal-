const { PrismaClient } = require('@prisma/client');

const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__joydealPrisma ||
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    transactionOptions: {
      maxWait: 10000,
      timeout: 25000,
    },
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__joydealPrisma = prisma;
}

module.exports = prisma;
