import { describe, expect, it } from "vitest"

import type { SignedDocument } from "@repo/contracts"

import {
	NOTARIZED_INVITEE_EMPTY_COPY,
	NOTARIZED_LIST_TABS,
	NOTARIZED_OWNER_EMPTY_COPY,
	defaultNotarizedListTab,
	partitionSignedDocuments,
} from "./notarized-tabs"

function doc(viewerRelation: SignedDocument["viewerRelation"], id: string): SignedDocument {
	return {
		id,
		appointmentId: "apt-1",
		documentFileId: id,
		documentTitle: id,
		documentType: null,
		enpId: "enp-1",
		enpName: "ENP",
		appointmentKind: "standard",
		notarizationType: "acknowledgment",
		completedAt: "2026-11-21T00:00:00.000Z",
		registryEntryHint: null,
		registryActId: null,
		documentPassword: null,
		ctcRequest: null,
		voidRequest: null,
		viewerRelation,
	}
}

describe("notarized list tabs", () => {
	it("labels the owner and invited-signer tabs clearly", () => {
		expect(NOTARIZED_LIST_TABS.map(tab => tab.label)).toEqual([
			"My documents",
			"Signed as invitee",
		])
		expect(NOTARIZED_OWNER_EMPTY_COPY).toMatch(/bookings you made/i)
		expect(NOTARIZED_INVITEE_EMPTY_COPY).toMatch(/invited to sign/i)
	})

	it("partitions rows by viewerRelation", () => {
		const { owner, invitedSigner } = partitionSignedDocuments([
			doc("owner", "own"),
			doc("invited_signer", "invited"),
		])
		expect(owner.map(row => row.id)).toEqual(["own"])
		expect(invitedSigner.map(row => row.id)).toEqual(["invited"])
	})

	it("defaults to My documents when the owner tab has rows", () => {
		expect(defaultNotarizedListTab({ ownerCount: 2, invitedSignerCount: 3 })).toBe("owner")
	})

	it("opens Signed as invitee when My documents is empty and the invitee tab is not", () => {
		expect(defaultNotarizedListTab({ ownerCount: 0, invitedSignerCount: 1 })).toBe(
			"invited_signer"
		)
	})

	it("stays on My documents when both tabs are empty", () => {
		expect(defaultNotarizedListTab({ ownerCount: 0, invitedSignerCount: 0 })).toBe("owner")
	})

	it("follows a deep link onto the tab that holds the highlighted document", () => {
		expect(
			defaultNotarizedListTab({
				ownerCount: 2,
				invitedSignerCount: 1,
				highlightedRelation: "invited_signer",
			})
		).toBe("invited_signer")
		expect(
			defaultNotarizedListTab({
				ownerCount: 0,
				invitedSignerCount: 1,
				highlightedRelation: "owner",
			})
		).toBe("owner")
	})
})
