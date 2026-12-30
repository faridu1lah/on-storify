import { AsyncLocalStorage } from "node:async_hooks"
import { createCipheriv, randomBytes } from "node:crypto"
import { Client } from "pg"
import { afterAll, describe, expect, it, vi } from "vitest"
import { query, getPool, withShop, forEachActiveShop } from "@/lib/db"
import { resolveHost, runtime, ShopPools, type Route } from "@/lib/db/runtime"
import { addUserAddress, deleteUserAddress, getUserAddresses, updateUserAddress } from "@/lib/services/addresses.service"

const hosts = new AsyncLocalStorage<string>()
vi.mock("server-only", () => ({}))
vi.mock("next/headers", () => ({ headers: async () => new Headers({ host: hosts.getStore() ?? "" }) }))
const a = "nangarwear.localhost:3000"
const b = "testshop.localhost:3000"
const current = async () => (await query("SELECT current_database() AS name")).rows[0].name

function rotate(route: Route, url: string) {
  const key = randomBytes(32)
  vi.stubEnv("TENANT_CREDENTIALS_KEY_V99999", key.toString("hex"))
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm",key,iv)
  cipher.setAAD(Buffer.from(route.tenant_id))
  const data = Buffer.concat([iv,cipher.update(url),cipher.final(),cipher.getAuthTag()])
  return {...route, encrypted_connection_url:"v99999:"+data.toString("base64")}
}

describe.runIf(process.env.ON_STORIFY_LOCAL_TEST === "1")("Docker tenant database", () => {
  afterAll(async () => {
    clearInterval(runtime().timer)
    await runtime().shops.sweep(Infinity)
    await runtime().platform.$disconnect()
    vi.unstubAllEnvs()
  })

  it("isolates concurrent requests and background tasks", async () => {
    await Promise.all(Array.from({length:24}, (_,i) => hosts.run(i%2?a:b,async () => {
      expect(await current()).toBe(i%2?"tenant_a_dev":"tenant_b_dev")
    })))
    const names: string[] = []
    await forEachActiveShop(async () => { names.push(await current()) })
    expect(names.sort()).toEqual(["tenant_a_dev","tenant_b_dev"])
    await expect(current()).rejects.toThrow("host")
    await expect(hosts.run("unknown.localhost",current)).rejects.toThrow("Unknown")
  })

  it("matches pg and Prisma for Decimal, dates, nulls and addresses", async () => {
    for (const host of [a,b]) await hosts.run(host,async () => {
      const row = (await query("SELECT id,total,created_at,payment_provider_id,user_id FROM orders ORDER BY id LIMIT 1")).rows[0]
      const order = await withShop(db => db.orders.findUniqueOrThrow({where:{id:row.id}}))
      expect(order.total.toFixed(2)).toBe(row.total)
      expect(order.created_at).toEqual(row.created_at)
      expect(order.payment_provider_id).toBeNull()
      expect(order.payment_provider_id).toEqual(row.payment_provider_id)
      const addresses = await getUserAddresses(row.user_id)
      expect(addresses.map(r=>r.id).sort()).toEqual((await query("SELECT id FROM addresses WHERE user_id=$1 ORDER BY id",[row.user_id])).rows.map(r=>r.id))
    })
  })

  it("writes addresses only to the selected shop", async () => {
    await hosts.run(a, async () => {
      const user = (await query("SELECT id FROM users ORDER BY id LIMIT 1")).rows[0].id
      const label = "test-" + randomBytes(6).toString("hex")
      try {
        await addUserAddress(user,{label,name:"Test",street:"Test",city:"Test",state:"NH",zip:"1000",country:"NL",phone:"000",isDefault:false})
        const address = (await getUserAddresses(user)).find(item=>item.label===label)!
        expect(address).toBeDefined()
        await updateUserAddress(user,{...address,city:"Amsterdam"})
        expect((await getUserAddresses(user)).find(item=>item.id===address.id)?.city).toBe("Amsterdam")
        expect((await hosts.run(b,()=>query("SELECT id FROM addresses WHERE label=$1",[label]))).rowCount).toBe(0)
        await deleteUserAddress(user,address.id)
        expect((await getUserAddresses(user)).some(item=>item.id===address.id)).toBe(false)
      } finally {
        await query("DELETE FROM addresses WHERE user_id=$1 AND label=$2",[user,label])
      }
    })
  })

  it("keeps a transaction on its connection and rolls back both APIs", async () => {
    await hosts.run(a,async () => {
      const before = (await query("SELECT name FROM company")).rows[0].name
      const client = await getPool().connect()
      try {
        await client.query("BEGIN")
        await client.query("UPDATE company SET name='local rollback'")
        expect((await client.query("SELECT name FROM company")).rows[0].name).toBe("local rollback")
        expect(await hosts.run(b,current)).toBe("tenant_b_dev")
      } finally { await client.query("ROLLBACK"); client.release() }
      await expect(withShop(db=>db.$transaction(async tx=>{
        await tx.company.updateMany({data:{name:"local rollback"}})
        throw Error("rollback")
      }))).rejects.toThrow("rollback")
      expect((await query("SELECT name FROM company")).rows[0].name).toBe(before)
    })
  })

  it("denies cross-shop connections and schema changes",async () => {
    const other = new URL(process.env.TEST_A!)
    other.pathname = "/tenant_b_dev"
    const wrong = new Client({connectionString:other.href})
    try { await expect(wrong.connect()).rejects.toMatchObject({code:"42501"}) }
    finally { await wrong.end() }
    await hosts.run(a,async () => {
      const r = await query("SELECT has_schema_privilege('public','CREATE') AS ddl,has_table_privilege('schema_migrations','UPDATE') AS migration")
      expect(r.rows[0]).toEqual({ddl:false,migration:false})
    })
  })

  it("bounds both pool count and connections and retires only idle pools", async () => {
    const pools = new ShopPools(1,1,200,1)
    const ra = await resolveHost(a)
    const rb = await resolveHost(b)
    const lease = await pools.acquire(ra)
    const connection = await lease.pg.connect()
    try {
      await pools.sweep(Infinity)
      await expect(pools.acquire(rb)).rejects.toThrow("capacity")
      await expect(lease.pg.connect()).rejects.toThrow(/timeout/i)
      expect((await connection.query("SELECT 1")).rowCount).toBe(1)
    } finally { connection.release(); lease.release() }
    const next = await pools.acquire(rb)
    expect(lease.pg.ended).toBe(true)
    next.release()
    await pools.sweep(Infinity)
    expect(next.pg.ended).toBe(true)
  })

  it("rotates credentials, rejects tampering and never falls back", async () => {
    const pools = new ShopPools()
    const ra = await resolveHost(a)
    const first = await pools.acquire(ra)
    const rotated = await pools.acquire(rotate(ra,process.env.TEST_A!))
    expect(rotated.pg).not.toBe(first.pg)
    expect(first.pg.ended).toBe(false)
    first.release()
    rotated.release()
    const bad = new URL(process.env.TEST_A!)
    bad.port = "1"
    const down = await pools.acquire(rotate(ra,bad.href))
    try {
      await expect(down.pg.query("SELECT 1")).rejects.toThrow()
      expect(await hosts.run(b,current)).toBe("tenant_b_dev")
    } finally { down.release() }
    await expect(pools.acquire({...ra,tenant_id:"different"})).rejects.toThrow("Invalid tenant")
    await pools.sweep(Infinity)
  })
})
