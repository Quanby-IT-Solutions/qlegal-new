import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { TransactionDocumentPreview } from "./transaction-document-preview"

vi.mock("@/core/components/scrollable-pdf-preview", () => ({
	ScrollablePdfPreview: ({ src, title }: { src: string; title: string }) => (
		<div role="region" aria-label={title} data-pdf-src={src} />
	),
}))

const documents = [
	{ fileObjectId: "one", displayName: "First.pdf", sizeBytes: 10, mimeType: "application/pdf" },
	{ fileObjectId: "two", displayName: "Second.pdf", sizeBytes: 10, mimeType: "application/pdf" },
]

beforeEach(() => {
	vi.spyOn(URL, "createObjectURL").mockReturnValueOnce("blob:first").mockReturnValue("blob:second")
	vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
})

afterEach(() => vi.restoreAllMocks())

describe("TransactionDocumentPreview", () => {
	it("renders the selected PDF without a native viewer and releases the previous document", async () => {
		vi.spyOn(window, "matchMedia").mockReturnValue({
			matches: true,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		} as unknown as MediaQueryList)
		const loadFile = vi.fn(async () => new Blob(["%PDF"], { type: "application/pdf" }))
		const onSelect = vi.fn()
		const { container, rerender, unmount } = render(
			<TransactionDocumentPreview
				documents={documents}
				selectedIndex={0}
				onSelect={onSelect}
				loadFile={loadFile}
			/>
		)
		expect(await screen.findByRole("region", { name: "First.pdf" })).toHaveAttribute(
			"data-pdf-src",
			"blob:first"
		)
		fireEvent.change(screen.getByLabelText("Preview document"), { target: { value: "two" } })
		expect(onSelect).toHaveBeenCalledWith(1)
		rerender(
			<TransactionDocumentPreview
				documents={documents}
				selectedIndex={1}
				onSelect={onSelect}
				loadFile={loadFile}
			/>
		)
		expect(await screen.findByRole("region", { name: "Second.pdf" })).toHaveAttribute(
			"data-pdf-src",
			"blob:second"
		)
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:first")
		expect(container.querySelector("iframe, embed, object")).toBeNull()
		unmount()
		expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:second")
	})

	it("keeps the mobile preview collapsed until requested", async () => {
		const user = userEvent.setup()
		vi.spyOn(window, "matchMedia").mockReturnValue({
			matches: false,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
		} as unknown as MediaQueryList)
		const loadFile = vi.fn(async () => new Blob(["%PDF"], { type: "application/pdf" }))
		render(
			<TransactionDocumentPreview
				documents={documents}
				selectedIndex={0}
				onSelect={vi.fn()}
				loadFile={loadFile}
			/>
		)
		expect(loadFile).not.toHaveBeenCalled()
		await user.click(screen.getByRole("button", { name: "Show preview" }))
		expect(await screen.findByRole("region", { name: "First.pdf" })).toHaveAttribute(
			"data-pdf-src",
			"blob:first"
		)
		await user.click(screen.getByRole("button", { name: "Hide preview" }))
		await waitFor(() => expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:first"))
	})
})
