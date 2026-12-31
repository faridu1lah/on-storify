import { requireSafe, withTarget } from "./provider.mjs"

export async function seed(t, shop) {
  await withTarget(t, async (db) => {
    await db.query("BEGIN")
    await db.query("LOCK TABLE company IN EXCLUSIVE MODE")
    const { rows } = await db.query("SELECT id FROM company")
    if (rows.length) {
      requireSafe(rows.length === 1 && rows[0].id === shop.id)
      await db.query("COMMIT")
      return
    }
    const nl = shop.default_locale === "nl"
    await db.query(
      "INSERT INTO company(id,name,description,default_language,currency,public_url) VALUES($1,$2,'',$3,$4,$5)",
      [shop.id, shop.name, shop.default_locale, shop.currency, shop.origin],
    )
    await db.query("INSERT INTO shop_setup(id) VALUES(1)")
    for (const [placement, slug, label, href] of [
      ["header", "shop", nl ? "Winkel" : "Shop", "/shop"],
      ["footer", "contact", "Contact", "/contact"],
    ]) {
      await db.query("INSERT INTO custom_pages(slug,title,content,is_published) VALUES($1,$2,'',true)", [
        slug,
        label,
      ])
      await db.query(
        "WITH menu AS (INSERT INTO menus(name,placement) VALUES($1,$2) RETURNING id) INSERT INTO menu_items(menu_id,label,link_type,href,page_slug) SELECT id,$1,'page',$3,$4 FROM menu",
        [label, placement, href, slug],
      )
    }
    if (shop.sample_products) {
      await db.query(
        "INSERT INTO collections(slug,title,subtitle,description,image) VALUES('demo',$1,'','','')",
        [nl ? "Voorbeelden" : "Samples"],
      )
      for (const n of [1, 2])
        await db.query(
          "WITH item AS (INSERT INTO products(slug,name,price,collection_slug,images,stock,description,details) VALUES($1,$2,10,'demo','{}',10,'','[]') RETURNING id) INSERT INTO product_variants(product_id,price,stock) SELECT id,10,10 FROM item",
          ["demo-" + n, (nl ? "Voorbeeldproduct " : "Sample product ") + n],
        )
    }
    await db.query("COMMIT")
  })
}
