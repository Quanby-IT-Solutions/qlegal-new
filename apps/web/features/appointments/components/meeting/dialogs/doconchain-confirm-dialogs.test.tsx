import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PlotConfirmDialog } from "./plot-confirm-dialog"
import { SignConfirmDialog } from "./sign-confirm-dialog"

describe("DocOnChain confirmation dialogs", () => {
	it("dismisses plotting without marking it complete from No", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))

		expect(onConfirm).not.toHaveBeenCalled()
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("calls onDecline instead of closing directly when provided", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()
		const onDecline = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
				onDecline={onDecline}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))

		expect(onDecline).toHaveBeenCalledTimes(1)
		expect(onConfirm).not.toHaveBeenCalled()
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
	})

	it("marks plotting complete from Yes", async () => {
		const onConfirm = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={vi.fn()}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "Yes" }))

		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it("Adobe Sign: warns that Yes sends the agreement; No declines, Yes confirms", async () => {
		const onConfirm = vi.fn()
		const onDecline = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={vi.fn()}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
				onDecline={onDecline}
				provider="adobe_sign"
			/>
		)

		expect(screen.getByText(/sends the agreement to signers now/i)).toBeInTheDocument()
		expect(screen.queryByText(/click\s*Send\s*in DocOnChain/i)).not.toBeInTheDocument()

		await userEvent.click(screen.getByRole("button", { name: "No" }))
		expect(onDecline).toHaveBeenCalledTimes(1)
		expect(onConfirm).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: "Yes" }))
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it("marks signing complete from the secondary action", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<SignConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))

		expect(onConfirm).toHaveBeenCalledTimes(1)
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
	})
})
