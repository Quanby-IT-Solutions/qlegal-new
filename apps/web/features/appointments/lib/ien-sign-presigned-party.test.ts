import { describe, expect, it } from "vitest"

import { ienSignViewerIsPreSignedParty } from "./ien-sign-presigned-party"

describe("ienSignViewerIsPreSignedParty", () => {
	const base = {
		role: "principal" as const,
		signingMode: "pre_signed",
		assignedSigner: undefined,
		isUnassignedPreSignedUploader: false,
	}

	it("is a roster viewer on a pre-signed document", () => {
		expect(
			ienSignViewerIsPreSignedParty({
				...base,
				assignedSigner: { isViewer: true, status: "waiting" },
			})
		).toBe(true)
	})

	it("is the unassigned booking client who uploaded the pre-signed document", () => {
		expect(ienSignViewerIsPreSignedParty({ ...base, isUnassignedPreSignedUploader: true })).toBe(
			true
		)
	})

	it("is a principal already marked signed on upload even without the viewer flag", () => {
		expect(
			ienSignViewerIsPreSignedParty({
				...base,
				assignedSigner: { isViewer: false, status: "signed" },
			})
		).toBe(true)
	})

	it("mixed: the presigned principal only attests, the unsigned principal signs", () => {
		const presigned = ienSignViewerIsPreSignedParty({
			...base,
			assignedSigner: { isViewer: true, status: "signed" },
		})
		const unsigned = ienSignViewerIsPreSignedParty({
			...base,
			assignedSigner: { isViewer: false, status: "current" },
		})
		expect(presigned).toBe(true)
		expect(unsigned).toBe(false)
	})

	it("all presigned: every principal only attests", () => {
		const principals = [
			{ isViewer: true, status: "signed" },
			{ isViewer: false, status: "signed" },
		]
		for (const assignedSigner of principals) {
			expect(ienSignViewerIsPreSignedParty({ ...base, assignedSigner })).toBe(true)
		}
	})

	it("is not a witness who finished signing live on a pre-signed document", () => {
		expect(
			ienSignViewerIsPreSignedParty({
				...base,
				role: "witness",
				assignedSigner: { isViewer: false, status: "signed" },
			})
		).toBe(false)
	})

	it("is never a party on a live (unsigned) document", () => {
		expect(
			ienSignViewerIsPreSignedParty({
				...base,
				signingMode: "live",
				assignedSigner: { isViewer: false, status: "signed" },
			})
		).toBe(false)
	})

	it("is never the ENP", () => {
		expect(
			ienSignViewerIsPreSignedParty({
				...base,
				role: "enp",
				assignedSigner: { isViewer: true, status: "signed" },
			})
		).toBe(false)
	})
})
