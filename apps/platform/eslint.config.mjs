import next from "eslint-config-next/core-web-vitals"
const config = [
  ...next,
  { ignores: ["public/**", ".next/**", "next-env.d.ts"] },
]

export default config
