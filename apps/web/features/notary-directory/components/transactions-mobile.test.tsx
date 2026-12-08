import { Calendar03Icon, CreditCardIcon } from "@hugeicons/core-free-icons"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import {
	EnpBookButtons,
	EnpUploadSheet,
	TransactionActionTile,
	TransactionPolicyDisclosure,
} from "./transactions-mobile"

const POLICIES = [
	{ icon: CreditCardIcon, tone: "navy" as const, title: "Payment Policy", body: "Pay first." },
	{
		icon: Calendar03Icon,
		tone: "crimson" as const,
		title: "Cancellation Policy",
		body: "Fees are non-refundable.",
	},
]

describe("TransactionPolicyDisclosure", () => {
	it("is collapsed by default and expands to both policies with their full text", () => {
		render(<TransactionPolicyDisclosure items={POLICIES} />)
		const toggle = screen.getByRole("button", { name: "Payment & cancellation policy" })
		expect(toggle).toHaveAttribute("aria-expanded", "false")
		expect(screen.getByText("Pay first.")).not.toBeVisible()

		fireEvent.click(toggle)
		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(screen.getByText("Payment Policy")).toBeVisible()
		expect(screen.getByText("Pay first.")).toBeVisible()
		expect(screen.getByText("Cancellation Policy")).toBeVisible()
		expect(screen.getByText("Fees are non-refundable.")).toBeVisible()

		fireEvent.click(toggle)
		expect(toggle).toHaveAttribute("aria-expanded", "false")
	})
})

describe("TransactionActionTile", () => {
	it("is a labelled button that runs its action", () => {
		const onClick = vi.fn()
		render(
			<TransactionActionTile icon={CreditCardIcon} label="Notarial Request" onClick={onClick} />
		)
		fireEvent.click(screen.getByRole("button", { name: "Notarial Request" }))
		expect(onClick).toHaveBeenCalledTimes(1)
	})
})

describe("EnpUploadSheet", () => {
	function renderSheet() {
		const actions = { client: vi.fn(), self: vi.fn(), signing: vi.fn() }
		render(
			<EnpUploadSheet
				choices={[
					{
						key: "client",
						label: "Upload for client",
						description: "d1",
						onSelect: actions.client,
					},
					{ key: "self", label: "Upload for yourself", description: "d2", onSelect: actions.self },
					{
						key: "signing",
						label: "Principal signing",
						description: "d3",
						badge: 2,
						onSelect: actions.signing,
					},
				]}
			/>
		)
		return actions
	}

	it("opens a titled bottom sheet with the three choices", () => {
		renderSheet()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: /^Upload/ }))
		const dialog = screen.getByRole("dialog", { name: "Upload" })
		expect(dialog).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Upload for client/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Upload for yourself/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Principal signing/ })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument()
	})

	it("closes from the X without running anything", async () => {
		const actions = renderSheet()
		fireEvent.click(screen.getByRole("button", { name: /^Upload/ }))
		fireEvent.click(screen.getByRole("button", { name: "Close" }))
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
		expect(actions.client).not.toHaveBeenCalled()
		expect(actions.self).not.toHaveBeenCalled()
		expect(actions.signing).not.toHaveBeenCalled()
	})

	it.each([
		["Upload for client", "client"],
		["Upload for yourself", "self"],
		["Principal signing", "signing"],
	] as const)("%s runs its existing action once the sheet closes", async (name, key) => {
		const actions = renderSheet()
		fireEvent.click(screen.getByRole("button", { name: /^Upload/ }))
		fireEvent.click(screen.getByRole("button", { name: new RegExp(name) }))
		await waitFor(() => expect(actions[key]).toHaveBeenCalledTimes(1))
		for (const other of ["client", "self", "signing"] as const) {
			if (other !== key) expect(actions[other]).not.toHaveBeenCalled()
		}
	})
})

describe("EnpBookButtons", () => {
	it("opens the matching directory", () => {
		const onOpen = vi.fn()
		render(<EnpBookButtons current={null} onOpen={onOpen} />)
		fireEvent.click(screen.getByRole("button", { name: "Book a Notarization" }))
		fireEvent.click(screen.getByRole("button", { name: "Book a Consultation" }))
		expect(onOpen).toHaveBeenNthCalledWith(1, "notary")
		expect(onOpen).toHaveBeenNthCalledWith(2, "lawyer")
	})
})
