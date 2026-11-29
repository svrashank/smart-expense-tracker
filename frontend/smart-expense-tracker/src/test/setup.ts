import { vi } from "vitest";

// The mock data (src/api/mock*.ts) is generated relative to "now" when the module
// loads, so freeze the clock first. Only Date is faked: the mock API's latency
// still uses real timers. Any test can call vi.setSystemTime() to move it.
export const FROZEN_NOW = new Date("2026-11-15T12:00:00+05:30");
vi.useFakeTimers({ now: FROZEN_NOW, toFake: ["Date"] });
