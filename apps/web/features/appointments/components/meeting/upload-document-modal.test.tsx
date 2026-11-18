import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { AppointmentBookedDocumentType } from "@repo/contracts"

import { UploadDocumentModal } from "./upload-document-modal"

vi.mock("@/features/legal-templates/lib/document-instrument-options", () => ({
	DOCUMENT_INSTRUMENT_OPTIONS: [{ value: "Affidavit", label: "Affidavit" }],
	DOCUMENT_INSTRUMENT_OTHER_VALUE: "other",
	isDocumentInstrumentSelectionValid: () => true,
	resolveDocumentInstrumentTitle: () => "Affidavit",
}))

vi.mock("@/core/components/document-instrument-select", () => ({
	DocumentInstrumentSelect: ({
		onSelectedChange,
	}: {
		onSelectedChange: (value: string) => void
	}) => (
		<button type="button" onClick={() => onSelectedChange("Affidavit")}>
			Choose document type
		</button>
	),
}))

vi.mock("@/features/appointments/lib/convert-file-to-pdf", () => ({
	ensureMeetingDocumentPdf: vi.fn(async (file: File) => file),
	MEETING_DOCUMENT_ACCEPT: ".pdf",
	MEETING_DOCUMENT_HINT: "Choose a PDF",
	MEETING_DOCUMENT_MAX_BYTES: 25 * 1024 * 1024,
	validateMeetingDocumentSourceFile: () => null,
}))

const bookedDocumentType = {
	id: "booked-1",
	name: "Affidavit",
	pricePhpSnapshot: 230,
} as AppointmentBookedDocumentType

describe("UploadDocumentModal ENB remarks", () => {
	it("submits nonempty remarks with the actual charged-fee persistence payload", async () => {
		const onSubmit = vi.fn().mockResolvedValue(undefined)
		render(
			<UploadDocumentModal
				open
				onOpenChange={vi.fn()}
				isSubmitting={false}
				isEnp
				consultationMode={false}
				bookedDocumentType={bookedDocumentType}
				notarizationType="enotarization"
				onSubmit={onSubmit}
			/>
		)

		const file = new File(["charged-document"], "affidavit.pdf", { type: "application/pdf" })
		const fileInput = screen.getByRole("dialog").querySelector('input[type="file"]')
		if (!fileInput) throw new Error("Upload file input missing")
		await userEvent.upload(fileInput, file)
		fireEvent.change(screen.getByLabelText(/Notarization fee \(PHP\)/), {
			target: { value: "230" },
		})
		// A charged line needs a rate or reason, and free text only behind "Other",
		// so Upload stays disabled until both are set.
		await userEvent.click(screen.getByRole("combobox", { name: "Rate or reason" }))
		await userEvent.click(await screen.findByRole("option", { name: "Other" }))
		fireEvent.change(screen.getByLabelText("Required remarks"), {
			target: { value: "  Original signed copy reviewed.\nCollected at the office.  " },
		})
		await waitFor(() => expect(screen.getByRole("button", { name: "Upload" })).toBeEnabled())
		fireEvent.submit(
			screen.getByRole("button", { name: "Upload" }).closest("form") as HTMLFormElement
		)
		await waitFor(() => expect(onSubmit).toHaveBeenCalledOnce())
		expect(onSubmit).toHaveBeenCalledWith(
			expect.objectContaining({
				file,
				documentType: "Affidavit",
				feePhp: 230,
				feeRemarks: "Original signed copy reviewed.\nCollected at the office.",
			})
		)
	})
})
