import { readFileSync } from "node:fs"
import { join } from "node:path"

const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

describe("Review response: on-behalf marker and acting ENP quote payment setup", () => {
	it("marks secretary uploads from the secretary activity log and ENP uploads from initiatedBy", () => {
		expect(source).toContain("secretary.createDocumentReview")
		expect(source).toContain(
			'row.initiatedBy === "enp" || secretaryUploadedIds.has(row.id)'
		)
	})

	it("returns the assigned ENP's saved direct-payment details and PayMongo link only to the ENP or a secretary who may act for them", () => {
		const start = source.indexOf("const quoteSetupByEnpId")
		const block = source.slice(start, start + 1600)
		expect(block).toContain("enpId === viewerUserId")
		expect(block).toContain("secretaryCanActForEnp(viewerUserId, enpId)")
		expect(block).toContain("enpProfiles.externalPaymentDetails")
		expect(block).toContain("this.quotePaymongo.isEnpPaymongoLinked(enpId)")
	})

	it("saves quote direct-payment details on the assigned ENP, never the secretary", () => {
		const saves = source.match(/quoteExternalPayment\.saveEnpDetails\(\s*([^,]+),/g) ?? []
		expect(saves.length).toBeGreaterThan(0)
		for (const call of saves) {
			expect(call).not.toContain("ctx.userId")
		}
	})
})
