'use strict';
const LOCK_KEY = 'sb:moment:v2:migration-lock';
function createUploadMaintenanceGuard(command) {
  if (typeof command !== 'function') throw new TypeError('Redis command required');
  return async (req, res, next) => {
    if (req.method !== 'POST' || req.path !== '/api/moments') return next();
    try {
      if (await command(['GET', LOCK_KEY])) return res.status(503).set('Retry-After', '60').json({ error: 'Photo uploads temporarily paused for maintenance.' });
      return next();
    } catch (_) {
      return res.status(503).json({ error: 'Photo uploads temporarily unavailable.' });
    }
  };
}
module.exports = { createUploadMaintenanceGuard, LOCK_KEY };
