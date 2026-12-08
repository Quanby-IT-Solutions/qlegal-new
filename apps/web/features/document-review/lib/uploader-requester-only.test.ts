import { describe, expect, it } from "vitest"

import { uploaderRequesterOnlyScope } from "./uploader-requester-only"

const tagged = { clientSigningDetails: { parties: [{ requesterOnly: true }, {}] } }
const signing = { clientSigningDetails: { parties: [{}, {}] } }

describe("uploaderRequesterOnlyScope", () => {
	it("is all when every active document tags the uploader", () => {
		expect(uploaderRequesterOnlyScope([tagged, tagged])).toBe("all")
	})

	it("is some for a mixed appointment", () => {
		expect(uploaderRequesterOnlyScope([tagged, signing, signing])).toBe("some")
	})

	it("is none when no document tags the uploader", () => {
		expect(uploaderRequesterOnlyScope([signing])).toBe("none")
		expect(uploaderRequesterOnlyScope([])).toBe("none")
		expect(uploaderRequesterOnlyScope(undefined)).toBe("none")
	})

	it("ignores removed documents", () => {
		expect(uploaderRequesterOnlyScope([tagged, { ...signing, removedAt: "2026-12-08" }])).toBe(
			"all"
		)
		expect(
			uploaderRequesterOnlyScope([tagged, { ...signing, removedReason: "Duplicate" }])
		).toBe("all")
	})

	it("treats a document without signing details as signed by the uploader", () => {
		expect(uploaderRequesterOnlyScope([tagged, { clientSigningDetails: null }])).toBe("some")
	})
})
