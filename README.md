# StudyFlow

Plan Smart. Study Better. Achieve More.

StudyFlow is a responsive student planner built with React, Vite, Tailwind CSS, and Recharts.

## Run locally

```sh
npm install
npm run dev
```

Open the local URL printed by Vite (usually http://localhost:5173).

Create a production build with `npm run build`.

## Install as an app

The production build includes a web app manifest and a service worker that caches the app shell and static assets for offline use. Service-worker installation is enabled on HTTPS sites (including Vercel) and `localhost`; use the production build to test it locally:

```sh
npm run build
npm run preview
```

In Chrome or Edge, open StudyFlow and choose the install icon in the address bar or **Install StudyFlow** from the browser menu. On Android Chrome, choose **Install app** or **Add to Home screen**. On iPhone or iPad, open StudyFlow in Safari, tap **Share**, then **Add to Home Screen**. The first visit needs an internet connection; once the service worker has cached the app, its shell and static assets are available offline.

## Local HTTPS development (Windows)

Install [mkcert](https://github.com/FiloSottile/mkcert), then create a locally trusted development certificate. `mkcert -install` adds a local development CA to your Windows trust store; use it only on your own development machine.

```powershell
mkcert -install
New-Item -ItemType Directory -Force certs
mkcert -cert-file certs/localhost.pem -key-file certs/localhost-key.pem localhost 127.0.0.1 ::1
Copy-Item .env.example .env.https
npm run dev:https
```

Open `https://localhost:5173`. The development certificate and private key stay under the ignored `certs/` directory. They are for localhost only and must never be used in production. To remove the local development CA later, run `mkcert -uninstall`.

## Production HTTPS

StudyFlow is a static Vite frontend; it has no Node/Express server or API. It includes free browser-local account login and does not use server cookies or external authentication. Deploy the contents of `dist/` behind a production web server or TLS-terminating platform. For Nginx, adapt [`deploy/nginx.conf`](./deploy/nginx.conf), set the real hostname and paths, and provide a valid certificate and private key from a trusted CA such as Let's Encrypt/Certbot. The sample redirects HTTP to HTTPS, allows TLS 1.2/1.3, and enables HSTS and basic security headers. Do not deploy the mkcert certificate.

Build with `npm run build`, then copy `dist/` to the Nginx document root configured in that file. Validate the server configuration with `nginx -t` before reload. Verify redirects and headers with `curl -I http://your-domain` and `curl -I https://your-domain`; use a public TLS checker to validate the production certificate and protocol configuration. Do not expose a production service through `vite dev` or `vite preview`.

The `.env.example` file documents local TLS certificate paths and the public frontend/API URLs. The current app makes no backend API requests, so `VITE_API_BASE_URL` is intentionally empty. If a backend is added, expose it only over HTTPS and configure its CORS policy for the exact frontend origin. There are no session cookies to mark `Secure`; any future authentication cookies must use `Secure`, `HttpOnly`, and an appropriate `SameSite` policy.

## Features

- One browser-local account with full access to every StudyFlow feature, with password hashing.
- Dashboard with live assignment totals, upcoming deadlines, study-hour charts, and completion progress.
- Assignment creation, editing, deletion, search, subject/priority filters, sorting, and status tracking.
- Subject creation, color selection, editing, deletion, and subject-specific assignment views.
- Daily, weekly, and monthly calendars with deadlines and movable study sessions.
- University schedule imports from ICS, CSV, PDFs, or timetable images, with a review step before adding classes. Timetable images are saved locally, displayed in My Timetable, and included in workspace backups.
- Editable study-plan recommendations based on deadlines, priority, and estimated assignment hours.
- Productivity analytics and weekly completed study hours.
- Assignment photo upload, browser-native text recognition when supported, editable extraction suggestions, and explicit confirmation before saving.
- Student profile with a name, photo, university, and department; profile details are stored locally and included in backups.
- Optional browser notifications for upcoming assignment deadlines, with a configurable reminder lead time.
- Persistent English and Khmer interface language selection in Settings; assignment, subject, and profile content remains in the language entered by the student.
- Customizable appearance with light, dark, and system themes; six accent presets; density, sidebar, typography, radius, card, and animation controls; and reorderable dashboard widgets. Preferences preview live and are saved locally.
- Local browser storage, plus JSON backup and restore.

## Data and privacy

Profile details, assignments, subjects, study sessions, and university classes are stored in this browser on this device. Profile photos are resized locally before storage. The starter project does not include an API server or database, so data does not sync between devices. Back up your data from **Settings & backup** before clearing browser storage.

Account signup and login are also local to this browser. Passwords are salted and hashed with browser cryptography, but this local-only account system is not a substitute for server-side authentication. It cannot securely protect data across shared devices or untrusted browsers.

Assignment photos are not uploaded. Text recognition uses the browser's built-in `TextDetector` when available. If the browser does not support it, paste or type the assignment text to create editable suggestions. Extracted details are estimates and should be checked before confirming.

There are no API keys or external AI services configured in this frontend. Add a secure server-side API before integrating an AI provider; do not put private API keys in `VITE_*` variables, since those are exposed to browser clients.

Deadline notifications require browser permission and are checked while StudyFlow is open. They are not delivered while the app or browser is closed.

University schedule imports are parsed locally. ICS supports one-time events and daily/weekly recurrence; CSV should include a class/course name plus a date or weekday column. PDFs need selectable text for automatic extraction, and image OCR depends on browser `TextDetector` support. All imports can be reviewed and corrected before saving.
