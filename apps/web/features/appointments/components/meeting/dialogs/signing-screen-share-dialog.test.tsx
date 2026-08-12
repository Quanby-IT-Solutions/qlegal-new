import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SigningScreenShareDialog } from "./signing-screen-share-dialog"

describe("SigningScreenShareDialog", () => {
	it("blocks continuing until screen sharing is active", async () => {
		const startScreenShare = vi.fn()
		const continueToSigning = vi.fn()
		const onOpenChange = vi.fn()

		const { rerender } = render(
			<SigningScreenShareDialog
				open
				isScreenShareActive={false}
				isSubmitting={false}
				onStartScreenShare={startScreenShare}
				onContinue={continueToSigning}
				onOpenChange={onOpenChange}
			/>
		)

		expect(screen.getByRole("dialog", { name: "Share your screen before signing" })).toBeVisible()
		expect(
			screen.getByText(
				"For notarial compliance, your screen must be shared while you complete this signing step. Start screen sharing, keep this meeting tab visible, then continue to signing."
			)
		).toBeVisible()
		expect(
			screen.getByText(
				"Screen sharing is required for every signer when it is their turn, including ENPs."
			)
		).toBeVisible()
		expect(screen.getByRole("button", { name: "Start screen sharing" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Continue to signing" })).toBeDisabled()

		await userEvent.click(screen.getByRole("button", { name: "Start screen sharing" }))
		expect(startScreenShare).toHaveBeenCalledTimes(1)

		rerender(
			<SigningScreenShareDialog
				open
				isScreenShareActive
				isSubmitting={false}
				onStartScreenShare={startScreenShare}
				onContinue={continueToSigning}
				onOpenChange={onOpenChange}
			/>
		)

		await userEvent.click(screen.getByRole("button", { name: "Continue to signing" }))
		expect(continueToSigning).toHaveBeenCalledTimes(1)
	})
})
