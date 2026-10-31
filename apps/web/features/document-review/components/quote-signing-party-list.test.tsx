import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { formatQuoteSigningPartyDate, QuoteSigningPartyList } from "./quote-signing-party-list"

const principal = {
	name: "Juan dela Cruz",
	firstName: "Juan",
	middleName: "P.",
	lastName: "dela Cruz",
	suffix: null,
	signedAt: null,
	signedLocation: "Quezon City",
}

const witness = {
	name: "Ana Reyes",
	firstName: "Ana",
	middleName: "L.",
	lastName: "Reyes",
	suffix: null,
	signedAt: "2026-10-01",
	signedLocation: "Makati",
}

describe("QuoteSigningPartyList", () => {
	it("lists composed name, role, and place of signing as read-only text", () => {
		render(
			<QuoteSigningPartyList
				parties={[principal, witness]}
				signingMode="live"
				expectedSessionSignerCount={3}
			/>
		)

		expect(screen.getByText("Juan P. dela Cruz — Principal — Quezon City")).toBeInTheDocument()
		expect(screen.getByText("Ana L. Reyes — Witness — Makati")).toBeInTheDocument()
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
		expect(screen.queryByRole("status")).not.toBeInTheDocument()
	})

	it("adds the signed date for pre-signed parties", () => {
		render(
			<QuoteSigningPartyList
				parties={[{ ...principal, signedAt: "2026-10-01" }, witness]}
				signingMode="pre_signed"
				expectedSessionSignerCount={2}
			/>
		)

		const signedOn = formatQuoteSigningPartyDate("2026-10-01")
		expect(
			screen.getByText(`Juan P. dela Cruz — Principal — Quezon City — ${signedOn}`)
		).toBeInTheDocument()
		expect(screen.getByText(`Ana L. Reyes — Witness — Makati — ${signedOn}`)).toBeInTheDocument()
	})

	it("labels an added client and a legacy ENP party as Witness", () => {
		render(
			<QuoteSigningPartyList
				parties={[
					principal,
					{ ...witness, role: "client", name: "ignored", signedAt: null },
					{
						name: "Atty. Reyes",
						role: "enp",
						signedAt: null,
						signedLocation: "Manila",
					},
				]}
				signingMode="live"
				expectedSessionSignerCount={3}
			/>
		)

		expect(screen.getByText("Ana L. Reyes — Client — Makati")).toBeInTheDocument()
		expect(screen.getByText("Atty. Reyes — Witness — Manila")).toBeInTheDocument()
	})

	it("shows each party's signing status to the ENP and leaves older rows blank", () => {
		render(
			<QuoteSigningPartyList
				parties={[
					{ ...principal, signingStatus: "pre_signed", signedAt: "2026-10-01" },
					{ ...witness, signingStatus: "to_sign", signedAt: null, signedLocation: null },
					{ ...witness, name: "Older Row", signedAt: null },
				]}
				signingMode="pre_signed"
				expectedSessionSignerCount={3}
			/>
		)

		expect(screen.getByText("Pre-signed")).toBeInTheDocument()
		expect(screen.getByText("To sign (signs during session)")).toBeInTheDocument()
		expect(screen.getAllByText(/Pre-signed|To sign/)).toHaveLength(2)
	})

	it("warns when the quote signer count leaves the client party list, without a form control", () => {
		render(
			<QuoteSigningPartyList
				parties={[principal]}
				signingMode="live"
				expectedSessionSignerCount={4}
			/>
		)

		expect(screen.getByRole("status")).toHaveTextContent(
			"The client listed 1 signing party, which calls for 2 session signers. This quote is set to 4."
		)
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
		expect(screen.queryByRole("button")).not.toBeInTheDocument()
	})
})
