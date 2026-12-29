SingBarkada — Any Screen. One Bluetooth Speaker. Instant Holiday KTV.

​Bring the VIP KTV bar experience straight to your Noche Buena, office Christmas party, family reunion, or New Year's Eve countdown. All you need is one device connected to a Bluetooth speaker—whether it's a smartphone, Smart TV (with browser), tablet, or PC/laptop—to serve as the main karaoke stage while everyone in the room joins from their own phone.

​Key Party Features
​Play on Any Device + Bluetooth Speaker: Use a phone, Smart TV browser, tablet, or PC/laptop as your main stage screen paired with any Bluetooth speaker—no bulky videoke machine required.

​Instant QR & Room Code Join: Guests scan the on-screen QR code or enter a 6-character room code from their mobile browser to connect in seconds—zero app installs or sign-ups.
​
Smart Search & Fair FIFO Queue: Search millions of karaoke tracks, auto-clear for fast back-to-back searches, and lock in a First-In, First-Out song lineup with zero duplicate reserves.

​Duets & Live Shoutouts: Tag a duet partner or attach a holiday greeting that scrolls across the stage ticker while you perform.

​Live Crowd Reactions & Soundboard: Cheer on singers with floating emojis (🔥, 👏, 🎤, ❤️, 🎉) and sound effects including Drumroll, Airhorn, Cheer, and the classic Videoke Ding!
​
Optional Videoke Scoring & Barkada Leaderboard: Switch Videoke Scoring ON to score completed performances (91–100) based on completion and crowd hype, rank the top singers, and download a shareable Recap Poster Card for social media.
​
🎲 Random Hit Roulette & Custom Themes: Spin a surprise party anthem when someone can't decide, switch between Neon KTV, VIP Gold, and 90s Retro lounge themes, or hand over Host control to another device anytime.


Barkada Moments configuration
------------------------------
- Upstash storage remains configured with `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. The photo queue is capped at 100 pending + approved photos; each photo expires after seven days.
- Optional premium group-photo background removal: set `REMOVE_BG_API_KEY` from a remove.bg account in your server environment. Without it, the editor falls back to on-device MediaPipe segmentation. remove.bg usage may be billed by that provider.
- The public homepage shows up to 10 approved Barkada Moments. Pending submissions remain in `/admin` for approval.
