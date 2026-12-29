# SingBarkada Live Deployment Package

## Files Included
- `index.html` — Live homepage (`<h1>Online Free Karaoke</h1>`, English SEO + JSON-LD, center **Enter Singing Stage** button, clean Barkada Moments feed, **+ Share Moment** modal with free-text Holiday/Celebration template generator, MediaPipe AI background removal, beauty sliders, and custom pink-to-purple gradient file picker).
- `admin.html` — Password-locked Admin Console (Home Slideshow & Barkada Moments Approval are strictly inside `#dashboard-area`).
- `styles.css` — Production dark neon KTV stylesheet.
- `server-cache-snippet.js` — Express `Cache-Control` middleware and `100`-photo queue constants for `server.js`.

## Quick Deploy Steps
1. Upload `index.html` and `styles.css` to your `Singbarkada/public` folder (keep `admin.html` off the public homepage link and open it directly by URL only when managing) (rename existing files to `.old` first as backup).
2. Add `server-cache-snippet.js` into `server.js` above your static/route handlers.
3. Push to GitHub / redeploy on Render, then hard-refresh `https://singbarkada.online/`.
