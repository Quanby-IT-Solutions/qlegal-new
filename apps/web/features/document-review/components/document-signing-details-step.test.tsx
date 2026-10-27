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

	it("asks for a witness email on additional parties and not the principal", () => {
		render(
			<DocumentSigningDetailsStep
				sessionMode="remote"
				clientEmail="client@example.com"
				value={{
					mode: "live",
					partyStructure: "multiple",
					principalCapacity: "individual",
					parties: [
						{ ...createEmptyParty(0), name: "Clarence Vega" },
						{ ...createEmptyParty(1), name: "Ana Cruz" },
					],
				}}
				onChange={vi.fn()}
			/>
		)

		expect(screen.getByLabelText("Witness email")).toBeInTheDocument()
		expect(screen.getAllByLabelText(/email/i)).toHaveLength(1)
		expect(screen.getByRole("alert")).toHaveTextContent("Party 2: enter the witness email.")
	})
})
