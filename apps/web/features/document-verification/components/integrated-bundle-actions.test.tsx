import { render, screen, within } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { IntegratedBundleActions } from "@/features/document-verification/components/integrated-bundle-actions"

vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	notifyNotarizedPdfOpenFailure: vi.fn(),
	viewNotarizedPdfFromApiUrl: vi.fn(),
}))

describe("IntegratedBundleActions", () => {
	it("renders icon-only view and download buttons with accessible names", () => {
		render(
			<IntegratedBundleActions
				viewHref="/bundle/view"
				downloadHref="/bundle/download"
				downloadName="bundle.pdf"
			/>
		)

		const viewButton = screen.getByRole("button", { name: "View integrated bundle" })
		const downloadButton = screen.getByRole("button", { name: "Download integrated bundle" })

		expect(viewButton).toBeInTheDocument()
		expect(downloadButton).toBeInTheDocument()
		expect(within(viewButton).queryByText("View")).not.toBeInTheDocument()
		expect(within(downloadButton).queryByText("Download")).not.toBeInTheDocument()
	})
})
