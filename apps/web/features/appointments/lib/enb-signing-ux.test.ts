import { describe, expect, it } from "vitest"

import {
	CLIENT_LEAVE_PENDING_ENB_COPY,
	clientEnbSignedConfirmation,
	clientPendingEnbBannerCopy,
	enbActShortName,
	enpWaitingForClientEnbMessage,
	shouldPromptClientForPendingEnb,
	shouldPromptClientLeaveForPendingEnb,
	shouldShowEnpWaitingForClientEnb,
} from "./enb-signing-ux"

describe("enb-signing-ux", () => {
	it("names the act for Jurat and Acknowledgment", () => {
		expect(enbActShortName("jurat")).toBe("Jurat")
		expect(enbActShortName("acknowledgment")).toBe("Acknowledgment")
	})

	it("tells the client to sign before the session can finish", () => {
		expect(clientPendingEnbBannerCopy({ notarizationType: "jurat" })).toEqual({
			title: "Jurat signature required",
			body: "Sign the Jurat (notarial book entry) before this session can be completed. Use Sign Jurat now.",
			actionLabel: "Sign Jurat",
		})
	})

	it("tells the ENP they cannot end while the client Jurat is pending", () => {
		expect(enpWaitingForClientEnbMessage({ notarizationType: "jurat" })).toBe(
			"Cannot end session. Waiting for the Client to sign the Jurat."
		)
	})

	it("confirms next steps after the client signs", () => {
		expect(
			clientEnbSignedConfirmation({ notarizationType: "jurat", remainingPendingCount: 0 })
		).toBe(
			"Jurat signed. The notary can finish and end the session once everything else is complete."
		)
		expect(
			clientEnbSignedConfirmation({ notarizationType: "jurat", remainingPendingCount: 2 })
		).toBe("Jurat entry signed. Please sign the remaining notarial book entries.")
	})

	it("prompts the client only while pad signatures are pending", () => {
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
			})
		).toBe(true)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 0,
				enbSigningStatus: "active",
			})
		).toBe(false)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: true,
				pendingForMe: 1,
				enbSigningStatus: "active",
			})
		).toBe(false)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: false,
			})
		).toBe(false)
		expect(
			shouldPromptClientForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: true,
			})
		).toBe(true)
	})

	it("intercepts leave only for pre-signed sessions with a pending ENB signature", () => {
		expect(
			shouldPromptClientLeaveForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: true,
			})
		).toBe(true)
		expect(
			shouldPromptClientLeaveForPendingEnb({
				isConsultation: false,
				pendingForMe: 1,
				enbSigningStatus: "active",
				hasPreSignedDocuments: false,
			})
		).toBe(false)
		expect(CLIENT_LEAVE_PENDING_ENB_COPY.signLabel).toBe("Sign ENB")
		expect(CLIENT_LEAVE_PENDING_ENB_COPY.cancelLabel).toBe("Cancel")
	})

	it("shows the ENP waiting banner only for active pending client book signatures", () => {
		expect(
			shouldShowEnpWaitingForClientEnb({
				isEnp: true,
				isConsultation: false,
				endSessionBlockedByEnb: true,
				waitingForSealedPdfPublish: false,
				enbSigningStatus: "active",
				pendingCount: 1,
			})
		).toBe(true)
		expect(
			shouldShowEnpWaitingForClientEnb({
				isEnp: true,
				isConsultation: false,
				endSessionBlockedByEnb: true,
				waitingForSealedPdfPublish: true,
				enbSigningStatus: "active",
				pendingCount: 1,
			})
		).toBe(false)
		expect(
			shouldShowEnpWaitingForClientEnb({
				isEnp: true,
				isConsultation: false,
				endSessionBlockedByEnb: true,
				waitingForSealedPdfPublish: false,
				enbSigningStatus: "active",
				pendingCount: 1,
				hasPreSignedDocuments: false,
			})
		).toBe(false)
	})
})
