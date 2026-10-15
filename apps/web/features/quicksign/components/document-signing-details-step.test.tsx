import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { DocumentSigningDetailsStep } from "./document-signing-details-step"

const liveValue = {
	mode: "live" as const,
	partyStructure: "individual" as const,
	parties: [{ partyIndex: 0, name: "Juan Dela Cruz", signedAt: null, signedLocation: null }],
}

describe("DocumentSigningDetailsStep", () => {
	it("does not ask live-signing users for historical date or location", () => {
		render(
			<DocumentSigningDetailsStep value={liveValue} onChange={vi.fn()} onValidityChange={vi.fn()} />
		)

		expect(screen.getByText("Captured during signing")).toBeInTheDocument()
		expect(screen.queryByLabelText("Date document was signed")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Location of party when signed")).not.toBeInTheDocument()
	})

	it("shows required pre-signed fields and adds ordered party rows", () => {
		const onChange = vi.fn()
		const view = render(
			<DocumentSigningDetailsStep
				value={liveValue}
				onChange={onChange}
				onValidityChange={vi.fn()}
			/>
		)

		fireEvent.click(screen.getByLabelText("Pre-signed"))
		expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ mode: "pre_signed" }))
		view.rerender(
			<DocumentSigningDetailsStep
				value={{ ...liveValue, mode: "pre_signed" }}
				onChange={onChange}
				onValidityChange={vi.fn()}
			/>
		)
		expect(screen.getByLabelText("Date document was signed")).toBeInTheDocument()
		expect(screen.getByLabelText("Location of party when signed")).toBeInTheDocument()
		expect(screen.getByLabelText("Name of signatory")).toBeInTheDocument()
	})
})
