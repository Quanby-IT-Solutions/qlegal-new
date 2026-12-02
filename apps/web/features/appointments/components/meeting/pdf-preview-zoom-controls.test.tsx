import { describe, expect, it, vi } from "vitest"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { PdfPreviewZoomControls } from "./pdf-preview-zoom-controls"

describe("PdfPreviewZoomControls", () => {
	it("zooms in and out and resets with Fit", async () => {
		const user = userEvent.setup()
		const onScaleChange = vi.fn()
		const { rerender } = render(
			<PdfPreviewZoomControls scale={1} onScaleChange={onScaleChange} pageCount={2} />
		)

		expect(screen.getByText("2 pages")).toBeInTheDocument()
		expect(screen.getByText("100%")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Zoom in" }))
		expect(onScaleChange).toHaveBeenCalledWith(1.1)

		rerender(<PdfPreviewZoomControls scale={1.1} onScaleChange={onScaleChange} pageCount={2} />)
		await user.click(screen.getByRole("button", { name: "Zoom out" }))
		expect(onScaleChange).toHaveBeenCalledWith(1)

		await user.click(screen.getByRole("button", { name: "Fit" }))
		expect(onScaleChange).toHaveBeenCalledWith(1)
	})
})
