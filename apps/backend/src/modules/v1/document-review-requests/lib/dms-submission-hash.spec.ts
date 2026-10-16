import { dmsSubmissionHash } from "./dms-submission-hash"

describe("DMS submission identity", () => {
	it("accepts a replay whose JSON property order changed", () => {
		expect(dmsSubmissionHash({ title: "Lease", files: [{ id: "one", name: "A" }] })).toBe(
			dmsSubmissionHash({ files: [{ name: "A", id: "one" }], title: "Lease" })
		)
	})
	it("distinguishes different uploads and metadata", () => {
		expect(dmsSubmissionHash({ files: ["one"] })).not.toBe(dmsSubmissionHash({ files: ["two"] }))
		expect(dmsSubmissionHash({ note: "A" })).not.toBe(dmsSubmissionHash({ note: "B" }))
		expect(
			dmsSubmissionHash({ documents: [{ dmsMetadata: { notarialAct: "Jurat" } }] })
		).not.toBe(
			dmsSubmissionHash({ documents: [{ dmsMetadata: { notarialAct: "Acknowledgment" } }] })
		)
	})
})
