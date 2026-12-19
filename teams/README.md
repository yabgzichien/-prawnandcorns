# Compass Teams

This folder is an independent demo app. Keep the competition app in `web/` unchanged.

Use Node 24 and run `npm ci` in this directory. Set `TEAMS_HOST` to the production hostname without a scheme or path and supply the existing provider configuration on the server. Include the hostname on every deployment. Keep provider keys out of the repository. For a local macOS model, compile Local.swift to local-model on a supported Mac.

Run `npm run build` and `npm run start -- -H 127.0.0.1 -p 3788`. Open Ask Compass, select History and choose Running Club or New group. New chat still starts a personal conversation. The direct route is `/teams`. In Running Club, prepare and send the first message. Add ten runners and review the revised draft before any action. Moodle, AC and venue records are simulated. A hosted reload clears the Teams session.

Anyone who can reach the hosted site can use its AI. Origin checks and per-instance limits of 24 requests per client and 60 total per minute do not guarantee a spending cap. Use fictional details only.

Run `node --test tests/*.test.mjs` for the Teams unit tests. With the app running and Playwright Chromium available, run `node tests/run-demo.mjs` and `node tests/groups.mjs`. Both intercept model calls. Use `node tests/integration.mjs` to check the shared history panel and `node tests/teams-unavailable.mjs` for service failure and recovery. For the hosted app, set `TEAMS_URL` to its HTTPS origin and add `--hosted`.
