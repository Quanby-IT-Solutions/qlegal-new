import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { DOCUMENT_INSTRUMENT_OPTIONS } from "@/features/legal-templates/lib/document-instrument-options"

import {
	createInitialNotarizationDocumentDetails,
	type NotarizationDocumentDetails,
} from "../lib/notarization-request-details"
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

	it("tells the client an affidavit must be unsigned", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		await user.click(screen.getByRole("combobox", { name: "Document type" }))
		await user.click(await screen.findByRole("option", { name: "Affidavit of Loss" }))

		expect(screen.getByText("Your selected document type must be unsigned")).toBeInTheDocument()
		expect(screen.getByText(/Upload this document without a signature/i)).toBeInTheDocument()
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
		expect(screen.getByRole("alert")).toHaveTextContent("Enter the name of your document type.")

		fireEvent.change(name, { target: { value: "   " } })
		expect(screen.getByRole("alert")).toHaveTextContent("Enter the name of your document type.")
	})

	it("opens the Copy Request fill-out form when Certified True Copy is selected", async () => {
		const user = userEvent.setup()
		render(<Harness />)

		expect(screen.queryByRole("button", { name: "Fill out Form" })).not.toBeInTheDocument()

		await user.click(screen.getByRole("radio", { name: /Notarial Request/i }))
		expect(screen.getByRole("button", { name: "Fill out Form" })).toBeInTheDocument()
		expect(screen.getByText(/letter preview updates as you type/i)).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Fill out Form" }))
		expect(
			await screen.findByRole("heading", { name: "Fill out Copy Request" })
		).toBeInTheDocument()
	})
})
