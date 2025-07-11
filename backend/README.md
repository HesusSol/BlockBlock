# Hood Fight Backend API

This is the backend API for the Hood Fight betting application built on Solana.

## Features

- Wallet balance checking (SOL + SPL tokens)
- Betting transaction creation and submission
- Payout distribution
- Transaction verification
- Mainnet ready

## Setup

1. Install dependencies:
```bash
npm install
```

2. Configure environment:
   - Copy `config.env.example` to `config.env`
   - Update the `APP_WALLET_PRIVATE_KEY` with your app wallet's private key array
   - Update the `BETTING_TOKEN_MINT` if using a different SPL token

3. Start the server:
```bash
npm start
```

For development with auto-restart:
```bash
npm run dev
```

## API Endpoints

### Health Check
- `GET /health` - Server health status

### Wallet Operations
- `GET /api/wallet/:address/balance` - Get SOL and token balance for a wallet
- `GET /api/wallet/token/info` - Get token metadata
- `GET /api/wallet/app/balance` - Get app wallet balance

### Betting
- `POST /api/wallet/bet/create` - Create a betting transaction for user to sign
- `POST /api/wallet/bet/submit` - Submit a signed betting transaction

### Payouts
- `POST /api/wallet/payout/send` - Send payout to winner (admin only)

### Transaction Verification
- `POST /api/wallet/transaction/verify` - Verify a transaction

## Security Notes

- The `APP_WALLET_PRIVATE_KEY` should be kept secure and never exposed to the frontend
- The payout endpoint should have authentication in production
- CORS is configured for local development - update for production domains

## Network Configuration

By default, the backend is configured for Solana mainnet. To change networks:

1. Update `SOLANA_RPC_URL` in `config.env`
2. Update `SOLANA_NETWORK` in `config.env`
3. Restart the server
