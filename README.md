# Warp -- Cross-Chain Bridge & Swap CLI

A zero-dependency Node.js CLI for cross-chain token swaps and bridges, powered by the MoonPay CLI.

## Prerequisites

- Node.js 18+
- MoonPay CLI installed and configured (`moonpay` available on PATH)
- At least one wallet set up via `moonpay wallet create`

## Usage

```bash
# Interactive mode (default)
node index.js

# Direct commands
node index.js balance --wallet main --chain solana
node index.js search --query USDC --chain ethereum
node index.js swap --wallet main --chain solana --from SOL --to USDC --amount 0.5
node index.js bridge --wallet main --fromChain solana --toChain base --from USDC --to USDC --amount 10
node index.js track --id <transaction-id>
```

## Interactive Flow

1. Select source chain
2. View token balances on that chain
3. Pick a token to send
4. Choose destination chain and token
5. Get a quote
6. Confirm and execute
7. Track transaction status

## Supported Chains

- Solana
- Ethereum
- Base
- Polygon
- Arbitrum

## How It Works

Warp wraps the MoonPay CLI (`mp` commands) to provide a streamlined bridging and swapping experience. All blockchain interactions go through MoonPay's infrastructure -- no private keys are exposed to this tool.
