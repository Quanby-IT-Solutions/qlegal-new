import * as React from "react"
import { cleanup, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { EnbAccessRequest } from "@repo/contracts"

import type { RegistryAct } from "../lib/fixtures"
import { RegistryActingEnpProvider } from "../lib/registry-acting-enp-context"
import { MonthlyBookNavigator } from "./monthly-book-navigator"
import { RegistryCtcRequestsSection } from "./registry-ctc-requests-section"
import { RegistryExpandPanel } from "./registry-expand-panel"
import { RegistryFiltersToolbar } from "./registry-filters-toolbar"
import { RegistryTable } from "./registry-table"

const viewport = vi.hoisted(() => ({ mobile: false }))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => viewport.mobile }))
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}))
const registryHooksMock = vi.hoisted(() => {
	const mutation = () => ({ mutateAsync: vi.fn(), isPending: false })
	return {
		useRegistryRefreshNotarizedDocumentMutation: mutation,
		useVoidRegistryActMutation: mutation,
		useUpgradeRegistryStorageMutation: mutation,
		useDecideEnbAccessRequestMutation: mutation,
		useSendCtcQuoteMutation: mutation,
		useProtestProceedingsQuery: () => ({ data: null, isLoading: false }),
		useUpsertProtestProceedingsMutation: mutation,
	}
})
// Both import paths resolve to the same module, so they share one mock.
vi.mock("../api/registry.hooks", () => registryHooksMock)
vi.mock("@/features/registry/api/registry.hooks", () => registryHooksMock)
vi.mock("./ledger-signature-dialog", () => ({ LedgerSignatureDialog: () => null }))
vi.mock("./enb-signature-preview", () => ({ EnbSignaturePreview: () => null }))
vi.mock("./registry-act-detail-dialog", () => ({ RegistryActDetailDialog: () => null }))
vi.mock("./send-ctc-quote-dialog", () => ({ SendCtcQuoteDialog: () => null }))
vi.mock("@/features/enb-access/components/enb-access-decide-dialog", () => ({
	EnbAccessDecideDialog: () => null,
}))

const ACTIVE = "2026-12" as never

function makeAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-1",
		registryNo: "ACT-2026-201",
		entryNumber: "201-135-12-2026",
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-12-10T02:00:00.000Z",
		date: "2026-12-10",
		documentTitle: "AFFIDAVIT OF LOSS",
		actType: "jurat",
		fee: 530,
		feeRemarks: null,
		scSync: "failed",
		nrid: "—",
		nrn: "—",
		bookNo: "12",
		pageNo: "135",
		appointmentId: "apt_1",
		appointmentStatus: "completed",
		appointmentCancelReason: null,
		appointmentPurpose: null,
		purposeOfNotarization: null,
		sessionMode: "remote",
		signingMode: null,
		notarizationLocation: null,
		principals: [{ name: "Client", role: "principal" }],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		witnesses: [],
		location: "",
		documentUrl: "",
		documentFileObjectId: null,
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: null,
		storageStatus: "active",
		storageDaysRemaining: null,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
		...overrides,
	} as RegistryAct
}

function asSecretary(children: React.ReactNode) {
	return <RegistryActingEnpProvider actingEnpUserId="enp-1">{children}</RegistryActingEnpProvider>
}

function toolbarProps(): React.ComponentProps<typeof RegistryFiltersToolbar> {
	return {
		search: "",
		onSearchChange: vi.fn(),
		bookFilter: ACTIVE,
		onBookFilterChange: vi.fn(),
		bookOptions: [{ value: ACTIVE, label: "Book 12 — December 2026" }] as never,
		activeBookKey: ACTIVE,
		sortBy: "book",
		onSortChange: vi.fn(),
		actTypeFilter: "all",
		onActTypeFilterChange: vi.fn(),
		pendingSyncCount: 8,
		onRecordIncomplete: vi.fn(),
		onBulkSync: vi.fn(),
		onExportCsv: vi.fn(),
		onExportPdf: vi.fn(),
	}
}

afterEach(() => {
	cleanup()
	viewport.mobile = false
})

describe("Notarial book is read-only for secretaries", () => {
	it.each([false, true])(
		"toolbar (mobile=%s) hides record, sync and signature but keeps search and exports",
		mobile => {
			viewport.mobile = mobile
			render(<RegistryFiltersToolbar {...toolbarProps()} canEditLedgerSignature={false} readOnly />)
			expect(screen.queryByRole("button", { name: /Record incomplete act/ })).toBeNull()
			expect(screen.queryByRole("button", { name: /Sync all pending/ })).toBeNull()
			expect(screen.queryByRole("button", { name: /ENP signature/ })).toBeNull()
			expect(screen.getByPlaceholderText("Doc no., entry no., document, NRID…")).toBeTruthy()
			if (!mobile) {
				expect(screen.getByRole("button", { name: /Export CSV/ })).toBeTruthy()
				expect(screen.getByRole("button", { name: /Export PDF/ })).toBeTruthy()
			}
		}
	)

	it("toolbar still shows the write controls for the ENP", () => {
		render(<RegistryFiltersToolbar {...toolbarProps()} />)
		expect(screen.getByRole("button", { name: /Record incomplete act/ })).toBeTruthy()
		expect(screen.getByRole("button", { name: /Sync all pending \(8\)/ })).toBeTruthy()
		expect(screen.getByRole("button", { name: /ENP signature/ })).toBeTruthy()
	})

	it("month navigator has no submit button when no submit handler is given (secretary)", () => {
		render(
			<MonthlyBookNavigator
				bookKey={ACTIVE}
				activeBookKey={ACTIVE}
				entryCount={14}
				onSelectBook={vi.fn()}
			/>
		)
		expect(screen.queryByRole("button", { name: "Submit book to SCP / ENA" })).toBeNull()
		expect(screen.getByRole("button", { name: /Previous month/ })).toBeTruthy()
	})

	it("acts render as stacked cards (no horizontal table scroll) without per-row Sync for a secretary", () => {
		const acts = [
			makeAct(),
			makeAct({ id: "act-2", storageStatus: "expired", documentFileObjectId: "file-2" }),
		]
		render(asSecretary(<RegistryTable acts={acts} runSync={vi.fn()} readOnly />))
		const cards = screen.getAllByTestId("registry-act-card")
		expect(cards).toHaveLength(2)
		expect(within(cards[0]).getByText("AFFIDAVIT OF LOSS", { selector: "span" })).toBeTruthy()
		expect(screen.queryByRole("button", { name: /^(Sync|Retry)$/ })).toBeNull()
		expect(screen.queryByRole("button", { name: /Upgrade Storage Period/ })).toBeNull()
		expect(screen.queryByRole("columnheader", { name: "Sync" })).toBeNull()
		// The wide table only appears when its container is 90rem+; narrower widths use the cards.
		expect(screen.getByTestId("registry-act-table").className).toContain("@min-[90rem]:block")
		expect(screen.getByTestId("registry-act-cards").className).toContain("@min-[90rem]:hidden")
		expect(screen.getByTestId("registry-act-table").parentElement?.className).toContain(
			"@container"
		)
		expect(screen.getByTestId("registry-act-table").innerHTML).not.toContain("overflow-x-auto")
	})

	it("the ENP still gets the per-row Sync action", () => {
		render(<RegistryTable acts={[makeAct()]} runSync={vi.fn()} />)
		expect(screen.getAllByRole("button", { name: "Retry" }).length).toBeGreaterThan(0)
		expect(screen.getByRole("columnheader", { name: "Sync" })).toBeTruthy()
	})

	it("entry details hide void, renotarization and protest save for a secretary", () => {
		const { unmount } = render(
			asSecretary(<RegistryExpandPanel act={makeAct({ actType: "protest" })} variant="dialog" />)
		)
		expect(screen.queryByRole("button", { name: /Mark as void/ })).toBeNull()
		expect(screen.queryByRole("button", { name: /Save protest record/ })).toBeNull()
		expect(screen.queryByRole("button", { name: /Load verification code/ })).toBeNull()
		unmount()

		render(
			asSecretary(
				<RegistryExpandPanel
					act={makeAct({
						completionStatus: "incomplete",
						appointmentStatus: "cancelled",
						appointmentCancelReason: "Client cancelled",
					})}
					variant="dialog"
				/>
			)
		)
		expect(screen.queryByRole("button", { name: "Renotarization" })).toBeNull()
	})

	it("entry details keep void for the ENP", () => {
		render(<RegistryExpandPanel act={makeAct()} variant="dialog" />)
		expect(screen.getByRole("button", { name: /Mark as void/ })).toBeTruthy()
	})

	it("CTC requests are view-only for a secretary (no quote or grant)", () => {
		const request = {
			id: "req-1",
			certifiedTrueCopy: true,
			outcome: "pending",
			requestedAt: "2026-12-10T02:00:00.000Z",
			requesterName: "Juan",
			lawfulPurpose: "Court filing",
			registryActTitle: "AFFIDAVIT OF LOSS",
			entryNumber: "201",
			quotedFeePhp: null,
			ctcPaymentStatus: null,
		} as unknown as EnbAccessRequest
		const { unmount } = render(
			asSecretary(
				<RegistryCtcRequestsSection requests={[request]} isLoading={false} isError={false} />
			)
		)
		expect(screen.getAllByText("Juan").length).toBeGreaterThan(0)
		expect(screen.queryByRole("button", { name: /Send quote/ })).toBeNull()
		expect(screen.queryByRole("button", { name: /Review & sign/ })).toBeNull()
		unmount()

		render(<RegistryCtcRequestsSection requests={[request]} isLoading={false} isError={false} />)
		expect(screen.getAllByRole("button", { name: /Send quote/ }).length).toBeGreaterThan(0)
	})
})
