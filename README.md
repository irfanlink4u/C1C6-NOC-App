# C1 / C6 Power NOC app

The NOC page (RIF, CP, down sites, Li-ion backup, CO map, outage prediction) as a web app on Vercel and an Android APK.

- `src/index.html`, `src/data.json`: the NOC page and built-in On-air sheet and site database, as published on claude.ai.
- `src/noc-shim.js`: replaces claude.ai page storage with the Supabase table `noc_docs`. Everyone reads; only emails in `noc_uploaders` can save hourly uploads (sign in from the badge, bottom-right).
- `src/config.js`: Supabase URL and public anon key.
- `npm run prep` builds `www/`, which Vercel serves.
- `.github/workflows/android.yml` builds a signed APK on every push to `main` and attaches it to a GitHub release. The APK opens the Vercel site, so page updates reach phones without a reinstall.
- Signing secrets: `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD` (key alias `noc`). Keep the keystore: every later APK must be signed with the same key to install as an update.
