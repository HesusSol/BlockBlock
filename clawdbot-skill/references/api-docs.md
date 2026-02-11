# BlockBlock API Reference

Base URL: configured via `BLOCKBLOCK_API_URL` (default `http://localhost:3001`)

Authentication: Most endpoints require the `X-Wallet-Address` header set to a valid Solana wallet address.

## Public Endpoints

### GET /health

Returns server status and Solana network info.

Response:
```json
{
  "status": "OK",
  "network": "devnet",
  "database": { "connected": true, "readyState": 1 },
  "timestamp": "2026-02-11T00:00:00.000Z"
}
```

### GET /api/hood

Returns all active hoods (Chicago neighborhoods).

Response:
```json
{
  "success": true,
  "data": [
    { "name": "Pilsen", "points": [...], "description": "..." },
    { "name": "Wicker Park", "points": [...], "description": "..." }
  ],
  "count": 9
}
```

### GET /api/hood/name/:name

Returns a specific hood by name (case-insensitive).

### GET /api/wallet/token/info

Returns HOOD token metadata.

Response:
```json
{
  "success": true,
  "data": {
    "mint": "F8WARtJ91BLVYuTXGK5MuZEs22zjzLAwVaxgNGHdvGru",
    "decimals": 9,
    "symbol": "HOOD",
    "name": "Hood Fight Token"
  }
}
```

### GET /api/wallet/app/balance

Returns the app wallet's SOL and HOOD token balances.

## Authenticated Endpoints

All require `X-Wallet-Address` header.

### POST /api/user/check

Check if a wallet is registered.

Request body: `{ "walletAddress": "<address>" }`

Response (not registered):
```json
{
  "success": true,
  "data": { "exists": false, "requiresRegistration": true }
}
```

Response (registered):
```json
{
  "success": true,
  "data": {
    "exists": true,
    "username": "player1",
    "isAuthenticated": true,
    "user": { "username": "...", "walletAddress": "...", "solBalance": 1.5, "tokenBalance": 500 }
  }
}
```

### POST /api/user/register

Register a new wallet.

Request body: `{ "walletAddress": "<address>" }`

### POST /api/user/set-username

Set username for a registered wallet. Username must be 3-20 characters, alphanumeric and underscores only.

Request body: `{ "walletAddress": "<address>", "username": "<name>" }`

### GET /api/user/profile

Get the authenticated user's profile with current balances.

### GET /api/wallet/:address/balance

Get SOL and HOOD token balances for the authenticated wallet.

Response:
```json
{
  "success": true,
  "data": {
    "walletAddress": "...",
    "solBalance": 1.5,
    "tokenBalance": 500,
    "tokenMint": "F8WARtJ91BLVYuTXGK5MuZEs22zjzLAwVaxgNGHdvGru",
    "username": "player1"
  }
}
```

### POST /api/wallet/bet/simple

Create a bet transaction. Returns a transaction for the user's wallet to sign.

Request body:
```json
{
  "hoodName": "Pilsen",
  "groupName": "Group A",
  "amount": 100
}
```

Response:
```json
{
  "success": true,
  "data": {
    "transaction": "<serialized_bytes>",
    "message": "Sign this transaction to bet 100 HOOD tokens on Pilsen",
    "amount": 100,
    "hoodName": "Pilsen",
    "groupName": "Group A"
  }
}
```

### POST /api/wallet/faucet

Request test HOOD tokens (devnet only, 1000 tokens per request, 1-minute cooldown).

Response:
```json
{
  "success": true,
  "data": {
    "amount": 1000,
    "txSignature": "...",
    "newBalance": 1500,
    "message": "Successfully sent 1000 HOOD tokens!"
  }
}
```

### GET /api/wallet/fight/status/:groupName

Check the status of a fight group.

### POST /api/wallet/fight/complete

Complete a fight and process payouts. Returns winner and payout details.

## Error Response Format

All errors follow this structure:

```json
{
  "success": false,
  "error": "Description of the error",
  "code": "ERROR_CODE"
}
```

Common error codes: `WALLET_ADDRESS_MISSING`, `USER_NOT_FOUND`, `USERNAME_NOT_SET`, `INSUFFICIENT_FUNDS`, `RATE_LIMITED`, `ACCESS_DENIED`, `MISSING_FIELDS`
