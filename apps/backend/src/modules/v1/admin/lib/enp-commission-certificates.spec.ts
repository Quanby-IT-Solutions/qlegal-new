import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * The admin commission-certificate surface survives a merge.
 *
 * `admin.service.ts` is large enough that `notario-mobile` and the schema branch conflicted
 * across the whole class body, and git could not align the two sides. Resolving it meant
 * taking the branch with the newer firm/sub-org helpers and re-porting these three methods
 * by hand — the controller `@Implement()`s all three, so losing them is a build break, but
 * nothing asserted the delegation or the audit trail. These tests are that assertion.
 */
describe("ENP commission certificate admin wiring", () => {
	const dir = join(__dirname, "..")
	const service = readFileSync(join(dir, "admin.service.ts"), "utf8")
	const controller = readFileSync(join(dir, "admin.controller.ts"), "utf8")

	it("imports the three lib functions the service delegates to", () => {
		expect(service).toMatch(
			/import \{[\s\S]*?approveEnpCommissionCertificate,[\s\S]*?listEnpCommissionCertificates,[\s\S]*?rejectEnpCommissionCertificate,[\s\S]*?\} from "\.\/lib\/enp-commission-certificates"/
		)
	})

	it("exposes a service method per controller route", () => {
		for (const name of [
			"listEnpCommissionCertificates",
			"approveEnpCommissionCertificate",
			"rejectEnpCommissionCertificate",
		]) {
			expect(controller).toContain(`this.service.${name}(`)
			// The method itself, not merely the imported function of the same name.
			expect(service).toMatch(new RegExp(`\\n\\t(?:async )?${name}\\(`))
		}
	})

	it("lists without an audit row, because reading is not an admin action", () => {
		expect(service).toMatch(
			/\n\tlistEnpCommissionCertificates\(status: [^)]*\) \{\n\t\treturn listEnpCommissionCertificates\(status\)\n\t\}/
		)
	})

	it("records who approved a certificate, against the ENP profile", () => {
		expect(service).toMatch(
			/async approveEnpCommissionCertificate\(userId: string, actorUserId: string\) \{\n\t\tconst result = await approveEnpCommissionCertificate\(userId, actorUserId\)\n\t\tawait this\.insertAudit\(\n\t\t\tactorUserId,\n\t\t\t"admin_enp_commission_certificate_approved",\n\t\t\t"enp_profiles",\n\t\t\tuserId,/
		)
	})

	it("records the rejection reason alongside who rejected it", () => {
		expect(service).toMatch(
			/async rejectEnpCommissionCertificate\(userId: string, reason: string, actorUserId: string\) \{\n\t\tconst result = await rejectEnpCommissionCertificate\(userId, reason, actorUserId\)\n\t\tawait this\.insertAudit\(\n\t\t\tactorUserId,\n\t\t\t"admin_enp_commission_certificate_rejected",\n\t\t\t"enp_profiles",\n\t\t\tuserId,\n\t\t\t\{ fileObjectId: result\.fileObjectId, reason, actorId: actorUserId \}/
		)
	})

	it("keeps the firm-scope helpers the resolution was taken for", () => {
		// Proof the conflict was resolved onto the newer schema side rather than mobile's
		// older `eq(enpProfiles.subOrgId, ...)` shape.
		expect(service).toContain('from "@/modules/v1/sub-orgs/lib/firm-scope"')
		expect(service).toMatch(/enpInFirm\(/)
		expect(service).not.toMatch(/filters\.push\(eq\(enpProfiles\.subOrgId, input\.subOrgId\)\)/)
	})
})
