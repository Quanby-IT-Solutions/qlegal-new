import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { createEmptyParty } from "../lib/document-signing-details"
import { DocumentSigningDetailsStep } from "./document-signing-details-step"

describe("DocumentSigningDetailsStep", () => {
	it("renders representative capacity in the client upload dialog", () => {
		const onChange = vi.fn()

		render(
			<DocumentSigningDetailsStep
				value={{
					mode: "live",
					partyStructure: "individual",
					principalCapacity: "individual",
					parties: [createEmptyParty(0)],
				}}
				onChange={onChange}
			/>
		)

		expect(screen.getByText("Representative capacity")).toBeInTheDocument()
		fireEvent.click(screen.getByText("Representative capacity"))
		expect(onChange).toHaveBeenCalledWith(
			expect.objectContaining({ principalCapacity: "representative" })
		)
	})

	it("shows the attached document name", () => {
		render(
			<DocumentSigningDetailsStep
				documentName="Affidavit.pdf"
				value={{
					mode: "live",
					partyStructure: "individual",
					principalCapacity: "individual",
					parties: [createEmptyParty(0)],
				}}
				onChange={vi.fn()}
			/>
		)

		expect(screen.getByText("Affidavit.pdf")).toBeInTheDocument()
		expect(screen.getByText("Document status")).toBeInTheDocument()
		expect(screen.getByText("Who is signing?")).toBeInTheDocument()
	})

	it("does not show historical signing fields for live signing", () => {
		render(
			<DocumentSigningDetailsStep
				value={{
					mode: "live",
					partyStructure: "individual",
					principalCapacity: "individual",
					parties: [createEmptyParty(0)],
				}}
				onChange={vi.fn()}
			/>
		)

		expect(screen.getByText(/captured during the notarization session/i)).toBeInTheDocument()
		expect(screen.queryByLabelText("Date document was signed")).not.toBeInTheDocument()
	})
})
