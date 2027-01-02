# SingBarkada original flow map and redesign contract

Source of truth: `public/index.html`, `public/home.js`, `server.js` on `main`. This document maps the actual existing app, not the earlier simplified demo.

## Navigation
Preserve `#menu-btn` hamburger and `#nav-drawer` with Home, Barkada Moments, Party Stage, Join Room, Host QR & Room Code, Top Songs, Visitors, How To, About, Privacy, Terms, Contact and theme selector. `goHome()` and `navigateTo()` are existing navigation entry points. Admin remains separate at `/admin`, never a public menu item.

## Host device (TV/laptop/phone paired to speaker)
1. Home > Start Singing > Party Stage `#host-view` > `#start-host-btn`.
2. `room:create` returns six-character room ID; `renderQrGraphic` populates idle QR and `#host-mini-code`; `#view-qr` and large QR modal expose code to guests.
3. Host `#host-search-form` calls `/api/search`; `hostReserveSong` sends `queue:add`.
4. `room:state` updates `#host-queue-list` and ticker. `player:load` feeds YouTube IFrame player in `#yt-player-container`.
5. Play, pause, skip, refresh and fullscreen stay in `#host-sidebar` and stage bar. Playback end sends `player:ended` to advance FIFO.
6. Reactions and soundboard appear on stage; transfer host and reconnect handlers must remain intact.

## Guest device (phone)
1. Join Room from Party Stage or QR link `?room=CODE`; `#join-box` asks nickname and code, or scans QR.
2. `room:join` opens `#remote-box`, showing current song and room code.
3. `#search-form` calls `/api/search`; `queueSong` sends `queue:add`; guest can remove own reservations.
4. Playback controls, emoji reactions and soundboard commands send existing socket events. Preserve current trusted-party behavior.
5. `room:state` refreshes `#mob-now-playing` and `#mob-queue-list`; switching/leaving and reconnect behavior stay intact.

## Barkada Moments
Preserve hamburger entry and existing homepage link. New design must replace only Moments presentation while maintaining public approved gallery, upload consent, background-removal fallback, shoutout and watermark, admin moderation and approval-based expiry. Never replace the host/guest stage with the photo editor.

## Protected ad locations
- Home page `.home-ad` iframe.
- Moments `.home-ad` iframe near upload.
- Host search `#host-search-ad`.
- Guest search `#joiner-search-ad`.
- Footer `#footer-native-ad-slot`.
- Existing role-based ad loader and guest social bar logic.
Do not move, remove, duplicate, or change ad scripts or placement while redesigning.

## Visual layout guidance (proposed)
- Keep original neon KTV / VIP Gold / 90s Retro themes and brand.
- Host: prioritize 16:9 player, room QR access, now playing, queue and controls; make secondary search panels responsive.
- Guest: large join fields, visible song search/reserve, current song and queue, thumb-friendly controls.
- Moments: editorial gallery and polished photo card creator, without impacting stage DOM or ad slots.

## Required regression scenarios
1. Host creates room and QR; guest joins via scan and manual code.
2. Host and guest reserve songs, FIFO advances, duplicate reservations blocked.
3. YouTube play/pause/skip/reload and blocked video handling.
4. Guest reactions/sfx reach host; host reconnect and transfer work.
5. Hamburger routes and theme selection still work.
6. Every ad slot remains in place for home, host, guest, moments and footer.
7. Moments upload, admin approval, public gallery, deletion and 7-day expiry.

**This is a design mapping only. It does not modify production UI or claim browser tests passed.**