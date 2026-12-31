import { defineRailway, github, preserve, project, service } from "railway/iac"

export const partial = "on-storify-worker"

export default defineRailway(() => {
  const worker = service("on-storify-worker", {
    source: github("faridu1lah/on-storify", { branch: "master", rootDirectory: "/" }),
    build: { builder: "RAILPACK", buildCommand: "npm run build -w apps/worker" },
    deploy: {
      startCommand: "npm run worker:start",
      numReplicas: 1,
      sleepApplication: false,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    env: {
      RAILPACK_NODE_VERSION: "24",
      WORKER_PROVIDER: "neon",
      WORKER_INTERVAL_MS: "5000",
      PLATFORM_DOMAIN: preserve(),
      PLATFORM_DIRECT_URL: preserve(),
      NEON_PROJECT_ID: preserve(),
      NEON_BRANCH_ID: preserve(),
      NEON_API_KEY: preserve(),
      NEON_ADMIN_DIRECT_URL: preserve(),
      CONFIRM_NEON_TARGET: preserve(),
      TENANT_CREDENTIALS_KEY: preserve(),
      DOMAIN_API_SECRET: preserve(),
    },
  })
  return project("on-storify", { resources: [worker] })
})
