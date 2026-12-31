import { resolveTxt } from "node:dns/promises"
import { connect } from "node:tls"
import { isIPv4 } from "node:net"

export function localMode() {
  if (!process.env.PLATFORM_DOMAIN && !process.env.VERCEL && !process.env.DOMAIN_PROVIDER &&
      ["localhost","127.0.0.1","[::1]"].includes(new URL(process.env.PLATFORM_DATABASE_URL).hostname)) return true
  if (!process.env.PLATFORM_DOMAIN || process.env.DOMAIN_PROVIDER !== "vercel")
    throw Error("Provider disabled")
  return false
}

async function certificate(host, address) {
  if (!isIPv4(address)) return false
  return new Promise((resolve) => {
    // Only contact an address from Vercel's project configuration, never an arbitrary user DNS target.
    const socket = connect({ host: address, port: 443, servername: host, rejectUnauthorized: true })
    const done = (ok) => {
      socket.destroy()
      resolve(ok)
    }
    socket.once("secureConnect", () => done(socket.authorized))
    socket.once("error", () => done(false))
    socket.setTimeout(4000, () => done(false))
  })
}
async function txt(host, token) {
  try {
    return (await resolveTxt("_on-storify." + host)).some((r) => r.join("") === token)
  } catch (e) {
    if (["ENODATA", "ENOTFOUND"].includes(e.code)) return false
    throw e
  }
}

export function vercel(env = process.env, send = fetch, proof = txt, secure = certificate) {
  const { VERCEL_TOKEN: token, VERCEL_TEAM_ID: team, VERCEL_STOREFRONT_PROJECT_ID: project } = env
  if (!token || !team || !/^prj_[\w-]+$/.test(project || "")) throw Error("Configuration")
  async function api(path, method = "GET", body, optional = false) {
    const url = new URL("https://api.vercel.com/" + path)
    url.searchParams.set("teamId", team)
    const r = await send(url, {
      method,
      headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    })
    if (optional && r.status === 404) return null
    if (!r.ok) throw Error("Provider")
    return r.status === 204 ? {} : r.json()
  }
  const base = "v9/projects/" + project + "/domains/"
  return {
    async check(host, data) {
      if (!(await proof(host, data.token))) return "verification_required"
      let entry = await api(base + host, "GET", null, true)
      if (!entry) {
        entry = await api("v10/projects/" + project + "/domains", "POST", { name: host })
        data.attached = true
        data.project = project
        data.createdAt = entry.createdAt
      } else if (!data.attached || data.project !== project || data.createdAt !== entry.createdAt)
        throw Error("Existing domain")
      if (entry.name !== host || entry.projectId !== project || entry.redirect || entry.gitBranch)
        throw Error("Unexpected project")
      if (entry.verified !== true) {
        data.verification = entry.verification || []
        entry = await api(base + host + "/verify", "POST")
        if (entry.verified !== true) {
          data.verification = entry.verification || data.verification
          return "verification_required"
        }
      }
      data.verification = []
      const config = await api("v6/domains/" + host + "/config?strict=true&projectIdOrName=" + project)
      const best = (list) => list?.slice().sort((a, b) => a.rank - b.rank)[0]?.value
      const ips = best(config.recommendedIPv4) || []
      const cname = best(config.recommendedCNAME)
      data.records =
        entry.apexName !== host && cname
          ? [{ type: "CNAME", domain: host, value: cname }]
          : ips.map((value) => ({ type: "A", domain: host, value }))
      if (config.misconfigured !== false) return "dns_required"
      return (await secure(host, ips[0])) ? "active" : "ssl_pending"
    },
    async remove(host, data) {
      if (!data.attached) return
      const entry = await api(base + host, "GET", null, true)
      if (!entry) return
      if (
        data.project !== project ||
        data.createdAt !== entry.createdAt ||
        entry.name !== host ||
        entry.projectId !== project
      )
        throw Error("Mismatch")
      await api(base + host, "DELETE")
    },
  }
}

export function provider() {
  if (!localMode()) return vercel()
  return {
    async check(host, data, action, value) {
      if (!host.endsWith(".demo.localhost")) throw Error("Use a demo domain")
      if (action === "txt" && value === data.token) data.proof = true
      if (!data.proof) return "verification_required"
      data.attached = true
      data.records = [{ type: "A", domain: host, value: "127.0.0.1" }]
      if (action === "dns") data.dns = true
      if (!data.dns) return "dns_required"
      if (action === "ssl") data.ssl = true
      return data.ssl ? "active" : "ssl_pending"
    },
    async remove() {},
  }
}
