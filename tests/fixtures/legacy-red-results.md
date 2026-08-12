# Legacy regression baseline

- Baseline commit: `5490953dc80b9d183f022f2a91f0bd09879af931`
- Browser: Playwright Chromium 139.0.7258.5
- Command: `npm run test:red`
- Result: 8 failed, 0 passed, exit code 1
- Captured: 2026-08-12, Asia/Shanghai

| Regression | Observed legacy failure |
|---|---|
| Mobile start-node visibility | Expected visible, received false at 390x844. |
| Minimum effective text size | Expected at least 14px, received 4.0625px. |
| Long Chinese title wrapping | Heading client width was 184px while scroll width was 1316px. |
| Second edit after restore | Expected `第二次修改`, restored `第一次修改`. |
| Drag autosave | Moved position `495px,475px` restored as `375px,400px`. |
| Corrupt state recovery | `JSON.parse` raised an uncaught syntax error. |
| Per-chart storage isolation | `chart-b` restored `chart-a` text. |
| PNG export | No download occurred within five seconds; the legacy alert path reported export failure. |

The first attempted run was discarded because the Playwright browser binaries were not installed; environment launch errors are not counted as behavioral red evidence.
