import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SignedDocument } from "@repo/contracts"

import { SignedContent } from "./signed-content"

const nav = vi.hoisted(() => ({
	search: new URLSearchParams(),
}))

const signed = vi.hoisted(() => ({
	data: [] as SignedDocument[],
}))

vi.mock("next/navigation", () => ({
	useSearchParams: () => nav.search,
	useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
	usePathname: () => "/notarized",
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: { signed: { listDocuments: { key: () => ["signed", "list"] } } },
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: () => () => {},
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({
		data: { role: "client", identityStatus: "unverified", id: "client-1" },
		isPending: false,
	}),
}))

vi.mock("@/features/notarial-record-requests/api/notarial-record-requests.hooks", () => ({
	useMyNotarialRecordRequestsQuery: () => ({ data: [], isPending: false }),
	useNotarialRecordPrefillQuery: () => ({ data: undefined, isError: false }),
	useSubmitInspectionRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useSubmitReproductionRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("../api/signed.hooks", () => ({
	useSignedDocumentsQuery: () => ({
		data: signed.data,
		isSuccess: true,
		isError: false,
		isLoading: false,
		isPending: false,
	}),
	useCtcRequestPrefillQuery: () => ({ data: undefined, isError: false }),
	useSubmitCtcRequestMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useRequestVoidDocumentMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useSignedCtcPaymentReturnFromAltPayNet: () => {},
}))

function signedDocument(overrides: Partial<SignedDocument> = {}): SignedDocument {
	return {
		id: "apt-1:file-1",
		appointmentId: "apt-1",
		documentFileId: "file-1",
		documentTitle: "Affidavit of Loss",
		documentType: "Affidavit",
		enpId: "enp-1",
		enpName: "Christian ENP",
		appointmentKind: "standard",
		notarizationType: "acknowledgment",
		completedAt: "2026-11-10T00:44:00.000Z",
		registryEntryHint: null,
		registryActId: null,
		documentPassword: null,
		ctcRequest: null,
		ctcReview: null,
		voidRequest: null,
		viewerRelation: "owner",
		...overrides,
	}
}

/**
 * The page renders a card grid (below lg) and a table (lg and up); CSS hides one of them,
 * but jsdom renders both. Assertions read the card grid.
 */
function cardLayout(): HTMLElement {
	const grid = document.querySelector<HTMLElement>(".grid.lg\\:hidden")
	if (!grid) throw new Error("card layout not rendered")
	return grid
}

function highlightedIn(root: ParentNode) {
	return root.querySelectorAll("[data-notarized-highlight='true']")
}

function renderSigned() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<SignedContent />
		</QueryClientProvider>
	)
}

describe("SignedContent deep link", () => {
	beforeEach(() => {
		Element.prototype.scrollIntoView = vi.fn()
		nav.search = new URLSearchParams()
		signed.data = [
			signedDocument(),
			signedDocument({
				id: "apt-1:file-2",
				documentFileId: "file-2",
				documentTitle: "Special Power of Attorney",
			}),
			signedDocument({
				id: "apt-2:file-9",
				appointmentId: "apt-2",
				documentFileId: "file-9",
				documentTitle: "Deed of Sale",
			}),
		]
	})

	it("highlights the session card for an appointmentId that survives in the URL", () => {
		nav.search = new URLSearchParams("appointmentId=apt-1")
		renderSigned()

		const highlighted = highlightedIn(cardLayout())
		expect(highlighted).toHaveLength(1)
		expect(highlighted[0]).toHaveTextContent("Affidavit of Loss")
		expect(highlighted[0]).toHaveTextContent("Special Power of Attorney")
		expect(highlighted[0]).not.toHaveTextContent("Deed of Sale")
		expect(highlighted[0]).toHaveAttribute("aria-current", "location")
		expect(within(cardLayout()).getByRole("status")).toHaveTextContent(
			"Highlighted notarized documents for this booking."
		)
		expect([...highlightedIn(document)]).toContain(document.activeElement)
	})

	it("highlights only the targeted file when documentFileId is present", () => {
		nav.search = new URLSearchParams("appointmentId=apt-1&documentFileId=file-2")
		renderSigned()

		const highlighted = highlightedIn(cardLayout())
		expect(highlighted).toHaveLength(1)
		expect(highlighted[0]).toHaveTextContent("Special Power of Attorney")
		expect(highlighted[0]).not.toHaveTextContent("Affidavit of Loss")
		expect(within(cardLayout()).getByRole("status")).toHaveTextContent(
			"Highlighted notarized document, Special Power of Attorney."
		)
	})

	it("highlights nothing and reveals nothing for an unknown or foreign id", () => {
		nav.search = new URLSearchParams("appointmentId=someone-else&documentFileId=secret-file")
		renderSigned()

		expect(document.querySelector("[data-notarized-highlight='true']")).toBeNull()
		expect(screen.queryByRole("status")).not.toBeInTheDocument()
		expect(screen.queryByText("someone-else")).not.toBeInTheDocument()
		expect(screen.queryByText("secret-file")).not.toBeInTheDocument()
		expect(screen.getByText(/^Affidavit of Loss/)).toBeInTheDocument()
		expect(screen.getByText(/^Deed of Sale/)).toBeInTheDocument()
	})

	it("highlights nothing when the file id is not one of the caller's documents", () => {
		nav.search = new URLSearchParams("appointmentId=apt-1&documentFileId=foreign-file")
		renderSigned()

		expect(document.querySelector("[data-notarized-highlight='true']")).toBeNull()
		expect(screen.queryByText("foreign-file")).not.toBeInTheDocument()
		expect(screen.getByText(/^Affidavit of Loss/)).toBeInTheDocument()
	})
})

describe("SignedContent invited-signer tab", () => {
	beforeEach(() => {
		Element.prototype.scrollIntoView = vi.fn()
		nav.search = new URLSearchParams()
	})

	it("stays on My documents when the owner tab has rows", () => {
		signed.data = [signedDocument()]
		renderSigned()
		const ownerTab = screen.getByRole("tab", { name: /My documents/i })
		const inviteeTab = screen.getByRole("tab", { name: /Signed as invitee/i })
		expect(ownerTab).toHaveAttribute("aria-selected", "true")
		expect(inviteeTab).toHaveAttribute("aria-selected", "false")
		expect(ownerTab).toHaveTextContent("1")
		expect(inviteeTab).toHaveTextContent("0")
		expect(screen.getByText("Affidavit of Loss")).toBeInTheDocument()
	})

	it("opens Signed as invitee when My documents is empty and invitee rows exist", () => {
		signed.data = [
			signedDocument({
				id: "apt-9:file-9",
				appointmentId: "apt-9",
				documentFileId: "file-9",
				documentTitle: "Hybrid Affidavit",
				viewerRelation: "invited_signer",
			}),
		]
		renderSigned()
		expect(screen.getByRole("tab", { name: /Signed as invitee/i })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		expect(screen.getByText("Hybrid Affidavit")).toBeInTheDocument()
		expect(screen.getAllByText("Invited to sign").length).toBeGreaterThan(0)
	})

	it("shows the invitee empty state on that tab when it has no rows", () => {
		signed.data = [signedDocument()]
		renderSigned()
		fireEvent.click(screen.getByRole("tab", { name: /Signed as invitee/i }))
		expect(
			screen.getByText(/Documents you were invited to sign will appear here/i)
		).toBeInTheDocument()
		expect(screen.queryByText("Affidavit of Loss")).not.toBeInTheDocument()
	})
})
