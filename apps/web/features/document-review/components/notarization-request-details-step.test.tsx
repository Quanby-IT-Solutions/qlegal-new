import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DOCUMENT_INSTRUMENT_OPTIONS } from "@/features/legal-templates/lib/document-instrument-options"

import {
	createInitialNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
import {
	CLIENT_SIGNING_STATUS_INSTRUCTIONS,
	CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE,
} from "./client-signing-status-instructions"
import { NotarizationRequestDetailsStep } from "./notarization-request-details-step"

vi.mock("@/features/legal-templates/components/copy-request-verification-form-dialog", () => ({
	CopyRequestVerificationFormDialog: ({ open }: { open: boolean }) =>
		open ? <div role="heading">Fill out Copy Request</div> : null,
}))

function Harness({ showErrors = false }: { showErrors?: boolean }) {
	const [details, setDetails] = useState<NotarizationDocumentDetails>(
		createInitialNotarizationDocumentDetails()
	)
	return (
		<NotarizationRequestDetailsStep
			documents={[{ fileObjectId: "file-1", displayName: "deed.pdf" }]}
			detailsByFile={{ "file-1": details }}
			onDocumentChange={(_fileObjectId, value) => setDetails(value)}
			scheduledNotarizationAt="2099-11-01T10:00"
			onScheduleChange={() => {}}
			notarizationType="acknowledgment"
			showErrors={showErrors}
		/>
	)
}

describe("NotarizationRequestDetailsStep document type", () => {
	beforeEach(() => {
		Element.prototype.scrollIntoView = vi.fn()
	})

	it("opens the same Document Type list as ENP Send quote, in order", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		await user.click(screen.getByRole("combobox", { name: "Document type" }))
		const options = await screen.findAllByRole("option")

		expect(options.map(option => option.textContent?.trim())).toEqual(
			DOCUMENT_INSTRUMENT_OPTIONS.map(option => option.label)
		)
		expect(screen.queryByText(/Loading your notary/i)).not.toBeInTheDocument()
	})

	it("shows the Client Signing Status instructions with the exact copy", () => {
		render(<Harness />)

		expect(screen.getByText(CLIENT_SIGNING_STATUS_INSTRUCTIONS_TITLE)).toBeInTheDocument()
		for (const paragraph of CLIENT_SIGNING_STATUS_INSTRUCTIONS) {
			expect(screen.getByText(paragraph)).toBeInTheDocument()
		}
		expect(CLIENT_SIGNING_STATUS_INSTRUCTIONS).toEqual([
			"The Electronic Notary Public (ENP) will review your signing status and verify whether the selected document type is correct. If a correction is needed, the ENP will update the document type accordingly.",
			"Once your payment is confirmed, the ENP may upload the corrected document for your review and signature. After signing, the document can proceed to notarization.",
		])
	})

	it("tells the client a Jurat must be unsigned", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		await user.click(screen.getByRole("combobox", { name: "Document type" }))
		await user.click(await screen.findByRole("option", { name: "Affidavit of Loss" }))
		expect(screen.queryByText(/must be unsigned/i)).not.toBeInTheDocument()

		await user.click(screen.getByRole("combobox", { name: "Notarial act" }))
		await user.click(await screen.findByRole("option", { name: "Jurat" }))
		expect(screen.getByText("Jurat must be unsigned")).toBeInTheDocument()
		expect(screen.getByText(/signed in front of the notary/i)).toBeInTheDocument()
	})

	it("shows a required name after Other and a validation error when it is empty", async () => {
		const user = userEvent.setup()
		render(<Harness showErrors />)

		fireEvent.change(screen.getByLabelText("Purpose of notarization or notarial request"), {
			target: { value: "Bank requirement" },
		})
		await user.click(screen.getByRole("combobox", { name: "Document type" }))
		await user.click(await screen.findByRole("option", { name: "Other" }))

		const name = screen.getByLabelText("Document type name")
		expect(name).toBeRequired()
		expect(name).toBeInvalid()
		expect(screen.getByRole("alert")).toHaveTextContent("This field is required.")

		fireEvent.change(name, { target: { value: "   " } })
		expect(name).toBeInvalid()
		expect(screen.getByRole("alert")).toHaveTextContent("This field is required.")
	})

	it("highlights every empty required field with a red border message on showErrors", () => {
		render(<Harness showErrors />)

		const purpose = screen.getByLabelText("Purpose of notarization or notarial request")
		const documentType = screen.getByRole("combobox", { name: "Document type" })
		expect(purpose).toBeInvalid()
		expect(documentType).toHaveAttribute("aria-invalid", "true")
		const alerts = screen.getAllByRole("alert")
		expect(alerts.map(node => node.textContent)).toEqual([
			"This field is required.",
			"This field is required.",
		])
	})

	it("opens the Copy Request fill-out form when Certified True Copy is selected", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		expect(screen.queryByRole("button", { name: "Fill out Form" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("radio", { name: /Notarial Request/i }))
		expect(screen.getByRole("button", { name: "Fill out Form" })).toBeInTheDocument()
		expect(screen.getByText(/uploaded the notarized document/i)).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Fill out Form" }))
		expect(
			await screen.findByRole("heading", { name: "Fill out Copy Request" })
		).toBeInTheDocument()
	})
})
