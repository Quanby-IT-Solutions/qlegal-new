import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { IenAttestationPrompt } from "./ien-attestation-prompt"

describe("IenAttestationPrompt", () => {
	it("shows backend resolved text instead of the generic fallback", () => {
		render(
			<IenAttestationPrompt
				role="principal"
				notarizationType="jurat"
				attestationText="Resolved jurat statement from the API"
				acknowledged={false}
				onAcknowledgedChange={() => undefined}
			/>
		)

		expect(screen.getByText("Resolved jurat statement from the API")).toBeInTheDocument()
	})

	it("keeps the visible statement after the signer checks the box", () => {
		const { rerender } = render(
			<IenAttestationPrompt
				role="enp"
				attestationText="Original saved template"
				acknowledged={false}
				onAcknowledgedChange={() => undefined}
			/>
		)

		expect(screen.getByText("Original saved template")).toBeInTheDocument()

		rerender(
			<IenAttestationPrompt
				role="enp"
				attestationText="Original saved template"
				acknowledged
				onAcknowledgedChange={() => undefined}
			/>
		)
		rerender(
			<IenAttestationPrompt
				role="enp"
				attestationText="A newer template that must not replace the snapshot"
				acknowledged
				onAcknowledgedChange={() => undefined}
			/>
		)

		expect(screen.getByText("Original saved template")).toBeInTheDocument()
		expect(
			screen.queryByText("A newer template that must not replace the snapshot")
		).not.toBeInTheDocument()
	})
})
