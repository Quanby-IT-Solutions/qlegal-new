import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeAll, describe, expect, it, vi } from "vitest"

import type { RevisionEditorState, RevisionOverrides } from "@repo/contracts"

import { CERT_STATE, NO_OVERRIDES } from "../lib/certificate-fixture"
import { CertificateRegions, type CertificateRegion } from "./certificate-regions"
import { RevisionEditor } from "./revision-editor"

let editorState: RevisionEditorState

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))

vi.mock("../api/notarized-revisions.hooks", () => ({
	useRevisionEditorStateQuery: () => ({
		isPending: false,
		isError: false,
		data: editorState,
		refetch: () => Promise.resolve(),
	}),
	useSaveRevisionDraft: () => ({ mutate: vi.fn() }),
	useDiscardRevisionDraft: () => ({ mutate: vi.fn(), isPending: false }),
	revisionBackdropUrl: (id: string) => `/backdrop/${id}`,
	versionPdfUrl: () => "/original.pdf",
}))

vi.mock("./revision-pdf", () => ({ useRevisionPdf: () => ({ status: "loading" }) }))
vi.mock("./draft-preview-dialog", () => ({ DraftPreviewDialog: () => null }))
vi.mock("./publish-revision-dialog", () => ({ PublishRevisionDialog: () => null }))

// The PDF canvas is replaced by its certificate region buttons (the part under test).
vi.mock("./revision-canvas", () => ({
	RevisionCanvas: (props: {
		regions?: Record<string, CertificateRegion>
		regionFields?: Array<{ key: string; label: string; tier: string }>
		highlightKey?: string | null
		regionHints?: boolean
		onRegionClick?: (key: string) => void
	}) => (
		<div data-testid="canvas">
			<CertificateRegions
				page={3}
				scale={1}
				regions={props.regions ?? {}}
				fields={props.regionFields}
				highlightKey={props.highlightKey}
				hints={props.regionHints}
				onRegionClick={props.onRegionClick}
			/>
		</div>
	),
}))

const SIGNER = {
	index: 0,
	fullName: "Juan P. Dela Cruz",
	idType: "Philippine Passport",
	idNumber: "P8X1234A",
	issuedOn: "14 Mar 2022",
	issuedPlace: "DFA NCR East",
}

function stateWith(overrides: RevisionOverrides = NO_OVERRIDES): RevisionEditorState {
	return {
		revisionId: "rev-1",
		projectId: "project-1",
		title: "Special Power of Attorney",
		revisionNumber: 1,
		draftVersion: 1,
		baseAccessId: "access-1",
		baseCode: "QS-7K2M9-4PLQX",
		notarizedAt: "2026-04-15T06:00:00.000Z",
		affiants: [SIGNER],
		originalAffiants: [SIGNER],
		enbPartyNames: [],
		pages: [],
		overrides,
		baseSealCards: {},
		baseTextOverlays: [],
		snapshotSource: "render",
		snapshotCreatedAt: "2026-04-15T06:00:00.000Z",
		fieldTextRendered: true,
		platformSealConfigured: true,
		scReuploadExpected: false,
		diff: {
			affiants: [],
			sealCards: [],
			textOverlays: { added: 0, removed: 0, changed: 0 },
			system: [],
		},
		warnings: [],
		originalVersionAccessId: "access-1",
		certificate: {
			...CERT_STATE,
			certificateRegions: {
				"enp.ptrNumber": { page: 3, x: 10, y: 60, width: 80, height: 10 },
				"enb.docNo": { page: 3, x: 10, y: 90, width: 80, height: 10 },
			},
		},
	} as unknown as RevisionEditorState
}

beforeAll(() => {
	if (!window.matchMedia) {
		window.matchMedia = ((query: string) => ({
			matches: false,
			media: query,
			addEventListener: () => undefined,
			removeEventListener: () => undefined,
		})) as unknown as typeof window.matchMedia
	}
})

describe("T-015b editor page: sidebar UX option A", () => {
	it("lays out a 24rem aside and makes printed fields open and focus their row", async () => {
		editorState = stateWith()
		const { container } = render(<RevisionEditor revisionId="rev-1" />)
		const grid = container.querySelector('[data-testid="canvas"]')?.parentElement as HTMLElement
		expect(grid.className).toContain("xl:grid-cols-[minmax(0,1fr)_24rem]")
		expect(grid.className).toContain("xl:h-[calc(100dvh-6rem)]")
		expect(screen.getByRole("complementary", { name: "Correction tools" }).className).toContain(
			"min-h-0"
		)

		fireEvent.click(screen.getByRole("button", { name: "Edit PTR No." }))
		expect(screen.getByRole("tab", { name: "Certificate details" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		await waitFor(() => expect(screen.getByLabelText("PTR No.")).toHaveFocus())
		// Focusing the row highlights its printed box in blue-700 (not ring-ring).
		expect(screen.getByRole("button", { name: "Edit PTR No." }).className).toContain(
			"outline-blue-700"
		)

		fireEvent.click(screen.getByRole("button", { name: "Doc. No. (locked). Show why" }))
		await waitFor(() =>
			expect(document.querySelector('[data-field-key="enb"]') as HTMLElement).toHaveFocus()
		)
	})

	it("signer edits count toward the header counter, which goes to the signer row", async () => {
		editorState = stateWith({ ...NO_OVERRIDES, affiants: [{ index: 0, fullName: "Juan Pedro" }] })
		render(<RevisionEditor revisionId="rev-1" />)
		const counter = screen.getByRole("button", { name: "1 change Go to Certificate details." })
		expect(counter).toBeEnabled()
		fireEvent.click(counter)
		await waitFor(() => expect(screen.getByLabelText("Full name")).toHaveFocus())
		expect(screen.getByLabelText("Full name")).toHaveValue("Juan Pedro")
		expect(screen.getByText("Changed")).toBeInTheDocument()
	})
})
