import "server-only"

import { withShop } from "@/lib/db"
import { invalidateServerCache } from "@/lib/server-cache"
import type { Address } from "@/lib/types"

export async function getUserAddresses(userId: string): Promise<Address[]> {
  const rows = await withShop(db => db.addresses.findMany({
    where: { user_id: userId },
    orderBy: [{ is_default: "desc" }, { created_at: "desc" }],
    select: { id: true, label: true, name: true, street: true, city: true, state: true,
      zip: true, country: true, phone: true, is_default: true },
  }))
  return rows.map(({ is_default, ...address }) => ({ ...address, isDefault: is_default }))
}

function fields(a: Omit<Address, "id">) {
  return { label: a.label, name: a.name, street: a.street, city: a.city,
    state: a.state, zip: a.zip, country: a.country, phone: a.phone, is_default: a.isDefault }
}

export async function addUserAddress(userId: string, address: Omit<Address, "id">) {
  await withShop(db => db.$transaction(async tx => {
    if (address.isDefault) {
      await tx.addresses.updateMany({ where: { user_id: userId }, data: { is_default: false } })
    }
    await tx.addresses.create({ data: { ...fields(address), user_id: userId } })
  }))
  await invalidateServerCache(`user-profile:${userId}`)
}

export async function updateUserAddress(userId: string, address: Address) {
  await withShop(db => db.$transaction(async tx => {
    const updated = await tx.addresses.updateMany({
      where: { id: address.id, user_id: userId }, data: { ...fields(address), updated_at: new Date() },
    })
    if (updated.count && address.isDefault) {
      await tx.addresses.updateMany({
        where: { user_id: userId, id: { not: address.id } }, data: { is_default: false },
      })
    }
  }))
  await invalidateServerCache(`user-profile:${userId}`)
}

export async function deleteUserAddress(userId: string, addressId: string) {
  await withShop(db => db.addresses.deleteMany({ where: { id: addressId, user_id: userId } }))
  await invalidateServerCache(`user-profile:${userId}`)
}
