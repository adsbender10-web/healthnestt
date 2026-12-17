import { PrismaClient } from "@prisma/client";

// "Static mode": with no DATABASE_URL the site serves the built-in sample content (src/lib/staticData.js)
// instead of crashing. Anything that needs to save data (sign-in, sign-up, uploads, newsletter) is unavailable.
export const STATIC_MODE = !process.env.DATABASE_URL;

const globalForPrisma = globalThis;

function offlineModel() {
  const notConnected = () => {
    throw new Error("The database is not connected yet, so this action is unavailable.");
  };
  const reads = {
    findMany: async () => [],
    findFirst: async () => null,
    findUnique: async () => null,
    findFirstOrThrow: async () => null,
    count: async () => 0,
    aggregate: async () => ({}),
    groupBy: async () => [],
  };
  return new Proxy({}, { get: (_t, method) => reads[method] || notConnected });
}

// Reads return empty results; writes fail with a clear message.
function offlineClient() {
  const models = new Map();
  return new Proxy({}, {
    get(_t, name) {
      if (name === "$disconnect") return async () => {};
      if (typeof name !== "string" || name.startsWith("$") || name === "then") return undefined;
      if (!models.has(name)) models.set(name, offlineModel());
      return models.get(name);
    },
  });
}

export const db = STATIC_MODE ? offlineClient() : (globalForPrisma.__prisma ?? new PrismaClient());

if (!STATIC_MODE && process.env.NODE_ENV !== "production") globalForPrisma.__prisma = db;
