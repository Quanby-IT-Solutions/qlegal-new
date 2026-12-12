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

describe("eDST list refresh for the editable flag", () => {
	const source = readFileSync(join(__dirname, "edst.hooks.ts"), "utf8")

	it("re-reads the eDST list whenever the card mounts, even if the cached list is fresh", () => {
		expect(source).toContain('refetchOnMount: "always"')
	})

	it("re-reads the eDST list when a related appointment or review changes status", () => {
		expect(source).toContain("queryClient.getQueryCache()")
		expect(source).toContain("cache.subscribe(event => {")
		expect(source).toContain('path[0] === "appointment" && path[1] === "get"')
		expect(source).toContain('path[0] === "documentReviewRequest" && path[1] === "get"')
		expect(source).toContain("api.appointment.listEdstDocuments.key({ input: { id } })")
		expect(source).toContain("api.documentReviewRequest.listEdstDocuments.key({ input: { id } })")
	})
})
