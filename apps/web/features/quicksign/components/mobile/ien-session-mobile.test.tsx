import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { IenDocumentStep } from "../../lib/ien-enp-signing-steps"
import {
	IenSessionCompletedMobileCard,
	IenSessionMobileFooter,
	IenSessionMobileHeader,
	IenSessionMobileStepProgress,
} from "./ien-session-mobile"

afterEach(cleanup)

const steps: IenDocumentStep[] = [
	{ key: "witnesses", label: "Witnesses", state: "done", hint: "Signers saved" },
	{ key: "plot", label: "Plot fields", state: "current", hint: "Plot the fields" },
	{ key: "parties", label: "Parties sign", state: "locked", hint: "Plot fields first" },
	{ key: "enp", label: "ENP seal", state: "locked", hint: "After parties sign" },
]

describe("IenSessionMobileHeader", () => {
	it("keeps Cancel in the ⋯ overflow, not on the page", async () => {
		const user = userEvent.setup()
		const onBack = vi.fn()
		render(
			<IenSessionMobileHeader
				title="IEN Session"
				description="Performing in-person electronic notarization with the principal."
				onBack={onBack}
				options={<button type="button">Cancel</button>}
			/>
		)
		expect(screen.getByRole("heading", { name: "IEN Session" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()
		expect(
			screen.queryByText("Performing in-person electronic notarization with the principal.")
		).not.toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Back" }))
		expect(onBack).toHaveBeenCalledTimes(1)

		await user.click(screen.getByRole("button", { name: "More actions" }))
		const options = await screen.findByTestId("ien-session-mobile-options")
		expect(within(options).getByRole("button", { name: "Cancel" })).toBeInTheDocument()
	})

	it("shows the page subtitle from the info control", async () => {
		const user = userEvent.setup()
		render(
			<IenSessionMobileHeader
				title="IEN Session"
				description="Performing in-person electronic notarization with the principal."
				onBack={vi.fn()}
				options={null}
			/>
		)
		await user.click(screen.getByRole("button", { name: "About this page" }))
		expect(
			await screen.findByText("Performing in-person electronic notarization with the principal.")
		).toBeInTheDocument()
	})
})

describe("IenSessionMobileStepProgress", () => {
	it("shows Step N of 4 and opens the steps sheet with the real hints", async () => {
		const user = userEvent.setup()
		const onSelectStage = vi.fn()
		render(
			<IenSessionMobileStepProgress steps={steps} activeIndex={1} onSelectStage={onSelectStage} />
		)
		const trigger = screen.getByTestId("ien-mobile-step-progress")
		expect(trigger).toHaveTextContent("Step 2 of 4 · Plot fields")

		await user.click(trigger)
		const list = await screen.findByRole("list", { name: "Session steps" })
		for (const hint of [
			"Signers saved",
			"Plot the fields",
			"Plot fields first",
			"After parties sign",
		]) {
			expect(within(list).getByText(hint)).toBeInTheDocument()
		}
		const buttons = within(list).getAllByRole("button")
		expect(buttons[2]).toBeDisabled()
		expect(buttons[3]).toBeDisabled()
		expect(buttons[1]).toHaveAttribute("aria-current", "step")

		await user.click(buttons[0]!)
		expect(onSelectStage).toHaveBeenCalledWith("witnesses")
	})
})

describe("IenSessionMobileFooter", () => {
	it("renders the step actions, their disabled state and the hint", async () => {
		const user = userEvent.setup()
		const onAction = vi.fn()
		render(
			<IenSessionMobileFooter
				footer={{
					status: null,
					hint: "Place a signature field first.",
					actions: [
						{
							key: "place-field",
							label: "Place signature field",
							variant: "outline",
							disabled: false,
						},
						{
							key: "continue-to-parties",
							label: "Continue to parties sign",
							variant: "default",
							disabled: true,
						},
					],
				}}
				onAction={onAction}
			/>
		)
		const footer = screen.getByTestId("ien-mobile-footer")
		expect(footer).toHaveAttribute("data-placement", "fixed")
		expect(within(footer).getByRole("button", { name: /Continue to parties sign/ })).toBeDisabled()
		expect(within(footer).getByText("Place a signature field first.")).toBeInTheDocument()

		await user.click(within(footer).getByRole("button", { name: "Place signature field" }))
		expect(onAction).toHaveBeenCalledWith("place-field")
	})

	it("renders an optional peek row above the status", () => {
		render(
			<IenSessionMobileFooter
				footer={{ status: "Signing links sent", hint: null, actions: [] }}
				onAction={vi.fn()}
				peek={<button type="button">Documents</button>}
			/>
		)
		const footer = screen.getByTestId("ien-mobile-footer")
		expect(within(footer).getByRole("button", { name: "Documents" })).toBeInTheDocument()
		expect(within(footer).getByRole("status")).toHaveTextContent("Signing links sent")
	})
})

describe("IenSessionCompletedMobileCard", () => {
	it("shows Completed, Synced to notarial book, the Notarized chip and the principal", () => {
		render(<IenSessionCompletedMobileCard principalName="clients Testing" />)
		const card = screen.getByTestId("ien-session-completed-mobile")
		expect(within(card).getByText("Completed")).toBeInTheDocument()
		expect(within(card).getByText("Synced to notarial book")).toBeInTheDocument()
		expect(within(card).getByText("Notarized")).toBeInTheDocument()
		expect(within(card).getByText("Principal")).toBeInTheDocument()
		expect(within(card).getByText("clients Testing")).toBeInTheDocument()
		expect(
			screen.queryByText(/Download the sealed PDFs below or return to Appointments/)
		).not.toBeInTheDocument()
	})
})
