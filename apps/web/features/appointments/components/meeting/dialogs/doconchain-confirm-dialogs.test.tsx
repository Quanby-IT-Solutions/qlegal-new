import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { PlotConfirmDialog } from "./plot-confirm-dialog"
import { SignConfirmDialog } from "./sign-confirm-dialog"

describe("DocOnChain confirmation dialogs", () => {
	it("marks plotting complete from the secondary action", async () => {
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

		expect(onConfirm).toHaveBeenCalledTimes(1)
		expect(onOpenChange).not.toHaveBeenCalledWith(false)
	})

	it("Adobe Sign: 'No' cancels without sending, 'Yes' still confirms", async () => {
		const onConfirm = vi.fn()
		const onCancel = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
				onCancel={onCancel}
				provider="adobe_sign"
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))
		expect(onCancel).toHaveBeenCalledTimes(1)
		expect(onConfirm).not.toHaveBeenCalled()

		await userEvent.click(screen.getByRole("button", { name: "Yes" }))
		expect(onConfirm).toHaveBeenCalledTimes(1)
	})

	it("Adobe Sign without onCancel falls back to today's either-answer-confirms behavior", async () => {
		const onConfirm = vi.fn()
		const onOpenChange = vi.fn()

		render(
			<PlotConfirmDialog
				open
				onOpenChange={onOpenChange}
				documentName="Document.pdf"
				isConfirming={false}
				onConfirm={onConfirm}
				provider="adobe_sign"
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "No" }))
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
