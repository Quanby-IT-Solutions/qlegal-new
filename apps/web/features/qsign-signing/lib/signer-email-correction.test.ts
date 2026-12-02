import { describe, expect, it } from "vitest"

import {
	canCorrectSignerEmail,
	isPlausibleEmail,
	SIGNER_EMAIL_CORRECTION_BLOCK_REASON,
	SIGNER_EMAIL_CORRECTION_CONSEQUENCES,
	signerEmailCorrectionBlock,
	type RosterSigner,
	type SignerEmailCorrectionContext,
} from "./signer-email-correction"

function signer(overrides: Partial<RosterSigner> = {}): RosterSigner {
	return {
		userId: "user-ada",
		email: "principal1@example.com",
		displayName: "Ada Lovelace",
		sequence: 1,
		role: "principal",
		signedAt: null,
		status: "current",
		quicksignSignerId: "slot-1",
		...overrides,
	} as RosterSigner
}

function context(overrides: Partial<SignerEmailCorrectionContext> = {}): SignerEmailCorrectionContext {
	return {
		canCorrect: true,
		quicksignProjectId: "project-1",
		notarizationStatus: "pending_signatures",
		...overrides,
	}
}

describe("signerEmailCorrectionBlock (QUA-716)", () => {
	it("offers the correction for an unsigned principal or witness", () => {
		expect(signerEmailCorrectionBlock(signer(), context())).toBeNull()
		expect(signerEmailCorrectionBlock(signer({ role: "witness" }), context())).toBeNull()
		expect(canCorrectSignerEmail(signer(), context())).toBe(true)
	})

	it("never offers it for the notary's own slot", () => {
		expect(signerEmailCorrectionBlock(signer({ role: "notary" }), context())).toBe("notary")
	})

	it("refuses a signer who has already signed, by status or by timestamp", () => {
		expect(signerEmailCorrectionBlock(signer({ status: "signed" }), context())).toBe("signed")
		expect(
			signerEmailCorrectionBlock(signer({ signedAt: "2026-11-17T06:00:00.000Z" }), context())
		).toBe("signed")
	})

	it("refuses once the session has closed", () => {
		for (const status of ["completed", "expired", "cancelled", "draft"] as const) {
			expect(signerEmailCorrectionBlock(signer(), context({ notarizationStatus: status }))).toBe(
				"session-closed"
			)
		}
		expect(
			signerEmailCorrectionBlock(signer(), context({ notarizationStatus: "partially_signed" }))
		).toBeNull()
	})

	it("treats an unknown status as open, because the server still guards it", () => {
		expect(signerEmailCorrectionBlock(signer(), context({ notarizationStatus: null }))).toBeNull()
	})

	it("refuses when the caller may not act, before anything else leaks", () => {
		// A signer looking at the roster learns nothing about the session's state.
		const blocked = signerEmailCorrectionBlock(
			signer({ status: "signed" }),
			context({ canCorrect: false, notarizationStatus: "completed" })
		)
		expect(blocked).toBe("not-permitted")
	})

	it("refuses a row with no in-house signing slot", () => {
		expect(signerEmailCorrectionBlock(signer({ quicksignSignerId: null }), context())).toBe(
			"no-slot"
		)
		expect(signerEmailCorrectionBlock(signer(), context({ quicksignProjectId: null }))).toBe(
			"no-slot"
		)
	})

	it("has a short reason for every block", () => {
		for (const block of [
			"no-slot",
			"notary",
			"signed",
			"session-closed",
			"not-permitted",
		] as const) {
			expect(SIGNER_EMAIL_CORRECTION_BLOCK_REASON[block]).toEqual(expect.any(String))
			expect(SIGNER_EMAIL_CORRECTION_BLOCK_REASON[block].length).toBeGreaterThan(0)
		}
	})
})

describe("isPlausibleEmail", () => {
	it("matches the server's shape check", () => {
		expect(isPlausibleEmail("principal@example.com")).toBe(true)
		expect(isPlausibleEmail("  Principal@Example.COM ")).toBe(true)
		expect(isPlausibleEmail("nope")).toBe(false)
		expect(isPlausibleEmail("a@b")).toBe(false)
		expect(isPlausibleEmail("has space@example.com")).toBe(false)
		expect(isPlausibleEmail("")).toBe(false)
	})
})

describe("the confirmation copy", () => {
	it("warns that the old recipient loses access immediately and a new invite goes out", () => {
		const copy = SIGNER_EMAIL_CORRECTION_CONSEQUENCES.join(" ")
		expect(copy).toContain("loses access")
		expect(copy).toContain("immediately")
		expect(copy).toContain("new invitation")
		expect(copy).toContain("kept")
	})
})
