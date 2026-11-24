import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Admin ENP Notarial Books must only list ENPs (approved commission certificate),
 * not course-only Lawyers.
 */
describe("admin ENP notarial books scope", () => {
	const source = readFileSync(join(__dirname, "registry.service.ts"), "utf8")

	function methodBody(name: string): string {
		const start = source.indexOf(`async ${name}(`)
		expect(start).toBeGreaterThan(-1)
		const next = source.indexOf("\n\tasync ", start + 1)
		return source.slice(start, next === -1 ? undefined : next)
	}

	it("ENP book list filters to approved commissions", () => {
		const body = methodBody("listAdminEnpNotarialBooks")
		expect(body).toContain("buildApprovedEnpFilter()")
		expect(body).toContain("isNull(users.deletedAt)")
	})

	it("monthly book submissions only include approved ENPs", () => {
		const body = methodBody("listAdminMonthlyBookSubmissions")
		expect(body).toContain("buildApprovedEnpFilter()")
		expect(body).toContain("isNull(users.deletedAt)")
	})
})
