import type { Route } from "next"
import { redirect } from "next/navigation"

/** Legacy path — admin Audit Trails now lives under `/admin`. */
export default function LegacyAuditTrailsRedirect() {
	redirect("/admin/audit-trails" as Route)
}
