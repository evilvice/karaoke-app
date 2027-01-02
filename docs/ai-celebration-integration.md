# SingBarkada AI backgrounds (staging only)

The server-side adapter `lib/celebration-ai-route.js` defines POST `/api/moments/ai-background` with `{ "occasion": "Fiesta" }` and returns a PNG data URL in `image`. It does **not** automatically mount itself or alter existing upload, approval, karaoke, or advertising routes. Integration is incomplete until the Express app calls `registerCelebrationAI(app)` after JSON middleware and the browser editor consumes the endpoint.

The endpoint is disabled by default. On isolated staging only, `BARKADA_AI_ENABLED=true` and a private `OPENAI_API_KEY` are required. Optional `BARKADA_AI_MODEL` defaults to `gpt-image-2.6-flare`. Never commit keys, send them to the browser, or enable this in production without tests and cost controls.

Safety: input validation, per-process 2 requests/IP/hour and 30/day limits, 90-second timeout, generic provider errors. Limits reset on server restart and do not coordinate across instances, so a durable shared rate limiter and authentication/abuse controls are required before public launch. No generated image is stored automatically. Generation may incur charges.
