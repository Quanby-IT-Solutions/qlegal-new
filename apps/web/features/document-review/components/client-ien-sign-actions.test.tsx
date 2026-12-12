import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import {
	buildClientIenSignItems,
	clientIenFooterSignState,
	ClientIenSignActions,
	resolveActiveIenSigningForLiveSign,
	type ClientIenSignDocument,
} from "./client-ien-sign-actions"

const documents: ClientIenSignDocument[] = [
	{
		fileObjectId: "file-a",
		displayName: "Deed of Sale",
		documentType: null,
		sortOrder: 0,
	},
	{
		fileObjectId: "file-b",
		displayName: "Special Power of Attorney",
		documentType: null,
		sortOrder: 1,
	},
	{
		fileObjectId: "file-c",
		displayName: null,
		documentType: "Affidavit",
		sortOrder: 2,
	},
]

describe("buildClientIenSignItems", () => {
	it("keeps one Sign IEN action when the session has a single document", () => {
		const items = buildClientIenSignItems({
			documents: [documents[0]!],
			activeIenSigning: {
				appointmentId: "apt-1",
				documentFileId: "file-a",
			},
			currentIndex: 1,
		})

		expect(items).toEqual([
			{
				key: "file-a",
				label: "Deed of Sale",
				turn: "ready",
				href: "/appointments/apt-1/ien-sign?documentFileId=file-a&role=principal",
			},
		])
	})

	it("enables only the document whose turn it is", () => {
		const items = buildClientIenSignItems({
			documents,
			activeIenSigning: {
				appointmentId: "apt-1",
				documentFileId: "file-b",
			},
			currentIndex: 2,
		})

		expect(items.map(item => item.turn)).toEqual(["done", "ready", "later"])
		expect(items[1]?.href).toBe("/appointments/apt-1/ien-sign?documentFileId=file-b&role=principal")
		expect(items[0]?.href).toBeNull()
		expect(items[2]?.href).toBeNull()
		expect(items[2]?.label).toBe("Affidavit")
	})

	it("locks the current document until the notary sends the signing link", () => {
		const items = buildClientIenSignItems({
			documents,
			activeIenSigning: null,
			currentIndex: 1,
		})

		expect(items.map(item => item.turn)).toEqual(["waiting-link", "later", "later"])
	})

	it("unlocks the current document when links were sent but the project file id no longer matches review files", () => {
		const items = buildClientIenSignItems({
			documents: [documents[0]!],
			activeIenSigning: {
				appointmentId: "apt-1",
				// Tenant meeting copy rewrites quicksignProjects.documentFileObjectId.
				documentFileId: "copied-meeting-file",
			},
			currentIndex: 1,
		})

		expect(items).toEqual([
			{
				key: "file-a",
				label: "Deed of Sale",
				turn: "ready",
				href: "/appointments/apt-1/ien-sign?documentFileId=copied-meeting-file&role=principal",
			},
		])
	})
})

describe("resolveActiveIenSigningForLiveSign", () => {
	it("keeps an exact live-file match", () => {
		const active = { appointmentId: "apt-1", documentFileId: "file-a" }
		expect(
			resolveActiveIenSigningForLiveSign({
				activeIenSigning: active,
				liveDocuments: [documents[0]!],
				reviewFiles: [{ fileObjectId: "file-a", signingMode: "live" }],
			})
		).toEqual(active)
	})

	it("still unlocks when the project file id was rewritten and no longer matches review files", () => {
		const active = { appointmentId: "apt-1", documentFileId: "copied-meeting-file" }
		expect(
			resolveActiveIenSigningForLiveSign({
				activeIenSigning: active,
				liveDocuments: [documents[0]!],
				reviewFiles: [{ fileObjectId: "file-a", signingMode: "live" }],
			})
		).toEqual(active)
	})

	it("suppresses pre-signed attestation targets so live Sign IEN stays locked", () => {
		expect(
			resolveActiveIenSigningForLiveSign({
				activeIenSigning: { appointmentId: "apt-1", documentFileId: "presigned-file" },
				liveDocuments: [documents[0]!],
				reviewFiles: [
					{ fileObjectId: "presigned-file", signingMode: "pre_signed" },
					{ fileObjectId: "file-a", signingMode: "live" },
				],
			})
		).toBeNull()
	})
})

describe("ClientIenSignActions", () => {
	it("renders one button per document and leaves the others disabled", () => {
		render(
			<ClientIenSignActions
				documents={documents}
				activeIenSigning={{ appointmentId: "apt-1", documentFileId: "file-a" }}
				currentIndex={1}
				layout="list"
			/>
		)

		expect(screen.getByRole("heading", { name: "Sign IEN" })).toBeTruthy()
		const buttons = screen.getAllByRole("button", { name: "Sign IEN" })
		const link = screen.getByRole("link", { name: "Sign IEN" })
		expect(buttons).toHaveLength(2)
		expect(buttons.every(button => button.hasAttribute("disabled"))).toBe(true)
		expect(link.getAttribute("href")).toBe(
			"/appointments/apt-1/ien-sign?documentFileId=file-a&role=principal"
		)
	})
})

describe("clientIenFooterSignState", () => {
	const active = { appointmentId: "apt-1", documentFileId: "file-a" }

	it("stays disabled with the signing-link hint until the ENP sends the links", () => {
		expect(
			clientIenFooterSignState({
				documents: [documents[0]!],
				activeIenSigning: null,
				currentIndex: 1,
				actionDisabled: false,
			})
		).toEqual({
			enabled: false,
			reason: "waiting-link",
			hint: "Available once your notary sends the signing link.",
		})
	})

	it("enables with the existing sign link once the links are sent", () => {
		expect(
			clientIenFooterSignState({
				documents: [documents[0]!],
				activeIenSigning: active,
				currentIndex: 1,
				actionDisabled: false,
			})
		).toEqual({
			enabled: true,
			href: "/appointments/apt-1/ien-sign?documentFileId=file-a&role=principal",
		})
	})

	it("keeps the notary-location disabled state with its own hint", () => {
		expect(
			clientIenFooterSignState({
				documents: [documents[0]!],
				activeIenSigning: active,
				currentIndex: 1,
				actionDisabled: true,
			})
		).toEqual({
			enabled: false,
			reason: "location",
			hint: "Available after your notary verifies the signing location.",
		})
	})

	it("enables only on the document whose turn it is", () => {
		const state = clientIenFooterSignState({
			documents,
			activeIenSigning: { appointmentId: "apt-1", documentFileId: "file-b" },
			currentIndex: 2,
			actionDisabled: false,
		})
		expect(state).toEqual({
			enabled: true,
			href: "/appointments/apt-1/ien-sign?documentFileId=file-b&role=principal",
		})
	})
})
