import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ReplaceReviewFileVersionButton } from "./replace-review-file-version-button"
import { ReplaceSignerStatusDialog } from "./replace-signer-status-dialog"

const mocks = vi.hoisted(() => ({
	mutateAsync: vi.fn(async () => ({})),
	upload: vi.fn(async () => ({ fileObjectId: "file-new" })),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))
vi.mock("../api/document-review.hooks", () => ({
	useUploadDocumentReviewFileVersionMutation: () => ({
		mutateAsync: mocks.mutateAsync,
		isPending: false,
	}),
}))
vi.mock("@/features/appointments/lib/convert-file-to-pdf", () => ({
	MEETING_DOCUMENT_ACCEPT: "application/pdf",
	ensureMeetingDocumentPdf: async (file: File) => file,
}))
vi.mock("@/features/appointments/lib/upload-appointment-file", () => ({
	uploadDocumentReviewFile: mocks.upload,
	uploadDocumentReviewFileForClient: mocks.upload,
	uploadOpenDocumentFile: mocks.upload,
}))

const TIMEOUT = { timeout: 5000 }
const signers = [
	{ partyIndex: 0, name: "Ana Cruz" },
	{ partyIndex: 1, name: "Ben Reyes" },
]

function radio(section: string, name: RegExp) {
	const group = screen.getByRole("region", { name: section })
	return Array.from(group.querySelectorAll<HTMLElement>('[role="radio"]')).find(el =>
		name.test(el.textContent ?? "")
	)!
}

describe("ReplaceSignerStatusDialog (QUA-266)", () => {
	it("asks every signer, preselects nothing, and needs date and place for pre-signed", async () => {
		const onConfirm = vi.fn()
		render(
			<ReplaceSignerStatusDialog
				open
				fileName="Deed-v2.pdf"
				signers={signers}
				viewer="client"
				unsignedOnly={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)

		expect(
			await screen.findByText("Have you already signed this document?", {}, TIMEOUT)
		).toBeTruthy()
		expect(screen.getByText("Has this person already signed the document?")).toBeTruthy()
		expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0)
		const confirm = screen.getByRole("button", { name: "Confirm and replace" })
		expect((confirm as HTMLButtonElement).disabled).toBe(true)

		fireEvent.click(radio("Ana Cruz", /already signed/))
		fireEvent.click(radio("Ben Reyes", /not yet/))
		expect((confirm as HTMLButtonElement).disabled).toBe(true)
		fireEvent.change(screen.getByLabelText("Date signed"), { target: { value: "2026-11-04" } })
		fireEvent.change(screen.getByLabelText("Place signed"), { target: { value: "Makati" } })
		await waitFor(() => expect((confirm as HTMLButtonElement).disabled).toBe(false), TIMEOUT)

		fireEvent.click(confirm)
		expect(onConfirm).toHaveBeenCalledWith([
			{
				partyIndex: 0,
				signingStatus: "pre_signed",
				signedAt: "2026-11-04",
				signedLocation: "Makati",
			},
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
	})

	it("sets everyone to Unsigned for a document type signed during the session", async () => {
		const onConfirm = vi.fn()
		render(
			<ReplaceSignerStatusDialog
				open
				fileName="Affidavit-v2.pdf"
				signers={signers}
				viewer="assigned-enp"
				unsignedOnly
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		const confirm = await screen.findByRole("button", { name: "Confirm and replace" }, TIMEOUT)
		expect(screen.queryByText("Has this person already signed the document?")).toBeNull()
		fireEvent.click(confirm)
		expect(onConfirm).toHaveBeenCalledWith([
			{ partyIndex: 0, signingStatus: "to_sign" },
			{ partyIndex: 1, signingStatus: "to_sign" },
		])
	})
})

describe("ReplaceReviewFileVersionButton signer confirmation (QUA-266)", () => {
	beforeEach(() => {
		mocks.mutateAsync.mockClear()
		mocks.upload.mockClear()
	})

	it("does not upload the new version until each signer is confirmed", async () => {
		const request = {
			id: "rev-1",
			enpId: "enp-1",
			clientId: "client-1",
			uploadLimitMb: 20,
			files: [
				{
					fileObjectId: "file-old",
					documentKey: "doc-1",
					documentType: "Deed of Sale",
					phDocumentType: null,
					documentTypeOther: null,
					clientDocumentType: null,
					clientSigningDetails: {
						mode: "pre_signed",
						partyStructure: "multiple",
						principalCapacity: "individual",
						parties: [
							{
								partyIndex: 0,
								name: "Ana Cruz",
								signingStatus: "pre_signed",
								signedAt: "2026-10-01",
								signedLocation: "Pasig",
							},
							{
								partyIndex: 1,
								name: "Ben Reyes",
								signingStatus: "pre_signed",
								signedAt: "2026-10-01",
								signedLocation: "Pasig",
							},
						],
					},
				},
			],
		} as never
		const { container } = render(
			<ReplaceReviewFileVersionButton
				request={request}
				documentKey="doc-1"
				displayName="Deed.pdf"
				viewer="assigned-enp"
			/>
		)
		const input = container.querySelector('input[type="file"]') as HTMLInputElement
		fireEvent.change(input, {
			target: { files: [new File(["x"], "Deed-v2.pdf", { type: "application/pdf" })] },
		})

		await screen.findByText("Confirm signing status", {}, TIMEOUT)
		expect(mocks.upload).not.toHaveBeenCalled()
		expect(mocks.mutateAsync).not.toHaveBeenCalled()
		expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0)

		fireEvent.click(radio("Ana Cruz", /not yet/))
		fireEvent.click(radio("Ben Reyes", /not yet/))
		fireEvent.click(screen.getByRole("button", { name: "Confirm and replace" }))

		await waitFor(
			() =>
				expect(mocks.mutateAsync).toHaveBeenCalledWith({
					id: "rev-1",
					documentKey: "doc-1",
					fileObjectId: "file-new",
					displayName: "Deed-v2.pdf",
					signerStatuses: [
						{ partyIndex: 0, signingStatus: "to_sign" },
						{ partyIndex: 1, signingStatus: "to_sign" },
					],
				}),
			TIMEOUT
		)
	})
})

describe("ReplaceSignerStatusDialog answers and quote note (QUA-266)", () => {
	it("keeps typed answers when the parent passes a new signer list while open", async () => {
		const props = {
			fileName: "Deed-v2.pdf",
			viewer: "assigned-enp" as const,
			unsignedOnly: false,
			onCancel: vi.fn(),
			onConfirm: vi.fn(),
		}
		const { rerender } = render(<ReplaceSignerStatusDialog open signers={signers} {...props} />)
		await screen.findByRole("region", { name: "Ben Reyes" }, TIMEOUT)
		fireEvent.click(radio("Ben Reyes", /not yet/))
		expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(1)

		rerender(<ReplaceSignerStatusDialog open signers={signers.map(s => ({ ...s }))} {...props} />)
		expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(1)

		rerender(<ReplaceSignerStatusDialog open={false} signers={signers} {...props} />)
		rerender(<ReplaceSignerStatusDialog open signers={signers} {...props} />)
		await screen.findByRole("region", { name: "Ben Reyes" }, TIMEOUT)
		await waitFor(
			() => expect(screen.queryAllByRole("radio", { checked: true })).toHaveLength(0),
			TIMEOUT
		)
	})

	it("tells the signer after payment that a different session needs a new quote", async () => {
		render(
			<ReplaceSignerStatusDialog
				open
				postPayment
				fileName="Deed-v2.pdf"
				signers={signers}
				viewer="client"
				unsignedOnly={false}
				onCancel={vi.fn()}
				onConfirm={vi.fn()}
			/>
		)
		expect(
			await screen.findByText(/Ask your notary to send an updated quote\./, {}, TIMEOUT)
		).toBeTruthy()
	})
})
