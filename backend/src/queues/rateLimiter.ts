import { redis } from '../config/redis';

// Atomic Redis Lua hourly rate limiting script
// Atomically increments counter, sets TTL on first creation, and checks limit.
// If limit exceeded, it decrements back and returns 0 without consuming the token.
const LUA_HOURLY_RATE_LIMIT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("EXPIRE", KEYS[1], 7200)
end
if current > tonumber(ARGV[1]) then
  redis.call("DECR", KEYS[1])
  return 0
end
return current
`;

export interface RateLimitCheckResult {
  allowed: boolean;
  currentCount: number;
}

export async function checkHourlyRateLimit(
  senderId: string,
  limit: number
): Promise<RateLimitCheckResult> {
  const now = new Date();
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const hour = String(now.getUTCHours()).padStart(2, '0');

  // Key format: ratelimit:{senderId}:{YYYY-MM-DD-HH}
  const key = `ratelimit:${senderId}:${year}-${month}-${day}-${hour}`;

  const result = (await redis.eval(LUA_HOURLY_RATE_LIMIT, 1, key, limit)) as number;

  if (result === 0) {
    return { allowed: false, currentCount: limit + 1 };
  }

  return { allowed: true, currentCount: result };
}

// Computes the start of the next UTC hour with a small deterministic offset to preserve FIFO order
export function getNextHourWindowTimestamp(offsetIndex = 0, minDelayMs = 2000): number {
  const now = new Date();
  const nextHourUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    now.getUTCHours() + 1,
    0,
    0,
    0
  );

  // Preserve FIFO ordering while staggering bursts of 1,000+ rescheduled emails
  const deterministicStagger = (offsetIndex % 500) * minDelayMs;
  return nextHourUtc + deterministicStagger;
}
