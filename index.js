#!/usr/bin/env node
'use strict';
const { execSync } = require('child_process');
const readline = require('readline');

// ── ANSI helpers ──
const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  red: '\x1b[31m', green: '\x1b[32m', yellow: '\x1b[33m',
  blue: '\x1b[34m', magenta: '\x1b[35m', cyan: '\x1b[36m', white: '\x1b[37m',
};
const banner = `
${c.cyan}${c.bold}  _       __
 | |     / /___ __________
 | | /| / / __ \`/ ___/ __ \\
 | |/ |/ / /_/ / /  / /_/ /
 |__/|__/\\__,_/_/  / .___/
                  /_/      ${c.reset}
${c.dim} Cross-chain bridge & swap CLI${c.reset}
`;

const CHAINS = ['solana', 'ethereum', 'base', 'polygon', 'arbitrum'];
const CHAIN_COLORS = { solana: c.magenta, ethereum: c.blue, base: c.cyan, polygon: c.magenta, arbitrum: c.blue };

// ── MoonPay CLI wrapper ──
function mp(cmd) {
  try {
    const out = execSync(`moonpay ${cmd}`, { encoding: 'utf8', timeout: 30000, stdio: ['pipe', 'pipe', 'pipe'] });
    return out.trim();
  } catch (e) {
    const msg = (e.stderr || e.stdout || e.message || '').trim();
    throw new Error(msg || 'MoonPay CLI command failed');
  }
}

function mpJson(cmd) {
  const raw = mp(`${cmd} --json`);
  try { return JSON.parse(raw); } catch { return raw; }
}

// ── Core commands ──
function getBalances(wallet, chain) {
  return mpJson(`token balance list --wallet ${wallet} --chain ${chain}`);
}

function searchToken(query, chain) {
  return mpJson(`token search --query ${query} --chain ${chain}`);
}

function doSwap(wallet, chain, from, to, amount) {
  return mpJson(`token swap --wallet ${wallet} --chain ${chain} --from ${from} --to ${to} --amount ${amount}`);
}

function doBridge(wallet, fromChain, toChain, from, to, amount) {
  return mpJson(`token bridge --wallet ${wallet} --fromChain ${fromChain} --toChain ${toChain} --from ${from} --to ${to} --amount ${amount}`);
}

function trackTx(id) {
  return mpJson(`transaction retrieve --id ${id}`);
}

// ── Display helpers ──
function printBalances(balances, chain) {
  const cc = CHAIN_COLORS[chain] || c.white;
  console.log(`\n${cc}${c.bold}  Balances on ${chain.toUpperCase()}${c.reset}\n`);
  if (!Array.isArray(balances) || balances.length === 0) {
    console.log(`  ${c.dim}(no tokens found)${c.reset}`);
    return;
  }
  balances.forEach((t, i) => {
    const sym = t.symbol || t.name || 'Unknown';
    const bal = t.balance ?? t.amount ?? '0';
    const usd = t.usdValue ? `${c.dim}($${Number(t.usdValue).toFixed(2)})${c.reset}` : '';
    console.log(`  ${c.bold}${i + 1}.${c.reset} ${c.yellow}${sym}${c.reset}  ${c.white}${bal}${c.reset} ${usd}`);
  });
  console.log();
}

function printResult(label, data) {
  console.log(`\n${c.green}${c.bold}  ${label}${c.reset}`);
  if (typeof data === 'object') {
    Object.entries(data).forEach(([k, v]) => {
      console.log(`  ${c.dim}${k}:${c.reset} ${c.white}${typeof v === 'object' ? JSON.stringify(v) : v}${c.reset}`);
    });
  } else {
    console.log(`  ${data}`);
  }
  console.log();
}

// ── Readline helpers ──
function createRL() {
  return readline.createInterface({ input: process.stdin, output: process.stdout });
}

function ask(rl, q) {
  return new Promise(r => rl.question(q, r));
}

async function pick(rl, prompt, options) {
  console.log(`\n${c.bold}  ${prompt}${c.reset}`);
  options.forEach((o, i) => console.log(`  ${c.cyan}${i + 1}${c.reset}) ${o}`));
  while (true) {
    const ans = await ask(rl, `\n  ${c.yellow}>${c.reset} `);
    const idx = parseInt(ans, 10) - 1;
    if (idx >= 0 && idx < options.length) return { index: idx, value: options[idx] };
    console.log(`  ${c.red}Invalid choice. Pick 1-${options.length}${c.reset}`);
  }
}

// ── CLI argument parser ──
function parseArgs(args) {
  const flags = {}; let cmd = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const key = args[i].slice(2);
      flags[key] = (i + 1 < args.length && !args[i + 1].startsWith('--')) ? args[++i] : true;
    } else if (!cmd) { cmd = args[i]; }
  }
  return { cmd, flags };
}

// ── Direct CLI commands ──
function runDirect(cmd, flags) {
  try {
    switch (cmd) {
      case 'balance': case 'balances': {
        const { wallet = 'main', chain = 'solana' } = flags;
        const bal = getBalances(wallet, chain);
        printBalances(bal, chain);
        break;
      }
      case 'search': {
        const { query, chain = 'solana' } = flags;
        if (!query) { console.log(`${c.red}  --query required${c.reset}`); process.exit(1); }
        const res = searchToken(query, chain);
        printResult(`Search: ${query} on ${chain}`, Array.isArray(res) ? res.slice(0, 10) : res);
        break;
      }
      case 'swap': {
        const { wallet = 'main', chain, from, to, amount } = flags;
        if (!chain || !from || !to || !amount) { console.log(`${c.red}  --chain, --from, --to, --amount required${c.reset}`); process.exit(1); }
        console.log(`\n${c.yellow}  Swapping ${amount} ${from} -> ${to} on ${chain}...${c.reset}`);
        const res = doSwap(wallet, chain, from, to, amount);
        printResult('Swap submitted', res);
        break;
      }
      case 'bridge': {
        const { wallet = 'main', fromChain, toChain, from, to, amount } = flags;
        if (!fromChain || !toChain || !from || !to || !amount) { console.log(`${c.red}  --fromChain, --toChain, --from, --to, --amount required${c.reset}`); process.exit(1); }
        console.log(`\n${c.yellow}  Bridging ${amount} ${from} (${fromChain}) -> ${to} (${toChain})...${c.reset}`);
        const res = doBridge(wallet, fromChain, toChain, from, to, amount);
        printResult('Bridge submitted', res);
        break;
      }
      case 'track': {
        const { id } = flags;
        if (!id) { console.log(`${c.red}  --id required${c.reset}`); process.exit(1); }
        const res = trackTx(id);
        printResult(`Transaction ${id}`, res);
        break;
      }
      default:
        console.log(`${c.red}  Unknown command: ${cmd}${c.reset}`);
        console.log(`  Commands: balance, search, swap, bridge, track`);
        process.exit(1);
    }
  } catch (e) {
    console.error(`${c.red}  Error: ${e.message}${c.reset}`);
    process.exit(1);
  }
}

// ── Interactive flow ──
async function interactive() {
  console.log(banner);
  const rl = createRL();
  try {
    // 1. Pick wallet
    const walletName = (await ask(rl, `  ${c.bold}Wallet name${c.reset} ${c.dim}(default: main)${c.reset}: `)) || 'main';

    // 2. Pick source chain
    const srcChain = (await pick(rl, 'Select source chain:', CHAINS)).value;

    // 3. Show balances
    console.log(`\n${c.dim}  Fetching balances on ${srcChain}...${c.reset}`);
    let balances;
    try { balances = getBalances(walletName, srcChain); } catch (e) { balances = []; console.log(`  ${c.red}${e.message}${c.reset}`); }
    printBalances(balances, srcChain);

    // 4. Enter token to send
    const fromToken = (await ask(rl, `  ${c.bold}Token to send${c.reset} ${c.dim}(symbol)${c.reset}: `)).trim().toUpperCase();
    if (!fromToken) { console.log(`${c.red}  No token specified.${c.reset}`); rl.close(); return; }

    const amount = (await ask(rl, `  ${c.bold}Amount${c.reset}: `)).trim();
    if (!amount || isNaN(Number(amount))) { console.log(`${c.red}  Invalid amount.${c.reset}`); rl.close(); return; }

    // 5. Pick destination chain
    const destChain = (await pick(rl, 'Select destination chain:', CHAINS)).value;
    const isBridge = destChain !== srcChain;

    // 6. Destination token
    const defaultDest = isBridge ? fromToken : '';
    const destPrompt = isBridge
      ? `  ${c.bold}Destination token${c.reset} ${c.dim}(default: ${fromToken})${c.reset}: `
      : `  ${c.bold}Destination token${c.reset}: `;
    const toToken = ((await ask(rl, destPrompt)).trim().toUpperCase()) || defaultDest;
    if (!toToken) { console.log(`${c.red}  No destination token.${c.reset}`); rl.close(); return; }

    // 7. Confirm
    const action = isBridge ? 'Bridge' : 'Swap';
    const route = isBridge
      ? `${fromToken} (${srcChain}) -> ${toToken} (${destChain})`
      : `${fromToken} -> ${toToken} (${srcChain})`;
    console.log(`\n${c.bold}  ${action}: ${c.yellow}${amount} ${route}${c.reset}`);
    console.log(`  ${c.dim}Wallet: ${walletName}${c.reset}`);

    const confirm = await ask(rl, `\n  ${c.bold}Confirm? ${c.green}(y/n)${c.reset} `);
    if (confirm.toLowerCase() !== 'y') { console.log(`\n  ${c.dim}Cancelled.${c.reset}`); rl.close(); return; }

    // 8. Execute
    console.log(`\n${c.yellow}  Submitting ${action.toLowerCase()}...${c.reset}`);
    let result;
    try {
      result = isBridge
        ? doBridge(walletName, srcChain, destChain, fromToken, toToken, amount)
        : doSwap(walletName, srcChain, fromToken, toToken, amount);
      printResult(`${action} submitted`, result);
    } catch (e) {
      console.log(`\n  ${c.red}${action} failed: ${e.message}${c.reset}`);
      rl.close(); return;
    }

    // 9. Track
    const txId = result?.id || result?.transactionId;
    if (txId) {
      const doTrack = await ask(rl, `  ${c.bold}Track transaction? ${c.green}(y/n)${c.reset} `);
      if (doTrack.toLowerCase() === 'y') {
        console.log(`\n${c.dim}  Checking status...${c.reset}`);
        try {
          const status = trackTx(txId);
          printResult(`Transaction ${txId}`, status);
        } catch (e) { console.log(`  ${c.red}${e.message}${c.reset}`); }
      }
    }

    console.log(`${c.green}${c.bold}  Done!${c.reset}\n`);
  } finally { rl.close(); }
}

// ── Main ──
const { cmd, flags } = parseArgs(process.argv.slice(2));
if (cmd) { runDirect(cmd, flags); } else { interactive().catch(e => { console.error(`${c.red}${e.message}${c.reset}`); process.exit(1); }); }
