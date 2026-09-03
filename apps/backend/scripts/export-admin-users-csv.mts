/**
 * One-off admin users CSV export with Excel-safe phone formatting.
 *
 * Usage (from apps/backend):
 *   node --import tsx scripts/export-admin-users-csv.mts [output-path]
 */
import { writeFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"

import { config } from "dotenv"
import { Pool } from "pg"

const __dirname = fileURLToPath(new URL(".", import.meta.url))
config({ path: resolve(__dirname, "../.env") })

const EXPORT_EMPTY = "—"
const PHILIPPINE_MOBILE_DIGITS_REGEX = /^(?:0|63)?9\d{9}$/

const ROLE_LABELS = {
	admin: "Admin",
	super_admin: "Super Admin",
	enp: "ENP",
	client: "Client",
	sub_org_admin: "Sub-org admin",
	secretary: "Secretary",
	warehouse: "Warehouse",
} as const

type AppRole = keyof typeof ROLE_LABELS

type UserRow = {
	id: string
	email: string
	name: string
	created_at: Date
	compliance_audit_access: boolean | null
	platform_role: string | null
	enp_phone: string | null
	client_phone: string | null
	enp_identity_status: string | null
	certificate_id: string | null
	sc_commission_status: string | null
	sc_commission_status_admin_override: boolean | null
	has_enp: boolean
	has_client: boolean
}

function normalizePhilippineMobile(value: string): string | null {
	const trimmed = value.trim()
	if (!trimmed) return null
	if (!/^\+?[\d\s\-()]+$/.test(trimmed)) return null
	const digits = trimmed.replace(/\D/g, "")
	if (!PHILIPPINE_MOBILE_DIGITS_REGEX.test(digits)) return null
	if (digits.startsWith("0")) return `+63${digits.slice(1)}`
	if (digits.startsWith("63")) return `+${digits}`
	return `+63${digits}`
}

function formatExportPhone(phone: string | null | undefined): string {
	const trimmed = phone?.trim()
	if (!trimmed) return EXPORT_EMPTY
	return normalizePhilippineMobile(trimmed) ?? trimmed
}

function formatCreatedAt(iso: string | Date): string {
	const d = iso instanceof Date ? iso : new Date(iso)
	if (Number.isNaN(d.getTime())) return String(iso).slice(0, 16)
	const pad = (part: number) => String(part).padStart(2, "0")
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function deriveAppRole(row: UserRow): AppRole {
	const platformRole = row.platform_role ?? "none"
	if (platformRole === "super_admin") return "super_admin"
	if (platformRole === "admin") return "admin"
	if (platformRole === "sub_org_admin") return "sub_org_admin"
	if (platformRole === "secretary") return "secretary"
	if (platformRole === "warehouse") return "warehouse"
	if (row.has_enp) return "enp"
	return "client"
}

function mapIdentityStatus(row: UserRow): string {
	if (!row.has_enp) return "unverified"
	if (row.enp_identity_status === "pending") return "pending"
	if (row.enp_identity_status === "verified") return "verified"
	if (row.enp_identity_status === "failed") return "rejected"
	return "unverified"
}

function mapScStatus(row: UserRow): string {
	if (deriveAppRole(row) !== "enp") return EXPORT_EMPTY
	const status = row.sc_commission_status?.trim() || "Not synced"
	return row.sc_commission_status_admin_override ? `${status} (override)` : status
}

function mapCertificateId(row: UserRow): string {
	if (deriveAppRole(row) !== "enp") return EXPORT_EMPTY
	return row.certificate_id?.trim() || "No certificate ID"
}

function escapeCsvField(value: string): string {
	if (/[",\n\r]/.test(value)) {
		return `"${value.replace(/"/g, '""')}"`
	}
	return value
}

function escapeCsvPhoneField(value: string): string {
	if (value === EXPORT_EMPTY) return escapeCsvField(value)
	return `"${`\t${value.replace(/"/g, '""')}`}"`
}

function toCsvRow(fields: string[]): string {
	return fields
		.map((field, index) => (index === 2 ? escapeCsvPhoneField(field) : escapeCsvField(field)))
		.join(",")
}

const outputPath =
	process.argv[2] ??
	`C:/Users/Christian/Downloads/admin-users-export-${new Date().toISOString().slice(0, 10)}-fixed.csv`

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

try {
	const { rows } = await pool.query<UserRow>(`
		SELECT
			u.id,
			u.email,
			u.name,
			u.created_at,
			u.compliance_audit_access,
			u.platform_role,
			ep.phone_e164 AS enp_phone,
			cp.phone_e164 AS client_phone,
			ep.identity_status AS enp_identity_status,
			ep.certificate_id,
			ep.sc_commission_status,
			ep.sc_commission_status_admin_override,
			(ep.user_id IS NOT NULL) AS has_enp,
			(cp.user_id IS NOT NULL) AS has_client
		FROM users u
		LEFT JOIN enp_profiles ep ON ep.user_id = u.id
		LEFT JOIN client_profiles cp ON cp.user_id = u.id
		WHERE u.deleted_at IS NULL
		ORDER BY u.created_at DESC
	`)

	const headers = [
		"Name",
		"Email",
		"Phone",
		"User ID",
		"Created at",
		"Role",
		"Account",
		"Identity",
		"Audit access",
		"SC status",
		"QLearn certificate",
	]

	const dataRows = rows.map(row => {
		const role = deriveAppRole(row)
		const phone = formatExportPhone(row.enp_phone ?? row.client_phone)
		return toCsvRow([
			row.name,
			row.email,
			phone,
			row.id,
			formatCreatedAt(row.created_at),
			ROLE_LABELS[role],
			"Active",
			mapIdentityStatus(row),
			row.compliance_audit_access ? "Yes" : "No",
			mapScStatus(row),
			mapCertificateId(row),
		])
	})

	const lines = [
		"# Quanby Legal — Users export",
		`# Generated: ${new Date().toISOString()}`,
		"# Filters: Role: All roles · Date: All time · Deactivated: hidden",
		`# Rows: ${rows.length}`,
		headers.join(","),
		...dataRows,
	]

	writeFileSync(outputPath, `\uFEFF${lines.join("\n")}`, "utf8")
	console.log(`Wrote ${rows.length} users to ${outputPath}`)
} finally {
	await pool.end()
}
