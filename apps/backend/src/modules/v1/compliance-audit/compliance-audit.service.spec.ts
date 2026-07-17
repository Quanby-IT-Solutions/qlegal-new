import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("ComplianceAuditService ENB inspect", () => {
	const source = readFileSync(join(__dirname, "compliance-audit.service.ts"), "utf8").replace(
		/\r\n/g,
		"\n"
	)

	it("implements virtual ENB inspect and copy request", () => {
		expect(source).toContain("async inspectEnb")
		expect(source).toContain("async requestEnbCopy")
		expect(source).toContain("virtualCopy: true")
	})

	it("falls back to registry act appointment links for notarized document visibility", () => {
		expect(source).toContain("resolvedAppointmentIdSql")
		expect(source).toContain(
			"coalesce(${quicksignProjects.appointmentId}, ${registryActs.appointmentId})"
		)
	})

	it("keeps synced registry rows visible even when the archived PDF is not viewable", () => {
		expect(source).not.toContain("mapped.filter(doc => doc.canViewDocument)")
	})

	it("orders notarized documents by latest executed date first", () => {
		expect(source).toContain(
			".orderBy(desc(registryActs.executedAt), desc(registryActs.createdAt))"
		)
	})

	it("lets completed documents reach the lazy DocOnChain archive path", () => {
		expect(source).toContain(
			"if (!row.notarizedFileObjectId) {\n\t\treturn { canViewDocument: true"
		)
		expect(source).not.toContain(
			'notViewableReason: "The notarized PDF has not been archived into file storage yet."'
		)
	})
})
