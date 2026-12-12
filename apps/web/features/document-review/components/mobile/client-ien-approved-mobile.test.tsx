import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import {
	ClientIenApprovedMobile,
	clientIenApprovedPartyRows,
	clientIenApprovedSheetMeta,
	type ClientIenApprovedDocumentRow,
} from "./client-ien-approved-mobile"

vi.mock("../../api/document-review.hooks", () => ({
	useUploadDocumentReviewFileVersionMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: () => null,
}))

vi.mock("./mobile-fullscreen-document-viewer", () => ({
	MobileFullscreenDocumentViewer: ({ displayName }: { displayName: string }) => (
		<div role="dialog" aria-label={`Viewer ${displayName}`} />
	),
}))

afterEach(cleanup)

const request = {
	id: "review_1",
	clientId: "client_1",
	clientName: "clients Testing",
	enpId: "enp_1",
	enpName: "New Testing",
	title: "OT DELUTE",
	sessionMode: "in_person",
	uploadLimitMb: 15,
	files: [],
} as unknown as DocumentReviewRequest

const row: ClientIenApprovedDocumentRow = {
	fileObjectId: "file_1",
	documentKey: "file_1",
	displayName: "OT DELUTE.pdf",
	latest: true,
	sizeLabel: "306.2 KB",
	removedReason: null,
}

const doc = {
	fileObjectId: "file_1",
	displayName: "OT DELUTE.pdf",
	documentType: null,
	sortOrder: 0,
}

function renderPage(
	extra: Partial<React.ComponentProps<typeof ClientIenApprovedMobile>> = {},
	locationPending = false,
	linksSent = false
) {
	return render(
		<ClientIenApprovedMobile
			request={request}
			statusLabel="Approved"
			nextStep={{
				action: null,
				instruction:
					"Approved. Your ENP runs the in-person signing session and will guide you from here.",
				waitingOnOthers: true,
			}}
			documents={[row]}
			replace={{ viewer: "client", canUploadVersions: true, closedReason: null }}
			sign={{
				documents: [doc],
				activeIenSigning: linksSent ? { appointmentId: "apt_1", documentFileId: "file_1" } : null,
				currentIndex: 1,
				locationPending,
			}}
			cancel={<button type="button">Cancel</button>}
			showChat
			onOpenChat={vi.fn()}
			{...extra}
		/>
	)
}

describe("ClientIenApprovedMobile", () => {
	it("shows one status card: IEN + In-Person, Approved, Notary and Principal (Unsigned)", () => {
		renderPage()
		const card = screen.getByTestId("client-ien-approved-status-card")
		expect(within(card).getByText("IEN")).toBeVisible()
		expect(within(card).getByText("In-Person")).toBeVisible()
		expect(screen.getByTestId("client-ien-approved-status-chip")).toHaveTextContent("Approved")
		const rows = within(card).getAllByTestId("client-ien-approved-party-row")
		expect(rows).toHaveLength(1 + 1)
		expect(rows[0]).toHaveTextContent("New Testing")
		expect(rows[0]).toHaveTextContent("Notary")
		expect(rows[1]).toHaveTextContent("clients Testing")
		expect(rows[1]).toHaveTextContent("Principal")
		expect(within(card).queryByText("Notarization mode")).not.toBeInTheDocument()
	})

	it("keeps the Waiting box and the peeking sheet with the document meta", () => {
		renderPage()
		expect(screen.getByTestId("client-ien-approved-next-step")).toHaveTextContent("Waiting")
		expect(screen.getByTestId("client-ien-approved-next-step")).toHaveTextContent(
			"Approved. Your ENP runs the in-person signing session"
		)
		expect(screen.getByTestId("client-ien-approved-documents-sheet")).toHaveTextContent(
			"1 document · OT DELUTE.pdf"
		)
		expect(screen.queryByTestId("client-ien-approved-document-row")).not.toBeInTheDocument()
	})

	it("disables Sign IEN with the signing-link hint until the links are sent; Cancel is in the footer", () => {
		renderPage()
		const sign = screen.getByRole("button", { name: "Sign IEN" })
		expect(sign).toBeDisabled()
		expect(screen.getByTestId("client-ien-approved-sign-hint")).toHaveTextContent(
			"Available once your notary sends the signing link."
		)
		expect(
			within(screen.getByTestId("client-ien-approved-footer")).getByRole("button", {
				name: "Cancel",
			})
		).toBeVisible()
	})

	it("enables Sign IEN as the existing sign link once the links are sent, with no hint", () => {
		renderPage({}, false, true)
		expect(screen.getByRole("link", { name: "Sign IEN" })).toHaveAttribute(
			"href",
			"/appointments/apt_1/ien-sign?documentFileId=file_1&role=principal"
		)
		expect(screen.queryByTestId("client-ien-approved-sign-hint")).not.toBeInTheDocument()
	})

	it("keeps the notary-location disabled state with its own hint", () => {
		renderPage({}, true, true)
		expect(screen.getByRole("button", { name: "Sign IEN" })).toBeDisabled()
		expect(screen.getByTestId("client-ien-approved-sign-hint")).toHaveTextContent(
			"Available after your notary verifies the signing location."
		)
	})

	it("opens the sheet: Replace and View sit inline on the document row, no separate button row; the FAB hides", async () => {
		const user = userEvent.setup()
		renderPage()
		expect(screen.getByRole("button", { name: "Open QChat" })).toBeVisible()

		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		const item = screen.getByTestId("client-ien-approved-document-row")
		expect(item).toHaveTextContent("OT DELUTE.pdf")
		expect(item).toHaveTextContent("306.2 KB · Latest version")
		expect(item).toHaveTextContent("Used for signing")
		expect(within(item).getByRole("button", { name: "Replace OT DELUTE.pdf" })).toBeVisible()
		expect(within(item).getByRole("button", { name: "View OT DELUTE.pdf" })).toBeVisible()
		// Inline: the buttons live inside the row, not in a grid under it.
		expect(item.parentElement?.querySelectorAll(".grid-cols-2")).toHaveLength(0)
		expect(screen.queryByRole("button", { name: "Open QChat" })).not.toBeInTheDocument()
		// No inline Upload button, helper or advisory text.
		expect(screen.queryByRole("button", { name: /^Upload/ })).not.toBeInTheDocument()
		expect(screen.queryByText(/Please review the uploaded document/)).not.toBeInTheDocument()
	})

	it("View opens the full-screen viewer for that document", async () => {
		const user = userEvent.setup()
		renderPage()
		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		await user.click(screen.getByRole("button", { name: "View OT DELUTE.pdf" }))
		expect(screen.getByRole("dialog", { name: "Viewer OT DELUTE.pdf" })).toBeInTheDocument()
	})

	it("hides Replace when the viewer cannot replace, and shows no QChat FAB without chat", async () => {
		const user = userEvent.setup()
		renderPage({ replace: null, showChat: false })
		expect(screen.queryByRole("button", { name: "Open QChat" })).not.toBeInTheDocument()
		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		expect(screen.queryByRole("button", { name: /^Replace/ })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "View OT DELUTE.pdf" })).toBeVisible()
	})
})

describe("clientIenApprovedPartyRows / clientIenApprovedSheetMeta", () => {
	it("uses stored signing parties with their status label", () => {
		const rows = clientIenApprovedPartyRows({
			...request,
			files: [
				{
					fileObjectId: "f",
					clientSigningDetails: {
						parties: [{ partyIndex: 0, name: "Luke Client", signingStatus: "to_sign" }],
					},
				},
			],
		} as unknown as DocumentReviewRequest)
		expect(rows.map(r => [r.name, r.role, r.statusLabel])).toEqual([
			["New Testing", "Notary", null],
			["Luke Client", "Principal", "Unsigned"],
		])
	})

	it("counts latest documents; the name shows only while collapsed", () => {
		expect(clientIenApprovedSheetMeta([row], false)).toBe("1 document · OT DELUTE.pdf")
		expect(clientIenApprovedSheetMeta([row], true)).toBe("1 document")
		expect(
			clientIenApprovedSheetMeta(
				[row, { ...row, fileObjectId: "file_2", displayName: "b.pdf" }],
				false
			)
		).toBe("2 documents")
	})
})
