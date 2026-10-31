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

	it("keeps the signing date for the session and does not ask where a live document will be signed", () => {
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

		expect(screen.queryByLabelText("Place of signing (city / province)")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Location where this was signed")).not.toBeInTheDocument()
		expect(screen.queryByText(/printed in the notarial register/i)).not.toBeInTheDocument()
		expect(screen.getByText(/captured during the notarization session/i)).toBeInTheDocument()
		expect(screen.queryByLabelText("Date document was signed")).not.toBeInTheDocument()
	})

	it("labels the place as where a pre-signed document was signed", () => {
		render(
			<DocumentSigningDetailsStep
				value={{
					mode: "pre_signed",
					partyStructure: "individual",
					principalCapacity: "individual",
					parties: [createEmptyParty(0)],
				}}
				onChange={vi.fn()}
			/>
		)

		expect(screen.getByLabelText("Location where this was signed")).toBeInTheDocument()
		expect(screen.getByLabelText("Date document was signed")).toBeInTheDocument()
		expect(screen.queryByLabelText("Place of signing (city / province)")).not.toBeInTheDocument()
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
						{ ...createEmptyParty(0), name: "Clarence Vega", signedLocation: "Manila" },
						{
							...createEmptyParty(1),
							firstName: "Ana",
							lastName: "Cruz",
							signedLocation: "Quezon City",
						},
					],
				}}
				onChange={vi.fn()}
			/>
		)

		expect(screen.getByLabelText("Principal name")).toHaveAttribute("readonly")
		expect(screen.getByLabelText("First name")).toBeInTheDocument()
		expect(screen.getByLabelText("Last name")).toBeInTheDocument()
		expect(screen.queryByLabelText("Additional party 2 name")).not.toBeInTheDocument()
		expect(screen.getByLabelText("Witness email")).toBeInTheDocument()
		expect(screen.getAllByLabelText(/email/i)).toHaveLength(1)
		expect(screen.getByRole("alert")).toHaveTextContent("Party 2: enter the witness email.")
	})

	it("composes an additional party's name from first and last", () => {
		const onChange = vi.fn()
		render(
			<DocumentSigningDetailsStep
				sessionMode="remote"
				value={{
					mode: "live",
					partyStructure: "multiple",
					principalCapacity: "individual",
					parties: [
						{ ...createEmptyParty(0), name: "Clarence Vega", signedLocation: "Manila" },
						{
							...createEmptyParty(1),
							firstName: "Juan",
							email: "juan@example.com",
							signedLocation: "Quezon City",
						},
					],
				}}
				onChange={onChange}
			/>
		)

		fireEvent.change(screen.getByLabelText("Last name"), { target: { value: "Cruz" } })
		expect(onChange).toHaveBeenCalledWith(
			expect.objectContaining({
				parties: expect.arrayContaining([
					expect.objectContaining({ name: "Clarence Vega" }),
					expect.objectContaining({ firstName: "Juan", lastName: "Cruz", name: "Juan Cruz" }),
				]),
			})
		)
	})
})
