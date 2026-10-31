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

	it("asks for a role, full name, and role-specific email on additional parties", () => {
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
		expect(screen.getByLabelText("Full name")).toBeInTheDocument()
		expect(screen.queryByLabelText("First name")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Last name")).not.toBeInTheDocument()
		expect(screen.queryByText("ENP")).not.toBeInTheDocument()
		expect(screen.getByText("Client")).toBeInTheDocument()
		expect(screen.getByText("Witness")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove additional party 2" })).toBeInTheDocument()
		expect(screen.getByLabelText("Witness email")).toBeInTheDocument()
		expect(screen.getAllByLabelText(/email/i)).toHaveLength(1)
		expect(screen.getByRole("alert")).toHaveTextContent("Party 2: enter the witness email.")
	})

	it("stores a full name and labels the email for the selected role", () => {
		const onChange = vi.fn()
		const { rerender } = render(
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
							name: "Juan",
							email: "juan@example.com",
							signedLocation: "Quezon City",
						},
					],
				}}
				onChange={onChange}
			/>
		)

		fireEvent.change(screen.getByLabelText("Full name"), { target: { value: "Juan Cruz" } })
		expect(onChange).toHaveBeenCalledWith(
			expect.objectContaining({
				parties: expect.arrayContaining([
					expect.objectContaining({ name: "Clarence Vega" }),
					expect.objectContaining({ name: "Juan Cruz", role: "witness" }),
				]),
			})
		)

		fireEvent.click(screen.getByText("Client"))
		expect(onChange).toHaveBeenCalledWith(
			expect.objectContaining({
				parties: expect.arrayContaining([
					expect.objectContaining({ role: "client", email: "juan@example.com" }),
				]),
			})
		)

		rerender(
			<DocumentSigningDetailsStep
				sessionMode="remote"
				value={{
					mode: "live",
					partyStructure: "multiple",
					principalCapacity: "individual",
					parties: [
						{ ...createEmptyParty(0), name: "Clarence Vega" },
						{
							...createEmptyParty(1),
							name: "Juan Cruz",
							role: "client",
							email: "juan@example.com",
						},
					],
				}}
				onChange={onChange}
			/>
		)
		expect(screen.getByLabelText("Client email")).toBeInTheDocument()
		expect(screen.queryByLabelText("Witness email")).not.toBeInTheDocument()
	})
})
