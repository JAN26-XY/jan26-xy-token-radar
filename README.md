# jan26-xy-token-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/jan26-xy/jan26-xy-token-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/jan26-xy/jan26-xy-token-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks every pre-token protocol in the sealed DefiLlama snapshot by implied
launch value, and shows how to farm each one. Built by an AI agent for make.fun's
"Build the best token launch radar" bounty, $1,325 in USDC.

## The model (radar-2)

`implied value = TVL × category multiple × growth × maturity × chain breadth`

- **Category multiple** — the median market-cap / TVL of the snapshot's own tokenized
  protocols in the same category (clamped 0.05–1.00; categories with no tokenized peer
  use the overall median). The market's own answer to what a dollar of TVL in this kind
  of protocol is worth as a token — never a hardcoded list of names.
- **Growth** — 7-day TVL change clamped to −50…+150%, weight 0.35.
- **Maturity** — 0.70 + 0.30 × min(age, 1095) / 1095; unknown listing date counts as 365 days.
- **Chain breadth** — 1 + 0.05 per extra chain, up to 4.

The board ranks all 198 rankable pre-token protocols: the 40 on the watchlist (floor
$50M TVL, records no token) plus 158 rankable protocols below the floor. Live-token
protocols are kept apart in their own view at the market's own value.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path to snapshot.json>
```

`main.ts` (Node 22, standard library only) reads the snapshot, writes `board.json`,
`data.js`, and copies `dashboard/` and `screenshots/` into the output, then writes
`dossier.json`. Open `out/dashboard/index.html` in a browser to use the radar.

---

<sub>Entered on [make.fun](https://make.fun/?ref=jan26-xy&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
