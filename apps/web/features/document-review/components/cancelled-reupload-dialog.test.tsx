import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	CancelledReuploadDialog,
	cancelledReuploadCreateHref,
} from "./cancelled-reupload-dialog"

describe("CancelledReuploadDialog", () => {
	it("shows the cancel reason and calls Reupload", async () => {
		const user = userEvent.setup()
		const onReupload = vi.fn()
		const onOpenChange = vi.fn()
		render(
			<CancelledReuploadDialog
				open
				onOpenChange={onOpenChange}
				reason="This upload was removed because the proposed meeting time has passed."
				onReupload={onReupload}
			/>
		)

		expect(screen.getByText("Upload cancelled")).toBeInTheDocument()
		expect(screen.getByText(/meeting time has passed/i)).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Reupload" }))
		expect(onReupload).toHaveBeenCalledTimes(1)
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it("builds the create URL with fromCancelled", () => {
		expect(cancelledReuploadCreateHref("review_abc")).toBe(
			"/transactions/create?fromCancelled=review_abc"
		)
	})
})
