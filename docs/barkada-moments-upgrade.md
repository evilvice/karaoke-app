# Barkada Moments safe upgrade

Protect the existing ads, karaoke features, and main branch.

## Requirements
- Worldwide public gallery for admin-approved photos only.
- Searchable celebration themes; optional person background removal with framed fallback.
- Watermark `singbarkada.online` and optional shoutout rendered in photo.
- Admin approval and deletion of both pending and approved photos.
- Oldest approved first; newer at bottom.
- Cap total stored photos at 100 including pending.
- Delete approved photo data and metadata seven days after approval.

## Before release
1. Inspect existing server photo and admin routes, storage and cleanup.
2. Implement editor and gallery changes without changing advertising slots or scripts.
3. Test on mobile: photo upload, background removal/fallback, watermark, shoutout, pending approval, publication, ordering, deletion, and expiry.
4. Test karaoke room join, queue, playback and all ad placements.
5. Measure Upstash usage: 100 photos is a desired cap, not proof of free-tier capacity.

No production code should be changed until these checks can be performed.