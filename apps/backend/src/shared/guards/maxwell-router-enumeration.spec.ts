import { readdirSync, readFileSync, statSync } from "node:fs"
import { join, relative } from "node:path"

/**
 * T-008 AC-03 / RB3: every RoleGuard handler that admits the Operations Admin role (internal
 * value `maxwell`) must be on the plan §3.1 allow-list. A new grant anywhere fails this test.
 * Handler `@Roles` override class `@Roles` (RoleGuard uses `getAllAndOverride`).
 */
const ALLOWED = new Set([
	// Users & Roles
	"admin/admin.controller.ts#listUsers",
	"admin/admin.controller.ts#updateUserRole",
	"admin/admin.controller.ts#listUserAudits",
	// Commission Certificates (T-007 + T-008)
	"admin/admin.controller.ts#listEnpCommissionCertificates",
	"admin/admin.controller.ts#approveEnpCommissionCertificate",
	"admin/admin.controller.ts#rejectEnpCommissionCertificate",
	"admin/admin.controller.ts#revokeEnpCommissionCertificate",
	"admin/admin.controller.ts#verifyNpnCommission",
	"files/files.controller.ts#adminUploadEnpCommissionCertificate",
	// Post-paid (no void, limits, reload, lift suspension or export)
	"postpaid/postpaid.controller.ts#adminListPostpaidStatements",
	"postpaid/postpaid.controller.ts#adminListEnpPostpaidPeriods",
	"postpaid/postpaid.controller.ts#adminListEnpPostpaidUsage",
	"postpaid/postpaid.controller.ts#adminMarkPostpaidStatementPaid",
	"postpaid/postpaid.controller.ts#adminListPostpaidWaiveRequests",
	"postpaid/postpaid.controller.ts#adminGetPostpaidWaiveRequestDetail",
	"postpaid/postpaid.controller.ts#adminApprovePostpaidWaiveRequest",
	"postpaid/postpaid.controller.ts#adminRejectPostpaidWaiveRequest",
	// Professionals (plan §5)
	"admin/admin-professionals.controller.ts#listProfessionals",
	"admin/admin-professionals.controller.ts#getProfessional",
	"admin/admin-professionals.controller.ts#getProfessionalDocumentAccess",
])

const MODULES_DIR = join(__dirname, "../../modules/v1")

function controllerFiles(dir: string): string[] {
	return readdirSync(dir).flatMap(name => {
		const path = join(dir, name)
		if (statSync(path).isDirectory()) return controllerFiles(path)
		return name.endsWith(".controller.ts") ? [path] : []
	})
}

function rolesOf(decorator: string): string[] {
	return [...decorator.matchAll(/"([a-z_]+)"/g)].map(m => m[1]!)
}

/** `file#method` for every handler whose effective `@Roles` include maxwell. */
function maxwellGrants(): { grants: string[]; handlers: number } {
	const grants: string[] = []
	let handlers = 0
	for (const file of controllerFiles(MODULES_DIR)) {
		const source = readFileSync(file, "utf8")
		const rel = relative(MODULES_DIR, file).split("\\").join("/")
		const classMatch = source.match(/@Roles\(([^)]*)\)\s*(?:@\w+\([^)]*\)\s*)*export class/)
		const classRoles = classMatch ? rolesOf(classMatch[1]!) : []
		// Each handler: a run of decorators followed by `async name(`.
		const handlerRe = /((?:\t@[A-Za-z]+\((?:[^()]|\([^()]*\))*\)\n)+)\t(?:async )?(\w+)\(/g
		for (const m of source.matchAll(handlerRe)) {
			const decorators = m[1]!
			if (!/@(Implement|Get|Post|Put|Patch|Delete)\(/.test(decorators)) continue
			handlers += 1
			const own = decorators.match(/@Roles\(([^)]*)\)/)
			const roles = own ? rolesOf(own[1]!) : classRoles
			if (roles.includes("maxwell")) grants.push(`${rel}#${m[2]}`)
		}
	}
	return { grants: grants.sort(), handlers }
}

describe("Operations Admin router enumeration (T-008 AC-03)", () => {
	it("admits the internal role only on the §3.1 allow-list", () => {
		const { grants, handlers } = maxwellGrants()
		expect(handlers).toBeGreaterThan(300)
		expect(grants.filter(g => !ALLOWED.has(g))).toEqual([])
	})

	it("keeps every allow-listed operation granted (nothing silently dropped)", () => {
		const { grants } = maxwellGrants()
		const granted = new Set(grants)
		const missing = [...ALLOWED].filter(g => !granted.has(g))
		// Professionals procedures land in their own commit; everything else must be present.
		expect(missing.filter(g => !g.startsWith("admin/admin-professionals."))).toEqual([])
	})

	it("never grants it at class level", () => {
		for (const file of controllerFiles(MODULES_DIR)) {
			const source = readFileSync(file, "utf8")
			const classMatch = source.match(/@Roles\(([^)]*)\)\s*(?:@\w+\([^)]*\)\s*)*export class/)
			expect(classMatch ? rolesOf(classMatch[1]!) : []).not.toContain("maxwell")
		}
	})
})
