"use client"

import { useEffect, useState } from "react"
import { toast } from "sonner"
import { KeyRound, Pencil, Trash2 } from "lucide-react"
import { ADMIN_SECTIONS, type EmployeeScope } from "@/lib/permissions"
import type { AdminEmployee } from "@/lib/services/users.service"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { useTranslations } from "next-intl"

type Form = { id?: string; name: string; email: string; role: "employee" | "admin"; scopes: EmployeeScope[] }
const emptyForm: Form = { name: "", email: "", role: "employee", scopes: [] }

export function EmployeesScreen({ initialEmployees, currentUserId }: { initialEmployees: AdminEmployee[]; currentUserId: string }) {
  const ta = useTranslations("admin")
  const [employees, setEmployees] = useState(initialEmployees)
  const [form, setForm] = useState<Form>(emptyForm)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    function handleCreate(event: Event) {
      if ((event as CustomEvent<string>).detail === "employees") {
        setForm(emptyForm)
        setOpen(true)
      }
    }
    window.addEventListener("admin:create", handleCreate)
    return () => window.removeEventListener("admin:create", handleCreate)
  }, [])

  function edit(employee: AdminEmployee) {
    setForm({ id: employee.id, name: employee.name, email: employee.email, role: employee.role, scopes: employee.scopes })
    setOpen(true)
  }

  function toggle(scope: EmployeeScope, enabled: boolean) {
    setForm((value) => ({ ...value, scopes: enabled ? [...new Set([...value.scopes, scope])] : value.scopes.filter((item) => item !== scope) }))
  }

  async function refresh() {
    const response = await fetch("/api/admin/employees", { cache: "no-store" })
    if (response.ok) setEmployees((await response.json()).employees)
  }

  async function save(event: React.FormEvent) {
    event.preventDefault(); setSaving(true)
    const editing = Boolean(form.id)
    const response = await fetch("/api/admin/employees", {
      method: form.id ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    })
    const data = await response.json().catch(() => ({}))
    setSaving(false)
    if (!response.ok) return toast.error(data.error || "Could not save employee")
    await refresh(); setOpen(false); setForm(emptyForm); toast.success(editing ? "Employee saved" : "Invitation sent")
  }

  async function remove(employee: AdminEmployee) {
    if (!window.confirm(`${ta("delete")} ${employee.name}?`)) return
    const response = await fetch("/api/admin/employees", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: employee.id }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(data.error || ta("couldNotDeleteUser"))
    setEmployees((items) => items.filter((item) => item.id !== employee.id)); toast.success(ta("userDeleted"))
  }

  async function sendPasswordReset(employee: AdminEmployee) {
    const response = await fetch("/api/admin/employees/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: employee.id }),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return toast.error(data.error || ta("couldNotSendPasswordResetLink"))
    toast.success(ta("passwordResetLinkSent"))
  }

  return <div className="-m-4 space-y-3 p-3 sm:-m-6 sm:p-4 lg:-m-8 lg:p-5">
    <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-sm"><thead><tr className="border-b text-left"><th className="px-4 py-3">{ta("name")}</th><th className="px-4 py-3">{ta("email")}</th><th className="px-4 py-3">{ta("role")}</th><th className="px-4 py-3">{ta("permissions")}</th><th className="px-4 py-3 text-right">{ta("actions")}</th></tr></thead>
        <tbody>{employees.map((employee) => <tr key={employee.id} className="border-b last:border-0"><td className="px-4 py-3 font-medium">{employee.name}{employee.id === currentUserId ? <span className="ml-2 text-xs text-muted-foreground">({ta("you")})</span> : null}</td><td className="px-4 py-3">{employee.email}</td><td className="px-4 py-3"><span className="rounded-full bg-muted px-2 py-1 text-xs">{ta(employee.role === "admin" ? "administrator" : "employee")}</span></td><td className="px-4 py-3 text-muted-foreground">{employee.role === "admin" ? ta("fullAccess") : `${employee.scopes.length} ${ta("scopes")}`}</td><td className="px-4 py-3"><div className="flex justify-end gap-2"><Button variant="outline" size="icon-sm" onClick={() => void sendPasswordReset(employee)} aria-label={ta("sendPasswordResetLink")} title={ta("sendPasswordResetLink")}><KeyRound className="h-4 w-4" /></Button><Button variant="outline" size="icon-sm" onClick={() => edit(employee)} aria-label={ta("editUser")}><Pencil className="h-4 w-4" /></Button>{employee.id !== currentUserId && <Button variant="outline" size="icon-sm" onClick={() => void remove(employee)} aria-label={ta("deleteUser")}><Trash2 className="h-4 w-4" /></Button>}</div></td></tr>)}</tbody>
      </table>
      {!employees.length && <p className="p-8 text-center text-sm text-muted-foreground">{ta("noEmployeesYet")}</p>}
    </div>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] gap-0 overflow-hidden p-0 sm:max-w-2xl"><form onSubmit={save} className="flex min-h-0 max-h-[90vh] flex-col">
      <DialogHeader className="shrink-0 border-b px-6 py-5 pr-14"><DialogTitle>{ta(form.id ? "editUser" : "addUser")}</DialogTitle></DialogHeader>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
        <div className="grid gap-3 sm:grid-cols-2"><Input required placeholder={ta("name")} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><Input required type="email" placeholder={ta("email")} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /><label className="space-y-1 sm:col-span-2"><span className="text-sm font-medium">{ta("role")}</span><select className="h-10 w-full rounded-md border bg-background px-3 text-sm" disabled={form.id === currentUserId} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Form["role"] })}><option value="employee">{ta("employee")}</option><option value="admin">{ta("administrator")}</option></select></label></div>
        {form.role === "employee" && <div className="space-y-2"><p className="text-sm font-medium">{ta("permissions")}</p>{ADMIN_SECTIONS.map((section) => <div key={section.key} className="grid grid-cols-[1fr_auto_auto] items-center gap-5 rounded-lg border px-3 py-2"><span className="text-sm">{ta(section.label)}</span><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.scopes.includes(section.read)} onChange={(e) => toggle(section.read, e.target.checked)} /> {ta("view")}</label>{section.write ? <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.scopes.includes(section.write)} onChange={(e) => { toggle(section.write, e.target.checked); if (e.target.checked) toggle(section.read, true) }} /> {ta("manage")}</label> : <span />}</div>)}</div>}
      </div>
      <DialogFooter className="shrink-0 border-t bg-background px-6 py-4"><Button type="button" variant="outline" onClick={() => setOpen(false)}>{ta("cancel")}</Button><Button disabled={saving}>{saving ? ta("saving") : ta("save")}</Button></DialogFooter>
    </form></DialogContent></Dialog>
  </div>
}
