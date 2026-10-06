import { redisStorage } from "@better-auth/redis-storage";
import Redis from "ioredis";

import { readAuthConfig } from "@/auth/config";

let redisClient: Redis | undefined;
let secondaryStore: ReturnType<typeof redisStorage> | undefined;

export function getAuthRedis(redisUrl?: string): Redis {
  if (redisClient) return redisClient;

  const url = redisUrl ?? readAuthConfig().redisUrl;
  redisClient = new Redis(url, {
    maxRetriesPerRequest: 3,
    lazyConnect: true,
  });
  return redisClient;
}

export function getSecondaryStorage(redisUrl?: string) {
  if (secondaryStore) return secondaryStore;

  const client = getAuthRedis(redisUrl);
  secondaryStore = redisStorage({
    client,
    keyPrefix: "auth:",
  });
  return secondaryStore;
}
