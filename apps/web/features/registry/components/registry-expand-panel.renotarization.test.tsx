import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	PENDING_NOTARIAL_FEE_REMARKS_KEY,
	formatRenotarizationFeeRemarks,
} from "../lib/renotarization-handoff"
import { displayEntryNumber, type RegistryAct } from "../lib/fixtures"
import { RegistryExpandPanel } from "./registry-expand-panel"

const push = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn() }),
}))

vi.mock("../api/registry.hooks", () => ({
	useRegistryRefreshNotarizedDocumentMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
	useVoidRegistryActMutation: () => ({
		mutateAsync: vi.fn(),
		isPending: false,
	}),
}))

vi.mock("./protest-proceedings-form", () => ({
	ProtestProceedingsForm: () => null,
}))

vi.mock("./enb-signature-preview", () => ({
	EnbSignaturePreview: () => null,
}))

vi.mock("./registry-storage-controls", () => ({
	RegistryStorageStatusBadge: () => null,
	RegistryUpgradeStorageButton: () => null,
}))

function cancelledAct(overrides: Partial<RegistryAct> = {}): RegistryAct {
	return {
		id: "act-cancelled",
		registryNo: "ACT-2026-202",
		entryNumber: "202-136-11-2026",
		completionStatus: "incomplete",
		incompleteReason: "Client cancelled",
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-11-17T02:00:00.000Z",
		date: "2026-11-17",
		documentTitle: "SPA_With_Witness.pdf",
		actType: "acknowledgment",
		fee: 300,
		feeRemarks: null,
		scSync: "not_started",
		nrid: "—",
		nrn: "—",
		bookNo: "11",
		pageNo: "136",
		appointmentId: "apt_1",
		appointmentStatus: "cancelled",
		appointmentCancelReason: "Client cancelled",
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
	}
}

afterEach(() => {
	cleanup()
	sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
	push.mockReset()
})

beforeEach(() => {
	sessionStorage.removeItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)
})

describe("RegistryExpandPanel Renotarization", () => {
	it("stores fee remarks and opens Upload for client for cancelled acts", async () => {
		const user = userEvent.setup()
		const onClose = vi.fn()
		const act = cancelledAct()
		render(<RegistryExpandPanel act={act} onClose={onClose} variant="dialog" />)

		await user.click(screen.getByRole("button", { name: "Renotarization" }))

		expect(sessionStorage.getItem(PENDING_NOTARIAL_FEE_REMARKS_KEY)).toBe(
			formatRenotarizationFeeRemarks(displayEntryNumber(act))
		)
		expect(onClose).toHaveBeenCalledTimes(1)
		expect(push).toHaveBeenCalledWith("/appointments/create")
	})

	it("does not show Renotarization on active acts", () => {
		render(
			<RegistryExpandPanel
				act={cancelledAct({ appointmentStatus: "confirmed", completionStatus: "completed" })}
				variant="dialog"
			/>
		)
		expect(screen.queryByRole("button", { name: "Renotarization" })).not.toBeInTheDocument()
	})
})
