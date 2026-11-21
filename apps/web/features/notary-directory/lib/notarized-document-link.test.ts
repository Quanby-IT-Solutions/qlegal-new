import { describe, expect, it } from "vitest"

import {
	NOTARIZED_DOCUMENT_LINK_LABEL,
	NOTARIZED_DOCUMENT_UNAVAILABLE_COPY,
	guestInviteeCanOpenNotarizedDocument,
	notarizedDocumentLinkState,
	shouldReplaceOriginalDocumentRows,
} from "./notarized-document-link"

const completedClient = {
	viewerIsClient: true,
	viewerIsGuestInvitee: false,
	appointmentPurpose: "notarization",
	clientStatus: "completed" as const,
}

describe("shouldReplaceOriginalDocumentRows", () => {
	it("replaces the original row only for a client's completed notarization", () => {
		expect(shouldReplaceOriginalDocumentRows(completedClient)).toBe(true)
	})

	it("replaces the original row for a completed invited principal", () => {
		expect(
			shouldReplaceOriginalDocumentRows({
				...completedClient,
				viewerIsGuestInvitee: true,
				viewerInviteRole: "principal",
			})
		).toBe(true)
	})

	it("gives an invited witness no notarized link, even after the document is complete", () => {
		expect(
			guestInviteeCanOpenNotarizedDocument({
				viewerIsGuestInvitee: true,
				viewerInviteRole: "witness",
			})
		).toBe(false)
		expect(
			shouldReplaceOriginalDocumentRows({
				...completedClient,
				viewerIsGuestInvitee: true,
				viewerInviteRole: "witness",
			})
		).toBe(false)
	})

	it.each([
		["scheduled", { clientStatus: "scheduled" as const }],
		["in session", { clientStatus: "in_session" as const }],
		["incomplete", { clientStatus: "incomplete" as const }],
		["cancelled", { clientStatus: "cancelled" as const }],
		["pending", { clientStatus: "pending" as const }],
		["quote sent", { clientStatus: "quote_sent" as const }],
		["consultation", { appointmentPurpose: "consultation" }],
		["invited witness", { viewerIsGuestInvitee: true, viewerInviteRole: "witness" as const }],
		["ENP or other viewer", { viewerIsClient: false }],
	])("keeps the original documents for %s", (_label, overrides) => {
		expect(shouldReplaceOriginalDocumentRows({ ...completedClient, ...overrides })).toBe(false)
	})
})

describe("notarizedDocumentLinkState", () => {
	it("links one completed booking to the Notarized card for that appointment", () => {
		expect(
			notarizedDocumentLinkState({
				replaceOriginals: true,
				appointmentId: "apt-1",
				signedDocuments: [
					{ appointmentId: "apt-1" },
					{ appointmentId: "apt-1" },
					{ appointmentId: "apt-2" },
				],
			})
		).toEqual({
			kind: "ready",
			href: "/notarized?appointmentId=apt-1",
		})
		expect(NOTARIZED_DOCUMENT_LINK_LABEL).toBe("View notarized document")
	})

	it("stays neutral when the signed list is unresolved", () => {
		const state = notarizedDocumentLinkState({
			replaceOriginals: true,
			appointmentId: "apt-1",
			signedDocuments: undefined,
		})
		expect(state).toEqual({ kind: "unavailable" })
		expect(NOTARIZED_DOCUMENT_UNAVAILABLE_COPY).not.toMatch(/is ready/i)
		expect(NOTARIZED_DOCUMENT_UNAVAILABLE_COPY).toMatch(/isn't available yet/i)
	})

	it("stays neutral when this appointment has no signed document", () => {
		expect(
			notarizedDocumentLinkState({
				replaceOriginals: true,
				appointmentId: "apt-1",
				signedDocuments: [{ appointmentId: "apt-2" }],
			})
		).toEqual({ kind: "unavailable" })
	})

	it("leaves other bookings on the original document rows", () => {
		expect(
			notarizedDocumentLinkState({
				replaceOriginals: false,
				appointmentId: "apt-1",
				signedDocuments: [{ appointmentId: "apt-1" }],
			})
		).toEqual({ kind: "originals" })
	})
})
