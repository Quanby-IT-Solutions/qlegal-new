import { describe, expect, it } from "vitest"

import {
	REPLACEMENT_CHANGES_SESSION_SIGNERS,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE,
	REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP,
	replacementChangesSessionSignersMessage,
} from "@repo/contracts"

import {
	isReplacementChangesSessionSignersError,
	replacementChangesSessionSignersToastMessage,
} from "./replacement-changes-session-signers"

describe("replacementChangesSessionSignersMessage", () => {
	it("keeps the client wording unchanged", () => {
		expect(replacementChangesSessionSignersMessage("client")).toBe(
			REPLACEMENT_CHANGES_SESSION_SIGNERS
		)
		expect(replacementChangesSessionSignersMessage("client")).toContain("Ask your notary")
	})

	it("tells the assigned ENP to update the quote first", () => {
		expect(replacementChangesSessionSignersMessage("assigned-enp")).toBe(
			REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP
		)
		expect(replacementChangesSessionSignersMessage("assigned-enp")).not.toContain("Ask your notary")
	})
})

describe("isReplacementChangesSessionSignersError", () => {
	it("recognizes the stable code on an oRPC error", () => {
		expect(
			isReplacementChangesSessionSignersError({
				code: "BAD_REQUEST",
				message: REPLACEMENT_CHANGES_SESSION_SIGNERS,
				data: { code: REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE },
			})
		).toBe(true)
	})

	it("recognizes the client message when the code is missing", () => {
		expect(
			isReplacementChangesSessionSignersError(new Error(REPLACEMENT_CHANGES_SESSION_SIGNERS))
		).toBe(true)
	})

	it("ignores unrelated failures", () => {
		expect(isReplacementChangesSessionSignersError(new Error("Could not replace document"))).toBe(
			false
		)
	})
})

describe("replacementChangesSessionSignersToastMessage", () => {
	it("maps the server client message to ENP copy for the assigned notary", () => {
		expect(
			replacementChangesSessionSignersToastMessage(
				new Error(REPLACEMENT_CHANGES_SESSION_SIGNERS),
				"assigned-enp",
				"Could not replace document"
			)
		).toBe(REPLACEMENT_CHANGES_SESSION_SIGNERS_ENP)
	})

	it("keeps the client copy for a client viewer", () => {
		expect(
			replacementChangesSessionSignersToastMessage(
				{ data: { code: REPLACEMENT_CHANGES_SESSION_SIGNERS_CODE } },
				"client",
				"Could not replace document"
			)
		).toBe(REPLACEMENT_CHANGES_SESSION_SIGNERS)
	})

	it("uses the fallback for other errors", () => {
		expect(
			replacementChangesSessionSignersToastMessage(
				{ code: 500 },
				"assigned-enp",
				"Could not replace document"
			)
		).toBe("Could not replace document")
	})
})
