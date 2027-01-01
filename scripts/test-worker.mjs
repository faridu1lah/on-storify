import { maintain } from "../apps/worker/maintenance.mjs"
import assert from "node:assert/strict"
import test from "node:test"
import { serve, settings } from "../apps/worker/service.mjs"

const env = {
  WORKER_PROVIDER: "neon",
  PLATFORM_DOMAIN: "example.test",
  DOMAIN_API_SECRET: "x".repeat(32),
  TENANT_CREDENTIALS_KEY: "a".repeat(64),
  NEON_PROJECT_ID: "project",
  NEON_BRANCH_ID: "br-test",
  CONFIRM_NEON_TARGET: "project/br-test",
  NEON_API_KEY: "fake",
  NEON_ADMIN_DIRECT_URL: "postgres://owner:test@ep-example.region.neon.tech/neondb?sslmode=verify-full",
  PLATFORM_DIRECT_URL: "postgres://owner:test@ep-platform.region.neon.tech/neondb?sslmode=verify-full",
}
test("explicit Neon opt-in and separate direct targets", () => {
  assert.equal(settings(env, []).config.provider, "neon")
  for (const override of [
    { WORKER_PROVIDER: "" },
    { VERCEL_ENV: "preview" },
    { RAILWAY_ENVIRONMENT_NAME: "pr-123" },
    { RAILWAY_PULL_REQUEST_ID: "23" },
    { PLATFORM_DOMAIN: "shop.localhost" },
    { LOCAL_PG_PASSWORD: "test" },
    { CONFIRM_NEON_TARGET: "other/br-test" },
    { DOMAIN_API_SECRET: "" },
    { WORKER_INTERVAL_MS: "0" },
    { PLATFORM_DIRECT_URL: env.NEON_ADMIN_DIRECT_URL },
    { PLATFORM_DIRECT_URL: env.PLATFORM_DIRECT_URL.replace("verify-full", "require") },
  ])
    assert.throws(() => settings({ ...env, ...override }, []))
})
test("backoff, recovery, heartbeat, bounded idle delay and graceful stop", async () => {
  const stop = new AbortController(),
    events = [],
    delays = []
  let n = 0
  await serve({
    ...settings(env, []),
    signal: stop.signal,
    log: (event, data) => events.push({ event, data }),
    check: async () => {
      if (++n <= 2) throw Error("secret")
      if (n === 10) stop.abort()
      return { ready: n === 9 ? 1 : 0, processed: 0 }
    },
    wait: async (ms) => delays.push(ms),
  })
  assert.deepEqual(delays, [5000, 10000, 5000, 10000, 20000, 40000, 40000, 40000, 5000])
  assert.equal(events.at(-1).event, "stopped")
  assert.ok(events.some((x) => x.event === "reconnected") && events.some((x) => x.event === "heartbeat"))
  assert.ok(!JSON.stringify(events).includes("secret"))
})

test("local commands fail closed when supplied with Neon credentials", () => {
  assert.throws(() => settings(env, ["--local"]))
})

test("maintenance recovers after lost connection without logging secrets", async () => {
  const stop = new AbortController(),
    events = []
  let n = 0
  await maintain({
    config: {},
    signal: stop.signal,
    log: (event, data) => events.push({ event, data }),
    run: async () => {
      if (!n++) throw Error("private connection string")
      stop.abort()
      return 5
    },
    wait: async () => {},
  })
  assert.deepEqual(
    events.map((x) => x.event),
    ["maintenance_error", "maintenance_heartbeat"],
  )
  assert.equal(events.at(-1).data.ready, 5)
  assert.ok(!JSON.stringify(events).includes("private"))
})
