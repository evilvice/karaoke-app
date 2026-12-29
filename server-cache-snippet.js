// Paste into server.js BEFORE your static routes:
app.use((req, res, next) => {
  if (req.path.startsWith('/api/')) {
    res.setHeader('Cache-Control', 'no-store');
  } else if (req.path.endsWith('.html') || req.path === '/' || req.path === '/stage') {
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
  } else if (/\.(css|js|webp|png|jpg|svg|woff2)$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  next();
});

// Backend cap update: raise Barkada Moments Upstash queue limit to 100
// (and keep homepage live display capped at 10 approved photos with 7-day expiry):
const MAX_MOMENTS_QUEUE = 100;
const MAX_MOMENTS_LIVE = 10;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
