import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { SigningPartyStatusList } from "./signing-party-status-list"

describe("SigningPartyStatusList notarization mode", () => {
	it("shows a hybrid document's mode and each signer's mode", () => {
		render(
			<SigningPartyStatusList
				signingMode="live"
				notarizationMode="hybrid"
				parties={[
					{ name: "Ana Cruz", appearanceMode: "in_person" },
					{ name: "Maria Santos", role: "witness", appearanceMode: "remote" },
				]}
			/>
		)
		expect(screen.getByText("Notarization mode: Hybrid")).toBeInTheDocument()
		expect(screen.getByText("IEN")).toBeInTheDocument()
		expect(screen.getByText("REN")).toBeInTheDocument()
	})

	it("shows only the document mode on an IEN or REN document", () => {
		render(
			<SigningPartyStatusList
				signingMode="live"
				notarizationMode="remote"
				parties={[{ name: "Ana Cruz", appearanceMode: "in_person" }]}
			/>
		)
		expect(screen.getByText("Notarization mode: REN")).toBeInTheDocument()
		expect(screen.queryByText("IEN")).not.toBeInTheDocument()
	})

	it("keeps older rows without a mode unchanged", () => {
		render(<SigningPartyStatusList signingMode="live" parties={[{ name: "Ana Cruz" }]} />)
		expect(screen.queryByText(/Notarization mode/)).not.toBeInTheDocument()
	})

	it("omits a requester-only uploader from the list", () => {
		render(
			<SigningPartyStatusList
				signingMode="live"
				heading="Client signing parties"
				parties={[
					{ name: "Uploader", requesterOnly: true },
					{ name: "Sean Palacay", role: "client" },
				]}
			/>
		)
		expect(screen.queryByText(/Uploader/)).not.toBeInTheDocument()
		expect(screen.getByText(/Sean Palacay — Principal/)).toBeInTheDocument()
	})
})
