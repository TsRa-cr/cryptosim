# CryptoSim Pro Privacy Policy Draft

This is a draft for the current version of CryptoSim Pro and should be reviewed by qualified counsel or a privacy specialist before public launch or App Store submission.

## Current Data Practices

- Account creation is available with email, password, optional display name, language/theme preferences, and session tokens.
- Passwords are stored as hashes, not plaintext.
- Refresh/session tokens are stored as hashes and can be revoked.
- No real name is required.
- No payment data is collected.
- No wallet data, private keys, seed phrases, or wallet addresses are collected.
- No bank, brokerage, exchange account, or financial account data is collected.
- Simulated trading data may be stored in the app/backend database, including virtual trades, virtual balances, virtual positions, selected trade reasons, and simulated PnL.
- User-owned simulated trading data is scoped to the authenticated account or guest account.
- Public market data is fetched through the backend from public market data providers.

## Account Deletion

Users can delete their account from the app. Deletion revokes active sessions, soft-deletes the account identity, and removes user-owned simulated account, position, order, trade, and equity snapshot data. No real funds exist in CryptoSim Pro.

## Technical Logs

If deployed publicly, server logs may include basic technical information such as request timestamps, requested API paths, error logs, IP addresses, user agent strings, and operational diagnostics. These logs should be retained only as long as needed for security, debugging, and operations.

## No Real Financial Activity

CryptoSim Pro does not process payments, deposits, withdrawals, real trades, wallet transactions, or custody of cryptoassets or funds.

## Future Review

Before App Store submission, publish a final privacy policy URL and verify that the policy matches the deployed infrastructure, logging, analytics, hosting provider, and any future data collection changes.
