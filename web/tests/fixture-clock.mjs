import { mock } from "node:test";
 // Replay the academic scenarios on Monday of the published fixture week.
if (!process.argv[1]?.endsWith("/library-clock.test.ts")) mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-14T13:20:00+08:00") });
