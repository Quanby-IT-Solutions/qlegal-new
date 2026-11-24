import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { QuoteLineSessionDetails } from "./quote-line-session-details"

describe("QuoteLineSessionDetails", () => {
	it("shows document type, signing status, and signer count", () => {
		render(
			<QuoteLineSessionDetails
				documentType="Affidavit of Loss"
				signingMode="live"
				expectedSessionSignerCount={4}
				sessionSignerRoles={["enp", "principal", "witness", "witness"]}
			/>
		)

		expect(screen.getByText("Document type")).toBeInTheDocument()
		expect(screen.getByText("Affidavit of Loss")).toBeInTheDocument()
		expect(screen.getByText("Signing status")).toBeInTheDocument()
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.getByText("Signers")).toBeInTheDocument()
		expect(screen.getByText("4 signers")).toBeInTheDocument()
	})

	it("shows pre-signed signer labels", () => {
		render(
			<QuoteLineSessionDetails
				documentType="Affidavit of Loss"
				signingMode="pre_signed"
				expectedSessionSignerCount={1}
				sessionSignerRoles={["enp"]}
			/>
		)

		expect(screen.getByText("Signed")).toBeInTheDocument()
		expect(screen.getByText("1 — ENP only (client already signed)")).toBeInTheDocument()
	})

	it("shows two seats for one principal and three for two client signatories", () => {
		const { rerender } = render(
			<QuoteLineSessionDetails
				documentType="Sworn Statement"
				signingMode="live"
				sessionSignerRoles={["enp", "principal"]}
			/>
		)

		expect(screen.getByText("2 — you and the principal")).toBeInTheDocument()

		rerender(
			<QuoteLineSessionDetails
				documentType="Contract Affecting Land"
				signingMode="live"
				sessionSignerRoles={["enp", "principal", "principal"]}
			/>
		)

		expect(screen.getByText("3 signers")).toBeInTheDocument()
	})

	it("labels the second pre-signed session signer as principal", () => {
		render(
			<QuoteLineSessionDetails
				documentType="Affidavit of Loss"
				signingMode="pre_signed"
				sessionSignerRoles={["enp", "witness"]}
			/>
		)

		expect(screen.getByText("2 — ENP and 1 principal")).toBeInTheDocument()
	})

	it("lists each signer name when provided", () => {
		render(
			<QuoteLineSessionDetails
				documentType="Affidavit of Loss"
				signingMode="live"
				sessionSignerRoles={["enp", "principal"]}
				signerNames={["Atty. Rivera", "Maria Cruz"]}
			/>
		)

		expect(screen.getByText("ENP — Atty. Rivera")).toBeInTheDocument()
		expect(screen.getByText("Client — Maria Cruz")).toBeInTheDocument()
		expect(screen.queryByText("2 — you and the principal")).not.toBeInTheDocument()
	})

	it("shows each party's status and the client as principal, not the ENP seat", () => {
		render(
			<QuoteLineSessionDetails
				documentType="Affidavit of Loss"
				signingMode="pre_signed"
				sessionSignerRoles={["enp"]}
				signerNames={["New Testing"]}
				parties={[
					{
						name: "clients Testing",
						role: "enp",
						signingStatus: "pre_signed",
						signedAt: "2026-10-01",
						signedLocation: "Manila",
					},
					{
						name: "Ana Reyes",
						role: "witness",
						signingStatus: "to_sign",
						signedAt: null,
						signedLocation: null,
					},
				]}
			/>
		)

		expect(screen.getByText(/clients Testing — Principal — Manila/)).toBeInTheDocument()
		expect(screen.getByText("Pre-signed")).toBeInTheDocument()
		expect(screen.getByText(/Ana Reyes — Witness/)).toBeInTheDocument()
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.queryByText("ENP — New Testing")).not.toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
	})

	it("hides signing details for consultation quotes", () => {
		render(<QuoteLineSessionDetails documentType="Affidavit of Loss" showSigningDetails={false} />)

		expect(screen.getByText("Affidavit of Loss")).toBeInTheDocument()
		expect(screen.queryByText("Signing status")).not.toBeInTheDocument()
		expect(screen.queryByText("Signers")).not.toBeInTheDocument()
	})
})
