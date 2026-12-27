# MindBridge

AI-assisted mental health support for people living with schizophrenia, bipolar disorder and related conditions.
A patient mobile app (Expo / React Native) talks to a Node/Express API backed by PostgreSQL. Clinicians see
consented patient data through the same API (dashboard client is separate).

```
mobile/    Expo Router app: daily check-in, medications, AI chat, tracker, learn, safety plan, consent controls
server/    Express API: auth, check-ins, medications, crisis events, passive summaries, AI chat proxy, clinician API
database/  mindbridge_schema.sql, seed_data.sql, migrations/
```

## Run it locally

### 1. Database
```bash
createdb mindbridge_dev
psql -d mindbridge_dev -f database/mindbridge_schema.sql
psql -d mindbridge_dev -f database/migrations/001_auth_credentials.sql
psql -d mindbridge_dev -f database/seed_data.sql      # optional demo data
```

### 2. Server
```bash
cd server
cp .env.example .env          # fill in DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY, ANTHROPIC_API_KEY
npm install
npm run dev
# create a clinician login (clinicians are never self-registered):
npm run create-clinician -- dr.name@clinic.org "Dr Name" psychiatrist "a-long-password"
```
Generate the secrets with the commands shown in `server/.env.example`. Back up `ENCRYPTION_KEY`: without it,
encrypted patient data cannot be read.

### 3. Mobile
```bash
cd mobile
cp .env.example .env          # set EXPO_PUBLIC_API_URL to your computer's LAN IP, e.g. http://192.168.1.50:3000
npm install
npx expo start
```
Run `npx expo install --fix` if Expo reports version mismatches. Use a development build (not Expo Go) once you add
HealthKit / Health Connect.

## How the pieces fit
- **Auth**: email + password (bcrypt), JWT (12 h), lockout after 5 failed logins. Tokens are kept in the device keychain.
- **Privacy**: names, dates of birth, emails, notes and chat messages are AES-256-GCM encrypted before they reach the
  database. Everything is opt-in; consent is an append-only log and is checked on every clinician read and every
  passive-data upload.
- **Crisis flow**: check-in answers and chat messages are checked on the device (works offline) and again on the server.
  A crisis event is written to the immutable `audit.crisis_events` table; the clinician is alerted over Socket.IO and
  caregivers by Expo push, but only if the patient consented to `crisis_escalation`.
- **AI chat**: the app calls `/api/chat/message`; the Anthropic key lives only on the server. Messages that match crisis
  phrases never go to the model, they get a fixed safety reply with 988 / 911.

## Not built yet (be honest with yourself before launch)
- Clinician web dashboard client (`MindBridge_App.jsx` is a prototype and still needs wiring to this API).
- Caregiver app / push-token registration: caregiver alerts only work once caregivers have a device token on file.
- Sleep tracking (needs HealthKit / Health Connect native modules) and the `passive_risk_signal` scoring job.
- Password reset, email verification, refresh tokens, and account deletion / data export.
- Region-specific crisis numbers (see `mobile/constants/resources.ts`; defaults are US).

## Before this touches real patients
This is software for a high-risk population. It needs clinical review of every threshold and message, a security
review and penetration test, a HIPAA/GDPR assessment with a signed BAA/DPA for every vendor (including the AI provider and
hosting), and regulatory advice on whether it is a medical device in your market.
