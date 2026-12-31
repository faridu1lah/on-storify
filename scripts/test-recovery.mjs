import { archive, rehearse, backupAndCheck } from "./recovery.mjs"
import { createHash } from "node:crypto"
import { readFileSync, writeFileSync } from "node:fs"
import assert from "node:assert/strict"

async function snapshot(db) {
  const { rows } = await db.query(
    "SELECT tablename FROM pg_tables WHERE schemaname='public' ORDER BY tablename",
  )
  const digest = createHash("sha256")
  for (const { tablename } of rows) {
    assert.match(tablename, /^[a-z_]+$/)
    const {
      rows: [result],
    } = await db.query(
      'SELECT count(*) n, md5(string_agg(to_jsonb(t)::text,chr(10) ORDER BY to_jsonb(t)::text)) signature FROM "' +
        tablename +
        '" t',
    )
    digest.update(JSON.stringify([tablename, result]))
  }
  const {
    rows: [check],
  } = await db.query(
    "SELECT sum(total) total,(SELECT count(*) FROM uploaded_images) images,(SELECT count(*) FROM integration_settings) integrations FROM orders",
  )
  assert.ok(Number(check.total) > 0 && Number(check.images) > 0 && Number(check.integrations) > 0)
  return digest.update(JSON.stringify(check)).digest("hex")
}
export async function testRecovery(a, b, platform, root) {
  for (const shop of [a, b])
    await shop.db.query(
      "INSERT INTO integration_settings(provider,enabled,config) VALUES('smtp',false,jsonb_build_object('fixture',$1::text))",
      [shop.host],
    )
  const before = await snapshot(b.db)
  await backupAndCheck(platform.name, root)
  await archive(b.name, root)
  const expected = await snapshot(a.db)
  const file = archive(a.name, root)
  const start = performance.now()
  await rehearse(file, async (db) => assert.equal(await snapshot(db), expected), root)
  const elapsed = Math.ceil(performance.now() - start)
  assert.ok(elapsed < 7200000)
  assert.equal(await snapshot(b.db), before)
  const path = root + "/exports/" + file
  const bytes = readFileSync(path)
  bytes[20] ^= 1
  writeFileSync(path, bytes)
  let called = false
  await assert.rejects(
    rehearse(
      file,
      async () => {
        called = true
      },
      root,
    ),
  )
  assert.equal(called, false)
  console.log(
    "OK · afzonderlijk herstel, aantallen, totalen, integraties, bestanden, tweede winkel onveranderd ·",
    elapsed,
    "ms",
  )
}
