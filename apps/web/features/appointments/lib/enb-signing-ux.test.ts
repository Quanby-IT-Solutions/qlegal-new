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

	it("tells the client to sign the ENB before the session can finish", () => {
		expect(clientPendingEnbBannerCopy({ notarizationType: "jurat" })).toEqual({
			title: "ENB signature required",
			body: "Please sign your ENB entry before this session can be completed. Use Sign ENB now.",
			actionLabel: "Sign ENB",
			requestToast: "Please sign your ENB entry.",
		})
		expect(
			clientPendingEnbBannerCopy({
				notarizationType: "acknowledgment",
				documentTitle: "Affidavit of Loss",
			})
		).toEqual({
			title: "ENB signature required",
			body: "Please sign your ENB entry for Affidavit of Loss before this session can be completed. Use Sign ENB now.",
			actionLabel: "Sign ENB",
			requestToast: "Please sign your ENB entry for Affidavit of Loss.",
		})
	})

	it("tells the ENP they cannot end while the client ENB signature is pending", () => {
		expect(enpWaitingForClientEnbMessage({ notarizationType: "jurat" })).toBe(
			"Cannot end session. Waiting for the client to sign their ENB entry."
		)
	})

	it("confirms next steps after the client signs", () => {
		expect(
			clientEnbSignedConfirmation({ notarizationType: "jurat", remainingPendingCount: 0 })
		).toBe("Your ENB entry has been signed.")
		expect(
			clientEnbSignedConfirmation({
				notarizationType: "acknowledgment",
				remainingPendingCount: 0,
				documentTitle: "Deed of Sale",
			})
		).toBe("Your ENB entry for Deed of Sale has been signed.")
		expect(
			clientEnbSignedConfirmation({ notarizationType: "jurat", remainingPendingCount: 2 })
		).toBe("Your ENB entry has been signed. Please sign the remaining ENB entries.")
		expect(
			clientEnbSignedConfirmation({
				notarizationType: "jurat",
				remainingPendingCount: 1,
				documentTitle: "Affidavit",
			})
		).toBe("Your ENB entry for Affidavit has been signed. Please sign the remaining ENB entry.")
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
