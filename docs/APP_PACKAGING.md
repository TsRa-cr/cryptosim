# App Packaging Notes

CryptoSim Pro is now prepared as an installable PWA. This is the recommended first app packaging step before Capacitor wrapping.

## Current PWA Support

- Web app manifest: `frontend/public/manifest.webmanifest`
- Icons:
  - `frontend/public/icon-192.png`
  - `frontend/public/icon-512.png`
  - `frontend/public/apple-touch-icon.png`
- Service worker: `frontend/public/sw.js`
- Offline fallback: `frontend/public/offline.html`
- iOS web app metadata is configured in `frontend/src/app/layout.tsx`.
- Account creation and deletion are available in-app. Reviewer demo can use guest mode or a newly created email/password account.

## Mobile Install Flow

### iPhone Safari

1. Open the deployed HTTPS URL in Safari.
2. Tap Share.
3. Tap Add to Home Screen.
4. Launch CryptoSim Pro from the home screen icon.

### Android Chrome

1. Open the deployed HTTPS URL in Chrome.
2. Tap the install prompt or menu.
3. Tap Add to Home Screen / Install app.

## Capacitor Future Plan

Capacitor can be added later after the public web deployment is stable.

Requirements before wrapping:

- Backend API must use HTTPS.
- Privacy policy URL must be live.
- Account deletion flow must remain visible in Account settings.
- Test on a physical iPhone.
- Keep all simulation-only disclosures visible.
- Do not add real trading, wallets, deposits, withdrawals, custody, brokerage, payments, or financial advice.
