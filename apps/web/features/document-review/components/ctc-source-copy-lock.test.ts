import { describe, expect, it } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { clientCanReplaceReviewFiles } from "./replace-review-file-button"
import { canUploadReviewFileVersion } from "./upload-review-file-version-button"

const ctc = { stage: "received", referenceNo: "CTC-1" } as unknown as NonNullable<
	DocumentReviewRequest["ctc"]
>

describe("RON-150: the CTC copy can't be changed from the web", () => {
	it("never offers new versions on a CTC, for the client or the ENP", () => {
		expect(canUploadReviewFileVersion({ status: "approved", ctc }, "client")).toBe(false)
		expect(canUploadReviewFileVersion({ status: "approved", ctc }, "assigned-enp")).toBe(false)
	})

	it("never offers replace on a CTC", () => {
		expect(clientCanReplaceReviewFiles({ status: "pending", ctc }, false)).toBe(false)
	})

	it("keeps today's behavior for a normal review", () => {
		expect(canUploadReviewFileVersion({ status: "approved", ctc: null }, "client")).toBe(true)
		expect(clientCanReplaceReviewFiles({ status: "pending" }, false)).toBe(true)
	})
})
