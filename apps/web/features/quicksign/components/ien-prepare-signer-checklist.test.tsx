import { fireEvent, render, screen } from "@testing-library/react"
import { useState } from "react"
import { describe, expect, it } from "vitest"

import { IenPrepareSignerChecklist } from "./ien-prepare-signer-checklist"
import {
	IEN_PREPARE_SAVE_SIGNERS_HINT,
	quoteSignersFromChecklistSelection,
	buildIenPrepareChecklistRows,
	shouldDisableIenPreparePlot,
} from "../lib/ien-prepare-signer-checklist"

const mixedParties = [
	{
		partyIndex: 0,
		name: "chano montesor",
		email: "chano@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 1,
		name: "Invited Live",
		firstName: "Invited",
		lastName: "Live",
		email: "ben@example.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 2,
		name: "Ana Viewer",
		email: "ana@example.com",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-01",
		signedLocation: "Quezon City",
	},
]

const defaultSelected = ["chano@example.com", "ben@example.com", "ana@example.com"]

function ChecklistHarness() {
	const [selected, setSelected] = useState(defaultSelected)
	const [saved, setSaved] = useState(false)
	const plotDisabled = shouldDisableIenPreparePlot({
		signingMode: "pre_signed",
		uploadPartyCount: mixedParties.length,
		signersConfirmed: saved,
		dirty: !saved,
	})
	return (
		<div>
			<IenPrepareSignerChecklist
				parties={mixedParties}
				sessionEnp={{ firstName: "Christian", lastName: "ENP", email: "enp@example.com" }}
				selectedEmails={selected}
				onSelectedEmailsChange={next => {
					setSelected(next)
					setSaved(false)
				}}
			/>
			<button type="button" onClick={() => setSaved(true)}>
				Save signers
			</button>
			<button type="button" disabled={plotDisabled}>
				Plot signature
			</button>
			{plotDisabled ? <p>{IEN_PREPARE_SAVE_SIGNERS_HINT}</p> : null}
			<p data-testid="payload-viewers">
				{quoteSignersFromChecklistSelection(
					buildIenPrepareChecklistRows({
						parties: mixedParties,
						signingMode: "pre_signed",
						sessionEnp: { firstName: "Christian", lastName: "ENP", email: "enp@example.com" },
						selectedEmails: selected,
					})
				).presignedViewers.map(viewer => viewer.email).join(",")}
			</p>
		</div>
	)
}

describe("IenPrepareSignerChecklist", () => {
	it("renders a presigned checkbox, lets the ENP toggle it without counting toward the cap, and keeps Plot locked until save", () => {
		render(<ChecklistHarness />)

		expect(screen.getByText("Presigned")).toBeInTheDocument()
		expect(screen.getByText("Viewer \u00b7 Presigned")).toBeInTheDocument()
		expect(screen.getByText(/Quezon City/)).toBeInTheDocument()
		expect(screen.getByText(/Presigned parties stay viewers and do not count/)).toBeInTheDocument()

		const chano = screen.getByRole("checkbox", { name: /Select chano montesor as a signer/i })
		const ana = screen.getByRole("checkbox", { name: /Include Ana Viewer as a viewer/i })
		expect(chano).toBeChecked()
		expect(ana).toBeChecked()
		expect(screen.getByTestId("payload-viewers")).toHaveTextContent("ana@example.com")

		fireEvent.click(ana)
		expect(ana).not.toBeChecked()
		expect(screen.getByTestId("payload-viewers")).toHaveTextContent("")

		// Cap is ENP + 2 to_sign. Re-including the presigned viewer must still work.
		fireEvent.click(ana)
		expect(ana).toBeChecked()
		expect(screen.getByTestId("payload-viewers")).toHaveTextContent("ana@example.com")

		fireEvent.click(chano)
		expect(chano).not.toBeChecked()

		const plot = screen.getByRole("button", { name: "Plot signature" })
		expect(plot).toBeDisabled()
		expect(screen.getByText("Save signers first")).toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: "Save signers" }))
		expect(plot).not.toBeDisabled()
	})

	it("stacks parties in a column without a horizontal scroller", () => {
		const { getByTestId } = render(
			<IenPrepareSignerChecklist
				parties={mixedParties}
				sessionEnp={{ firstName: "Christian", lastName: "ENP", email: "enp@example.com" }}
				selectedEmails={defaultSelected}
				onSelectedEmailsChange={() => {}}
			/>
		)
		const root = getByTestId("ien-prepare-signer-checklist")
		expect(root.className).toContain("overflow-x-hidden")
		expect(root.querySelector("ul")?.className).toContain("flex-col")
		expect(root.className).not.toContain("overflow-x-auto")
		expect(root.className).not.toContain("whitespace-nowrap")
	})
})
