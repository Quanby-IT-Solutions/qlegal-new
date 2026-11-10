import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import {
	AlertDialog,
	AlertDialogContent,
	AlertDialogTitle,
	Button,
	Dialog,
	DialogContent,
	DialogTitle,
} from "./host-ui.js"

function DialogHarness() {
	const [open, setOpen] = useState(false)
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Open layout
			</button>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogContent>
					<DialogTitle>Save this layout</DialogTitle>
					<button type="button">First</button>
					<button type="button">Last</button>
				</DialogContent>
			</Dialog>
		</>
	)
}

function AlertHarness() {
	const [open, setOpen] = useState(false)
	return (
		<>
			<button type="button" onClick={() => setOpen(true)}>
				Remove signer
			</button>
			<AlertDialog open={open} onOpenChange={setOpen}>
				<AlertDialogContent>
					<AlertDialogTitle>Remove Alex?</AlertDialogTitle>
					<button type="button">Cancel</button>
					<button type="button">Remove</button>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}

describe("default placement dialogs", () => {
	it("Escape closes the dialog and returns focus to the trigger", async () => {
		const user = userEvent.setup()
		render(<DialogHarness />)
		await user.click(screen.getByRole("button", { name: "Open layout" }))
		const dialog = screen.getByRole("dialog", { name: "Save this layout" })
		expect(dialog).toHaveAttribute("aria-modal", "true")
		expect(screen.getByTestId("dialog-overlay")).toBeInTheDocument()
		await user.keyboard("{Escape}")
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Open layout" })).toHaveFocus()
	})

	it("keeps Tab inside the default dialog", async () => {
		const user = userEvent.setup()
		render(<DialogHarness />)
		await user.click(screen.getByRole("button", { name: "Open layout" }))
		expect(screen.getByRole("button", { name: "First" })).toHaveFocus()
		await user.tab()
		expect(screen.getByRole("button", { name: "Last" })).toHaveFocus()
		await user.tab()
		expect(screen.getByRole("button", { name: "First" })).toHaveFocus()
		await user.tab({ shift: true })
		expect(screen.getByRole("button", { name: "Last" })).toHaveFocus()
	})

	it("Escape closes the default alert dialog and returns focus", async () => {
		const user = userEvent.setup()
		render(<AlertHarness />)
		await user.click(screen.getByRole("button", { name: "Remove signer" }))
		const dialog = screen.getByRole("alertdialog", { name: "Remove Alex?" })
		expect(dialog).toHaveAttribute("aria-modal", "true")
		expect(screen.getByTestId("alertdialog-overlay")).toBeInTheDocument()
		await user.keyboard("{Escape}")
		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Remove signer" })).toHaveFocus()
	})

	it("Button honours variant and size", () => {
		render(
			<Button variant="outline" size="sm">
				Apply a layout
			</Button>
		)
		const button = screen.getByRole("button", { name: "Apply a layout" })
		expect(button).toHaveAttribute("data-variant", "outline")
		expect(button).toHaveAttribute("data-size", "sm")
		expect(button.className).toContain("border-border")
		expect(button.className).toContain("h-7")
	})
})
