# Deploy StockPilot for always-on mobile access

This deploys the Next.js app to **Vercel** and the database to **Neon PostgreSQL**. After deployment the APK can point to a stable public HTTPS URL, so your laptop no longer needs to be running.

> Never commit `.env.local`, `.env.deployment.local`, or any real connection strings/passwords.

## 1. Create the database

1. Sign in to Neon and create a new PostgreSQL project.
2. Copy the **pooled** connection string. It should look like:
   `postgresql://USER:PASSWORD@HOST/DB?sslmode=require`
3. Keep this value private. The app automatically enables SSL when `sslmode=require` is present.

## 2. Import the GitHub repository into Vercel

1. In Vercel, choose **Add New → Project** and import:
   `https://github.com/sudip25002500-prog/stockpilot.git`
2. Framework: **Next.js**. Build command and output are auto-detected.
3. Node version: 22 (from `package.json` engines).
4. Add these Environment Variables in Vercel:

| Name | Value |
| --- | --- |
| `DATABASE_URL` | The Neon pooled connection string from step 1 |
| `AUTH_SECRET` | A long random value, e.g. generated with `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"` |
| `GST_STATE_CODE` | `27` for Maharashtra, or your state code |
| `SEED_USER_PASSWORD` | A strong shared seed password |
| `SEED_ADMIN_EMAIL` | Optional, default `admin@stockpilot.local` |
| `SEED_SUPERVISOR_EMAIL` | Optional, default `supervisor@stockpilot.local` |
| `SEED_STAFF_EMAIL` | Optional, default `staff@stockpilot.local` |

Do not set `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` or `DB_PASSWORD` when `DATABASE_URL` is used.

## 3. Apply migrations and seed users once

Using the Vercel CLI, pull the environment to a local file that is git-ignored, then run the scripts:

```bash
npm i -g vercel
vercel env pull .env.deployment.local
set -a && . ./.env.deployment.local && set +a
npm run db:migrate
npm run db:seed
rm .env.deployment.local
```

On PowerShell, load the pulled env file with your preferred local method; the important part is that `DATABASE_URL` and the seed variables are present when the two `npm run` commands execute. Never commit or print the file.

## 4. Verify the deployment

Open these URLs on your Vercel domain:

- `/api/db-test` should return a successful database response.
- `/login` should render the sign-in page.
- Sign in with a seeded account and check `/reports` and `/sales`.

## 5. Rebuild the APK for the stable URL

1. Copy the Vercel production URL, for example `https://stockpilot-abc123.vercel.app`.
2. Replace `server.url` in `capacitor.config.ts` with that URL.
3. Run:

```bash
npm install
npx cap sync android
cd android
gradlew.bat assembleDebug
```

4. Copy `android/app/build/outputs/apk/debug/app-debug.apk` to the phone and install it.

The APK will then use the hosted app; your laptop can be shut down.

## Notes

- Vercel free-tier cold starts can make the first request slow; subsequent requests are fast.
- Neon free-tier projects may sleep when idle; the first request after inactivity may take a few seconds.
- Keep the Vercel URL private because it is the entry point to your stock management system.
- The seeded accounts and password are documented in `README.md`. Change passwords after first login.
