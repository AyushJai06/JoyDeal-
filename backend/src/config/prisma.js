const { PrismaClient } = require('@prisma/client');
const { withPrismaPoolDefaults } = require('./databaseUrl');

const globalForPrisma = globalThis;
const prismaOptions = {
  log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  transactionOptions: {
    maxWait: 10000,
    timeout: 25000,
  },
};

if (process.env.DATABASE_URL) {
  prismaOptions.datasources = {
    db: { url: withPrismaPoolDefaults(process.env.DATABASE_URL) },
  };
}

const prisma = globalForPrisma.__joydealPrisma || new PrismaClient(prismaOptions);
globalForPrisma.__joydealPrisma = prisma;

module.exports = prisma;
