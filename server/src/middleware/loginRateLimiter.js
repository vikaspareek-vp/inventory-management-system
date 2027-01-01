import { createHmac } from 'node:crypto';
import ipaddr from 'ipaddr.js';
import { RateLimiterMongo, RateLimiterRes } from 'rate-limiter-flexible';
import { classifyAddress } from '../config/renderProxy.js';

const windowSeconds = 15 * 60;

export async function createLoginLimits(db) {
  const options = {
    storeClient: db,
    tableName: 'login_attempts',
    duration: windowSeconds,
    blockDuration: windowSeconds,
    disableIndexesCreation: true,
  };
  const pair = new RateLimiterMongo({ ...options, keyPrefix: 'pair', points: 5 });
  const ip = new RateLimiterMongo({ ...options, keyPrefix: 'ip', points: 30 });
  // Both counters share a unique key index and an expiration index.
  await pair.createIndexes();
  return { pair, ip };
}

// Keep raw email addresses and IPs out of the counters.
function key(...parts) {
  return createHmac('sha256', process.env.JWT_SECRET)
    .update(JSON.stringify(['login-attempts', ...parts])).digest('hex');
}

function logLoginOnFinish(req, res, ipKey, pairKey) {
  // Keep only short counter identifiers and a bounded Render trace ID.
  const id = req.get('rndr-id');
  const requestId = /^[a-zA-Z0-9-]{8,64}$/.test(id ?? '') ? id : null;
  const proxyCount = req.ips.length;
  const ipVersion = ipaddr.process(req.ip).kind() === 'ipv4' ? 'IPv4' : 'IPv6';
  // Use the same normalization and digest as clientId so matching hops are visible.
  function addressId(address) {
    if (!address || address.length > 64 || !ipaddr.isValid(address)) return null;
    return key(ipaddr.process(address).toString()).slice(0, 12);
  }
  // Forwarded values are untrusted. Bound the work and preserve the nearest hops in order.
  const forwarded = (req.get('x-forwarded-for') || '').split(',').map(s => s.trim()).filter(Boolean);
  const nearest = forwarded.slice(-8);
  const forwardedIds = nearest.map(addressId);
  const forwardedTypes = nearest.map(classifyAddress);
  const socketId = addressId(req.socket?.remoteAddress);
  const instance = process.env.RENDER_INSTANCE_ID;
  const instanceId = instance ? key('instance', instance).slice(0, 12) : null;
  res.once('finish', () => {
    console.log('LOGIN_DIAGNOSTIC', JSON.stringify({
      requestId,
      clientId: ipKey.slice(0, 12),
      accountIpId: pairKey.slice(0, 12),
      proxyCount,
      ipVersion,
      forwardedCount: forwarded.length,
      forwardedIds,
      forwardedTypes,
      socketId,
      instanceId,
      status: res.statusCode,
      retryAfter: res.getHeader('Retry-After') ?? null,
      timestamp: new Date().toISOString(),
    }));
  });
}

async function blockedFor(limiter, id) {
  const record = await limiter.get(id);
  if (!record || record.remainingPoints > 0) return 0;
  // Start the full cooldown on the first request beyond the failure budget.
  // Further requests only read the remaining time.
  if (record.consumedPoints === limiter.points) {
    const blocked = await limiter.block(id, limiter.blockDuration);
    return blocked.msBeforeNext;
  }
  return record.msBeforeNext;
}

async function recordFailure(limiter, id) {
  try {
    await limiter.consume(id);
    return 0;
  } catch (error) {
    // Concurrent failures can exceed the limit after the initial check.
    if (error instanceof RateLimiterRes) return error.msBeforeNext;
    throw error;
  }
}

function tooMany(res, milliseconds) {
  const retryAfter = Math.max(1, Math.ceil(milliseconds / 1000));
  const minutes = Math.ceil(retryAfter / 60);
  res.set('Retry-After', String(retryAfter));
  return res.status(429).json({
    success: false, code: 'LOGIN_RATE_LIMITED', retryAfter,
    message: 'Too many login attempts. Please try again in ' + minutes + (minutes === 1 ? ' minute.' : ' minutes.'),
  });
}

export async function checkLoginLimit(req, res, next) {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
    return res.status(400).json({ message: 'Enter email and password' });
  }
  req.body.email = email.trim().toLowerCase();
  try {
    const { pair, ip } = req.app.locals.loginLimits;
    const address = ipaddr.process(req.ip).toString();
    const pairKey = key(address, req.body.email);
    const ipKey = key(address);
    if (process.env.LOGIN_DIAGNOSTICS === 'true') {
      logLoginOnFinish(req, res, ipKey, pairKey);
    }
    const waits = await Promise.all([blockedFor(pair, pairKey), blockedFor(ip, ipKey)]);
    const wait = Math.max(...waits);
    if (wait > 0) return tooMany(res, wait);

    req.loginAttempts = {
      async failed() {
        const delays = await Promise.all([recordFailure(pair, pairKey), recordFailure(ip, ipKey)]);
        const retry = Math.max(...delays);
        if (retry > 0) return tooMany(res, retry);
        return res.status(401).json({ message: 'Invalid credentials or inactive account' });
      },
      // A valid login must not erase failures for other accounts on this IP.
      succeeded: () => pair.delete(pairKey),
    };
    next();
  } catch (error) {
    next(error);
  }
}
