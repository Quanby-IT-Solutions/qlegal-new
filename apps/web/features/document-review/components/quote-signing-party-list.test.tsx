import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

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
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.getAllByText(/Pre-signed|Unsigned/)).toHaveLength(2)
	})

	it("lets the ENP change each party's Pre-signed or Unsigned status", async () => {
		const user = userEvent.setup()
		const onPartySigningStatusChange = vi.fn()
		render(
			<QuoteSigningPartyList
				parties={[
					{ ...principal, signingStatus: "pre_signed", signedAt: "2026-10-01" },
					{ ...witness, signingStatus: "pre_signed", signedAt: "2026-10-01" },
				]}
				signingMode="pre_signed"
				expectedSessionSignerCount={2}
				partyStructure="multiple"
				editable
				onPartySigningStatusChange={onPartySigningStatusChange}
			/>
		)

		await user.click(screen.getByRole("combobox", { name: /Signing status for Ana/i }))
		await user.click(await screen.findByRole("option", { name: "Unsigned" }))
		expect(onPartySigningStatusChange).toHaveBeenCalledWith(1, "to_sign")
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

	it("does not show a second Pre-signed control when only one party signs (requester-only uploader)", () => {
		render(
			<QuoteSigningPartyList
				parties={[
					{ ...principal, name: "Uploader Only", requesterOnly: true, signingStatus: null },
					{
						...witness,
						role: "client",
						signingStatus: "pre_signed",
						signedAt: "2026-10-01",
					},
				]}
				signingMode="pre_signed"
				expectedSessionSignerCount={2}
				partyStructure="multiple"
				editable
				onPartySigningStatusChange={vi.fn()}
			/>
		)

		expect(screen.queryByText(/Uploader Only/)).not.toBeInTheDocument()
		expect(screen.getByText(/Ana L\. Reyes — Principal/)).toBeInTheDocument()
		expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
	})

	it("hides a requester-only uploader and keeps status callbacks on the original party index", async () => {
		const user = userEvent.setup()
		const onPartySigningStatusChange = vi.fn()
		render(
			<QuoteSigningPartyList
				parties={[
					{ ...principal, name: "Uploader Only", requesterOnly: true, signingStatus: null },
					{
						...witness,
						role: "client",
						signingStatus: "pre_signed",
						signedAt: "2026-10-01",
					},
					{
						...witness,
						name: "Second Signer",
						firstName: "Second",
						middleName: null,
						lastName: "Signer",
						role: "witness",
						signingStatus: "pre_signed",
						signedAt: "2026-10-02",
					},
				]}
				signingMode="pre_signed"
				expectedSessionSignerCount={3}
				partyStructure="multiple"
				editable
				onPartySigningStatusChange={onPartySigningStatusChange}
			/>
		)

		expect(screen.queryByText(/Uploader Only/)).not.toBeInTheDocument()
		expect(screen.getByText(/Ana L\. Reyes — Principal/)).toBeInTheDocument()

		await user.click(screen.getByRole("combobox", { name: /Signing status for Ana/i }))
		await user.click(await screen.findByRole("option", { name: "Unsigned" }))
		expect(onPartySigningStatusChange).toHaveBeenCalledWith(1, "to_sign")
	})

	it("counts only signing parties in the mismatch warning when the uploader is requester-only", () => {
		render(
			<QuoteSigningPartyList
				parties={[
					{ ...principal, requesterOnly: true },
					{ ...witness, role: "client", signedAt: null },
				]}
				signingMode="live"
				expectedSessionSignerCount={4}
			/>
		)

		expect(screen.getByRole("status")).toHaveTextContent(
			"The client listed 1 signing party, which calls for 2 session signers. This quote is set to 4."
		)
		expect(screen.queryByText(/Juan P\. dela Cruz/)).not.toBeInTheDocument()
	})
})
