# Capacitor iOS Plan

## Goal

Wrap CryptoSim Pro as an iOS app with Capacitor after the production web deployment is stable.

## Requirements Before Wrapping

- Production backend API must use HTTPS.
- `NEXT_PUBLIC_API_BASE_URL` must point to the production HTTPS API.
- The app must be tested on a physical iPhone, not only in a browser.
- Safe-area support is already included in the web shell and should be verified in the iOS wrapper.
- A final privacy policy URL is required before App Store submission.
- An active Apple Developer account is required.

## Packaging Plan

1. Deploy the backend to a VPS or managed host with HTTPS.
2. Deploy or build the frontend with `NEXT_PUBLIC_API_BASE_URL` configured for the HTTPS API.
3. Add Capacitor to the frontend project.
4. Configure app icons, splash screen, bundle identifier, and iOS permissions.
5. Verify navigation, safe areas, chart rendering, forms, and API calls on a physical iPhone.
6. Confirm that all simulation-only disclosures remain visible.
7. Prepare App Store screenshots and review notes.
8. Submit with the reviewer note in `docs/APP_STORE_REVIEW_NOTES.md`.

## Product Boundary

Do not add real trading, wallet connection, deposits, withdrawals, custody, brokerage, payments, subscriptions, KYC, or investment-advice features before submission. Any such feature would materially change the App Store review and compliance profile.
