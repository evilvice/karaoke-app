# SingBarkada photo snapshot (staging-first)

This utility copies Redis **string** keys from a manually confirmed photo-only namespace using Upstash REST. It is deliberately not a full-database dump. Do not run it until you have inspected the current key schema: the legacy app may store photos in a list, hash, or differently named keys. The utility will not capture those structures. If the photo storage uses a different schema, adapt and test a schema-specific exporter first.

## Safety rules
- Never commit the resulting JSON file. It contains private image data and captions. Store encrypted offline, restrict access, and delete local copies securely when no longer needed.
- Run on isolated staging first. Verify photo count, actual image bytes, metadata, approval flags, featured flags, and timestamps against the application.
- Set `PHOTO_BACKUP_KEY_PREFIX` to the **exact** Redis key prefix of photo records. No wildcards. A broad prefix is unsafe.
- Set `PHOTO_BACKUP_SOURCE_ID` to an operator-chosen unique database identifier, different for source and destination. This is a guard, not cryptographic database identity verification.
- Never use the same Upstash URL/token for source and destination. Restore uses `SET NX` and refuses overwrites.
- Snapshot TTLs are captured at backup time and **do not count down while offline**. Before production use, implement absolute-expiry handling from original upload timestamps to avoid extending seven-day retention. This utility is suitable for isolated restore rehearsal, not final production cutover without that change.
- Backup reads only string keys and fails on other Redis types; it is not proof that every photo was captured.

## Commands (Node 20+)
Set `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `PHOTO_BACKUP_KEY_PREFIX`, and `PHOTO_BACKUP_SOURCE_ID` in your shell environment. Never paste secrets into GitHub.

```sh
node scripts/photo-backup-restore.mjs backup photos-private.json --apply
node scripts/photo-backup-restore.mjs verify photos-private.json
```

Switch to **isolated destination** credentials and a different `PHOTO_BACKUP_SOURCE_ID`:

```sh
node scripts/photo-backup-restore.mjs restore photos-private.json
node scripts/photo-backup-restore.mjs restore photos-private.json --apply
```

The first restore command is dry-run. The second writes missing keys only. Confirm restored image bytes and metadata before any migration. Do not run on production without a separately reviewed schema-aware migration plan.
