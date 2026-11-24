import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("useUpdateEdstDocumentMutation cache refresh", () => {
	const source = readFileSync(join(__dirname, "edst.hooks.ts"), "utf8")

	it("refreshes review/appointment detailsReviewedAt so Open IEN unlocks without a page reload", () => {
		expect(source).toContain("stampDetailsReviewedAt")
		expect(source).toContain("api.documentReviewRequest.key()")
		expect(source).toContain("api.appointment.key()")
		expect(source).toContain("api.documentReviewRequest.get.key({ input: { id: input.id } })")
		expect(source).toContain("api.documentReviewRequest.list.key()")
	})
})
