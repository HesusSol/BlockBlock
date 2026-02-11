#!/usr/bin/env bash
# BlockBlock API helper script for Clawdbot/OpenClaw integration
# Usage: ./blockblock-api.sh <command> [args...]

set -euo pipefail

API_URL="${BLOCKBLOCK_API_URL:-http://localhost:3001}"
WALLET="${BLOCKBLOCK_WALLET_ADDRESS:-}"

# Common curl options
CURL_OPTS=(-s -S --max-time 30)

header_args() {
  if [ -n "$WALLET" ]; then
    echo "-H" "X-Wallet-Address: $WALLET"
  fi
}

api_get() {
  local endpoint="$1"
  curl "${CURL_OPTS[@]}" $(header_args) "${API_URL}${endpoint}" | jq .
}

api_post() {
  local endpoint="$1"
  local data="${2:-{}}"
  curl "${CURL_OPTS[@]}" -X POST \
    -H "Content-Type: application/json" \
    $(header_args) \
    -d "$data" \
    "${API_URL}${endpoint}" | jq .
}

case "${1:-help}" in
  health)
    api_get "/health"
    ;;

  list-hoods)
    api_get "/api/hood"
    ;;

  get-hood)
    if [ -z "${2:-}" ]; then
      echo "Usage: $0 get-hood <hood_name>" >&2
      exit 1
    fi
    # URL-encode the hood name (basic spaces handling)
    local_name=$(echo "$2" | sed 's/ /%20/g')
    api_get "/api/hood/name/${local_name}"
    ;;

  balance)
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_get "/api/wallet/${WALLET}/balance"
    ;;

  token-info)
    api_get "/api/wallet/token/info"
    ;;

  register)
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_post "/api/user/register" "{\"walletAddress\": \"$WALLET\"}"
    ;;

  check-user)
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_post "/api/user/check" "{\"walletAddress\": \"$WALLET\"}"
    ;;

  set-username)
    if [ -z "${2:-}" ]; then
      echo "Usage: $0 set-username <username>" >&2
      exit 1
    fi
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_post "/api/user/set-username" "{\"walletAddress\": \"$WALLET\", \"username\": \"$2\"}"
    ;;

  profile)
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_get "/api/user/profile"
    ;;

  bet)
    if [ -z "${2:-}" ] || [ -z "${3:-}" ] || [ -z "${4:-}" ]; then
      echo "Usage: $0 bet <hood_name> <group_name> <amount>" >&2
      exit 1
    fi
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_post "/api/wallet/bet/simple" "{\"hoodName\": \"$2\", \"groupName\": \"$3\", \"amount\": $4}"
    ;;

  faucet)
    if [ -z "$WALLET" ]; then
      echo '{"success": false, "error": "BLOCKBLOCK_WALLET_ADDRESS not set"}' | jq .
      exit 1
    fi
    api_post "/api/wallet/faucet" "{}"
    ;;

  fight-status)
    if [ -z "${2:-}" ]; then
      echo "Usage: $0 fight-status <group_name>" >&2
      exit 1
    fi
    local_group=$(echo "$2" | sed 's/ /%20/g')
    api_get "/api/wallet/fight/status/${local_group}"
    ;;

  app-balance)
    api_get "/api/wallet/app/balance"
    ;;

  help|*)
    cat <<'USAGE'
BlockBlock API Helper for Clawdbot

Commands:
  health                              Check server status
  list-hoods                          List all active neighborhoods
  get-hood <name>                     Get a specific hood by name
  balance                             Get wallet SOL + HOOD balance
  token-info                          Get HOOD token metadata
  register                            Register wallet with BlockBlock
  check-user                          Check wallet registration status
  set-username <username>             Set username (3-20 chars, alphanumeric/_)
  profile                             View user profile
  bet <hood> <group> <amount>         Place a bet (creates transaction)
  faucet                              Request test HOOD tokens (devnet)
  fight-status <group>                Check fight group status
  app-balance                         Check app wallet balance

Environment Variables:
  BLOCKBLOCK_API_URL                  API base URL (default: http://localhost:3001)
  BLOCKBLOCK_WALLET_ADDRESS           Your Solana wallet address (required)
USAGE
    ;;
esac
