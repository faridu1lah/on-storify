import { redirect } from "next/navigation"
import { EmployeesScreen } from "@/components/admin/employees-screen"
import { getSessionUser } from "@/lib/auth"
import { getAdminEmployees } from "@/lib/services/users.service"

export const dynamic = "force-dynamic"

export default async function EmployeesPage() {
  const user = await getSessionUser()
  if (user?.role !== "admin") redirect("/admin")
  return <EmployeesScreen initialEmployees={await getAdminEmployees()} currentUserId={user.id} />
}
