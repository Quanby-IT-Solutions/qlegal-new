import * as React from "react"
import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { RegistryAct } from "../lib/fixtures"
import { RegistryTable } from "./registry-table"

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
vi.mock("../api/registry.hooks", () => registryHooksMock)
vi.mock("@/features/registry/api/registry.hooks", () => registryHooksMock)

const pdf = vi.hoisted(() => ({ view: vi.fn(), download: vi.fn() }))
vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	viewNotarizedPdfFromApiUrl: (...args: unknown[]) => {
		pdf.view(...args)
		return Promise.resolve()
	},
	downloadNotarizedPdfFromApiUrl: (...args: unknown[]) => {
		pdf.download(...args)
		return Promise.resolve()
	},
	notifyNotarizedPdfOpenFailure: vi.fn(),
	registryNotarizedPdfFetchOptions: {},
}))
vi.mock("./registry-act-detail-dialog", () => ({
	RegistryActDetailDialog: ({ act, open }: { act: RegistryAct | null; open: boolean }) =>
		open && act ? <div role="dialog" aria-label="Entry details">{act.documentTitle}</div> : null,
}))

function makeAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-1",
		registryNo: "ACT-2026-344",
		entryNumber: "344-341-12-2026",
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-12-13T02:00:00.000Z",
		date: "2026-12-13",
		documentTitle: "AFFIDAVIT OF LOSS - JAELA.pdf",
		actType: "jurat",
		fee: 530,
		feeRemarks: null,
		scSync: "failed",
		nrid: "—",
		nrn: "—",
		bookNo: "12",
		pageNo: "341",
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
		documentFileObjectId: "file-1",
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

const acts = [
	makeAct(),
	makeAct({
		id: "act-2",
		registryNo: "ACT-2026-343",
		entryNumber: "343-340-12-2026",
		pageNo: "340",
		date: "2026-12-12",
		documentTitle: "AFFIDAVIT OF LOSS - JAELA (2).pdf",
		scSync: "synced",
		nrid: "NRID-123",
		projectUuid: "uuid-343",
		documentPassword: "pw-343",
		documentFileObjectId: "file-2",
	}),
	makeAct({
		id: "act-3",
		registryNo: "ACT-2026-342",
		entryNumber: "342-339-12-2026",
		pageNo: "339",
		date: "2026-12-12",
		documentTitle: "DEED OF ABSOLUTE SALE - SANTOS.pdf",
		actType: "acknowledgment",
		documentFileObjectId: "file-3",
	}),
]

function rows() {
	return screen.getAllByTestId("registry-act-card")
}

function inspector() {
	return screen.getByTestId("registry-entry-inspector")
}

afterEach(() => {
	cleanup()
	pdf.view.mockClear()
	pdf.download.mockClear()
})

describe("RegistryTable master–detail split view", () => {
	it("auto-selects the first visible entry on initial render", () => {
		render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		expect(rows()[0].getAttribute("aria-pressed")).toBe("true")
		expect(rows()[1].getAttribute("aria-pressed")).toBe("false")
		const panel = inspector()
		expect(within(panel).getByRole("heading", { name: "AFFIDAVIT OF LOSS - JAELA.pdf" })).toBeTruthy()
		expect(within(panel).getByText("344-341-12-2026")).toBeTruthy()
		expect(within(panel).getByText("1 of 3")).toBeTruthy()
	})

	it("selecting another entry in the index updates the inspector", async () => {
		render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		await userEvent.click(rows()[1])
		expect(rows()[1].getAttribute("aria-pressed")).toBe("true")
		expect(rows()[0].getAttribute("aria-pressed")).toBe("false")
		const panel = inspector()
		expect(
			within(panel).getByRole("heading", { name: "AFFIDAVIT OF LOSS - JAELA (2).pdf" })
		).toBeTruthy()
		expect(within(panel).getByText("343-340-12-2026")).toBeTruthy()
		expect(within(panel).getByText("343")).toBeTruthy()
		expect(within(panel).getAllByText("SC: Synced").length).toBeGreaterThan(0)
		expect(within(panel).queryByText("Sync to Supreme Court failed")).toBeNull()
		expect(within(panel).getByText("NRID-123")).toBeTruthy()
		expect(within(panel).getByText("uuid-343")).toBeTruthy()
		expect(within(panel).getByText("pw-343")).toBeTruthy()
		expect(within(panel).getByText("2 of 3")).toBeTruthy()

		await userEvent.click(screen.getByRole("button", { name: "Next entry" }))
		expect(
			within(inspector()).getByRole("heading", { name: "DEED OF ABSOLUTE SALE - SANTOS.pdf" })
		).toBeTruthy()
	})

	it("falls back to the first entry when filters remove the selected entry", async () => {
		const { rerender } = render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		await userEvent.click(rows()[2])
		expect(
			within(inspector()).getByRole("heading", { name: "DEED OF ABSOLUTE SALE - SANTOS.pdf" })
		).toBeTruthy()

		rerender(<RegistryTable acts={[acts[1], acts[0]]} runSync={vi.fn()} />)
		expect(rows()[0].getAttribute("aria-pressed")).toBe("true")
		expect(
			within(inspector()).getByRole("heading", { name: "AFFIDAVIT OF LOSS - JAELA (2).pdf" })
		).toBeTruthy()
	})

	it("keeps the selection when filters still include it, and shows the empty state for no matches", async () => {
		const { rerender } = render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		await userEvent.click(rows()[1])
		rerender(<RegistryTable acts={[acts[1], acts[2]]} runSync={vi.fn()} />)
		expect(rows()[0].getAttribute("aria-pressed")).toBe("true")
		expect(
			within(inspector()).getByRole("heading", { name: "AFFIDAVIT OF LOSS - JAELA (2).pdf" })
		).toBeTruthy()

		rerender(<RegistryTable acts={[]} runSync={vi.fn()} emptyMessage="Nothing here." />)
		expect(screen.queryByTestId("registry-entry-inspector")).toBeNull()
		expect(screen.getByText("Nothing here.")).toBeTruthy()
	})

	it("shows the SC failure callout with Retry and 'Not issued' identifiers for a failed entry", () => {
		render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		const panel = inspector()
		expect(within(panel).getByText("Sync to Supreme Court failed")).toBeTruthy()
		expect(within(panel).getAllByText("Not issued")).toHaveLength(3)
		expect(within(panel).getAllByRole("button", { name: "Retry" })).toHaveLength(2)
	})

	it("runs View, Download, Retry and Full details for the selected entry", async () => {
		const runSync = vi.fn().mockResolvedValue(undefined)
		render(<RegistryTable acts={acts} runSync={runSync} />)
		await userEvent.click(rows()[2])
		const panel = inspector()

		await userEvent.click(within(panel).getByRole("button", { name: "View" }))
		expect(pdf.view).toHaveBeenCalledTimes(1)
		expect(String(pdf.view.mock.calls[0][0])).toContain("/v1/registry/acts/act-3/notarized-pdf")

		await userEvent.click(within(panel).getByRole("button", { name: "Download" }))
		expect(pdf.download).toHaveBeenCalledTimes(1)
		expect(String(pdf.download.mock.calls[0][0])).toContain(
			"/v1/registry/acts/act-3/notarized-pdf?download=1"
		)

		await userEvent.click(within(panel).getAllByRole("button", { name: "Retry" })[0])
		expect(runSync).toHaveBeenCalledWith("act-3")

		await userEvent.click(within(panel).getByRole("button", { name: /Full details/ }))
		expect(
			within(screen.getByRole("dialog", { name: "Entry details" })).getByText(
				"DEED OF ABSOLUTE SALE - SANTOS.pdf"
			)
		).toBeTruthy()
	})

	it("on narrow screens shows the index first, opens the inspector on tap, and goes back", async () => {
		render(<RegistryTable acts={acts} runSync={vi.fn()} />)
		const list = screen.getByTestId("registry-act-cards")
		const panelWrap = inspector().parentElement as HTMLElement
		// Before tapping: list visible, inspector hidden below lg (always visible on lg+).
		expect(list.classList.contains("hidden")).toBe(false)
		expect(panelWrap.className).toContain("hidden lg:block")

		await userEvent.click(rows()[1])
		expect(list.className).toContain("hidden lg:block")
		expect(panelWrap.classList.contains("hidden")).toBe(false)
		expect(
			within(inspector()).getByRole("heading", { name: "AFFIDAVIT OF LOSS - JAELA (2).pdf" })
		).toBeTruthy()

		const back = screen.getByRole("button", { name: /Back to entries/ })
		expect(back.className).toContain("lg:hidden")
		await userEvent.click(back)
		expect(list.classList.contains("hidden")).toBe(false)
		expect(inspector().parentElement?.className).toContain("hidden lg:block")
		expect(rows()[1].getAttribute("aria-pressed")).toBe("true")
	})
})
