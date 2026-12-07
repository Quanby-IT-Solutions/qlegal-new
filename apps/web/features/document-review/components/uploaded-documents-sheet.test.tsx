import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { UploadedDocumentsSheet } from "./uploaded-documents-sheet"

vi.mock("@/core/components/scrollable-pdf-preview", () => ({
	ScrollablePdfPreview: ({ title, src }: { title: string; src: string }) => (
		<div data-testid="pdf-preview" data-src={src}>
			{title}
		</div>
	),
}))

const documents = Array.from({ length: 6 }, (_, index) => ({
	fileObjectId: `file-${index + 1}`,
	displayName: `Document_${index + 1}.pdf`,
	sizeBytes: 1024 * (index + 10),
	mimeType: "application/pdf",
}))

describe("UploadedDocumentsSheet", () => {
	beforeEach(() => {
		let counter = 0
		vi.stubGlobal(
			"URL",
			Object.assign(URL, {
				createObjectURL: vi.fn(() => `blob:preview-${++counter}`),
				revokeObjectURL: vi.fn(),
			})
		)
	})
	afterEach(() => vi.unstubAllGlobals())

	it("starts collapsed with the first file and the document count", () => {
		render(<UploadedDocumentsSheet documents={documents} onRemove={vi.fn()} />)
		const header = screen.getByRole("button", { expanded: false })
		expect(header).toHaveTextContent("Document_1.pdf")
		expect(header).toHaveTextContent("6 documents")
		expect(screen.getByTestId("uploaded-documents-sheet-list")).not.toBeVisible()
		expect(screen.queryByText("Uploaded documents")).not.toBeInTheDocument()
	})

	it("expands from the header and lists every file with preview and remove", () => {
		const onRemove = vi.fn()
		render(<UploadedDocumentsSheet documents={documents} onRemove={onRemove} />)
		fireEvent.click(screen.getByRole("button", { expanded: false }))
		const header = screen.getByRole("button", { expanded: true })
		expect(header).toHaveTextContent("Uploaded documents")
		expect(header).toHaveTextContent("6 documents")
		const list = screen.getByTestId("uploaded-documents-sheet-list")
		expect(list).toBeVisible()
		expect(within(list).getAllByRole("listitem")).toHaveLength(6)
		for (const doc of documents) {
			expect(within(list).getByRole("button", { name: `Preview ${doc.displayName}` })).toBeVisible()
		}
		fireEvent.click(within(list).getByRole("button", { name: "Remove Document_6.pdf" }))
		expect(onRemove).toHaveBeenCalledWith("file-6")
	})

	it("keeps room under the last file for the floating Next button", () => {
		render(<UploadedDocumentsSheet documents={documents} onRemove={vi.fn()} />)
		fireEvent.click(screen.getByRole("button", { expanded: false }))
		expect(screen.getByTestId("uploaded-documents-sheet-list").className).toContain(
			"pb-[calc(3.75rem+max(1rem,env(safe-area-inset-bottom)))]"
		)
	})

	it("hides remove when no remove handler is given", () => {
		render(<UploadedDocumentsSheet documents={documents} />)
		fireEvent.click(screen.getByRole("button", { expanded: false }))
		expect(screen.queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument()
	})

	it("on the details step picks documents, outlines the current one and marks finished ones Done", () => {
		const onSelect = vi.fn()
		const onExpandedChange = vi.fn()
		const props = {
			documents,
			onExpandedChange,
			selectedIndex: 1,
			onSelect,
			isDone: (_doc: unknown, index: number) => index === 2,
		}
		const { rerender } = render(<UploadedDocumentsSheet {...props} expanded />)
		const list = screen.getByTestId("uploaded-documents-sheet-list")
		expect(within(list).queryByRole("button", { name: /^Remove / })).not.toBeInTheDocument()
		const current = within(list).getByRole("button", { name: /^Document_2\.pdf/ })
		expect(current).toHaveAttribute("aria-current", "true")
		expect(current.closest("li")?.className).toContain("border-[#1e3a8a]")
		const done = within(list).getByRole("button", { name: /^Document_3\.pdf/ })
		expect(done).toHaveAccessibleName(/details complete/)
		expect(within(done.closest("li")!).getByText("Done")).toBeInTheDocument()
		expect(within(list).getAllByText("Done")).toHaveLength(1)
		expect(within(list).getByRole("button", { name: "Preview Document_3.pdf" })).toBeInTheDocument()

		fireEvent.click(within(list).getByRole("button", { name: /^Document_4\.pdf/ }))
		expect(onSelect).toHaveBeenCalledWith(3)
		fireEvent.click(screen.getByRole("button", { expanded: true }))
		expect(onExpandedChange).toHaveBeenCalledWith(false)

		rerender(<UploadedDocumentsSheet {...props} expanded={false} />)
		const header = screen.getByRole("button", { expanded: false })
		expect(header).toHaveTextContent("Document_2.pdf")
		expect(header).toHaveTextContent("Document 2 of 6")
		expect(header.className).toContain("border-[#1e3a8a]")
	})

	it("shows a checkbox per row only on the details step, ticked for the current document", () => {
		const { unmount } = render(
			<UploadedDocumentsSheet documents={documents} onRemove={vi.fn()} expanded />
		)
		expect(screen.queryByTestId("uploaded-document-checkbox")).not.toBeInTheDocument()
		unmount()

		const onSelect = vi.fn()
		const { rerender } = render(
			<UploadedDocumentsSheet
				documents={documents}
				expanded
				selectedIndex={null}
				onSelect={onSelect}
				selectionMissing
			/>
		)
		const boxes = screen.getAllByTestId("uploaded-document-checkbox")
		expect(boxes).toHaveLength(6)
		for (const box of boxes) expect(box).toHaveClass("border-destructive")
		for (const row of screen.getAllByRole("listitem")) expect(row).toHaveClass("border-destructive")
		fireEvent.click(boxes[2]!)
		expect(onSelect).toHaveBeenCalledWith(2)

		rerender(
			<UploadedDocumentsSheet
				documents={documents}
				expanded
				selectedIndex={2}
				onSelect={onSelect}
			/>
		)
		const ticked = screen
			.getAllByTestId("uploaded-document-checkbox")
			.map(box => box.getAttribute("data-checked"))
		expect(ticked).toEqual([null, null, "true", null, null, null])
		expect(screen.getAllByTestId("uploaded-document-checkbox")[0]).not.toHaveClass(
			"border-destructive"
		)
		fireEvent.click(screen.getByRole("button", { name: "Preview Document_4.pdf" }))
		expect(onSelect).toHaveBeenCalledTimes(1)
	})

	it("follows a drag on the handle and snaps open on a quick upward release", async () => {
		const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetHeight")
		Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
			configurable: true,
			get(this: HTMLElement) {
				if (this.tagName === "SECTION") return 500
				if (this.tagName === "BUTTON" && this.getAttribute("aria-hidden") === "true") return 24
				if (this.hasAttribute("aria-controls")) return 64
				return 0
			},
		})
		try {
			const onExpandedChange = vi.fn()
			render(<UploadedDocumentsSheet documents={documents} onExpandedChange={onExpandedChange} />)
			const section = screen.getByRole("region", { name: "Uploaded documents" })
			const handle = section.querySelector('button[aria-hidden="true"]')!
			fireEvent.pointerDown(handle, { pointerId: 1, button: 0, clientY: 600 })
			fireEvent.pointerMove(handle, { pointerId: 1, clientY: 590 })
			expect(section).toHaveAttribute("data-dragging")
			expect(screen.getByTestId("uploaded-documents-sheet-list")).toBeVisible()
			fireEvent.pointerMove(handle, { pointerId: 1, clientY: 560 })
			// 500 tall, 88 collapsed: starts pushed down 412px, 40px up from there.
			expect(section.style.transform).toBe("translateY(372px)")
			fireEvent.pointerUp(handle, { pointerId: 1, clientY: 300 })
			expect(section.style.transform).toBe("translateY(0px)")
			await waitFor(() => expect(onExpandedChange).toHaveBeenCalledWith(true))
			expect(screen.getByRole("button", { expanded: true })).toHaveTextContent("Uploaded documents")
			expect(section).not.toHaveAttribute("data-dragging")
		} finally {
			if (original) Object.defineProperty(HTMLElement.prototype, "offsetHeight", original)
		}
	})

	it("still toggles on a tap of the header", () => {
		render(<UploadedDocumentsSheet documents={documents} />)
		const header = screen.getByRole("button", { expanded: false })
		fireEvent.pointerDown(header, { pointerId: 2, button: 0, clientY: 700 })
		fireEvent.pointerUp(header, { pointerId: 2, clientY: 701 })
		fireEvent.click(header)
		expect(screen.getByRole("button", { expanded: true })).toBeInTheDocument()
	})

	it("opens a full-screen preview from the eye and pages between documents", async () => {
		const loadFile = vi.fn(async () => new Blob(["%PDF-1.4"], { type: "application/pdf" }))
		render(<UploadedDocumentsSheet documents={documents} onRemove={vi.fn()} loadFile={loadFile} />)
		fireEvent.click(screen.getByRole("button", { expanded: false }))
		fireEvent.click(screen.getByRole("button", { name: "Preview Document_2.pdf" }))
		const dialog = await screen.findByRole("dialog")
		expect(within(dialog).getByText("Document 2 of 6 · 11.0 KB")).toBeInTheDocument()
		await waitFor(() => expect(loadFile).toHaveBeenCalledWith("file-2"))
		expect(await within(dialog).findByTestId("pdf-preview")).toHaveTextContent("Document_2.pdf")
		expect(within(dialog).getByRole("link", { name: "Open PDF in a new tab" })).toHaveAttribute(
			"target",
			"_blank"
		)
		fireEvent.click(within(dialog).getByRole("button", { name: "Next document" }))
		await waitFor(() => expect(loadFile).toHaveBeenCalledWith("file-3"))
		expect(within(dialog).getByText("Document 3 of 6 · 12.0 KB")).toBeInTheDocument()
		fireEvent.click(within(dialog).getByRole("button", { name: "Close preview" }))
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
	})

	it("rides a floating action on the sheet's own top edge, open or closed", () => {
		render(
			<UploadedDocumentsSheet
				documents={documents}
				floatingAction={<button type="button">Chat</button>}
			/>
		)
		const sheet = screen.getByRole("region", { name: "Uploaded documents" })
		const action = within(sheet).getByRole("button", { name: "Chat" })
		expect(action.parentElement).toHaveClass("bottom-full")
		fireEvent.click(within(sheet).getByRole("button", { name: /Document_1\.pdf/ }))
		expect(within(sheet).getByRole("button", { name: "Chat" }).parentElement).toHaveClass(
			"bottom-full"
		)
	})

	it("keeps a collapsed sheet's open state and height class when the viewport shrinks like a keyboard", () => {
		const innerHeight = window.innerHeight
		const visualViewport = window.visualViewport
		render(
			<UploadedDocumentsSheet
				documents={documents}
				expanded={false}
				onExpandedChange={vi.fn()}
				selectedIndex={0}
				onSelect={vi.fn()}
				expandedClassName="h-[calc(100lvh-7rem)] max-h-[calc(100lvh-7rem)]"
			/>
		)
		const sheet = screen.getByRole("region", { name: "Uploaded documents" })
		const beforeClass = sheet.className
		const beforeStyle = sheet.getAttribute("style")
		expect(sheet).toHaveAttribute("data-state", "collapsed")
		// Collapsed height is content-sized; a dvh/lvh cap would retarget when the keyboard opens.
		expect(beforeClass).not.toMatch(/dvh|svh|lvh/)
		expect(beforeStyle ?? "").not.toMatch(/height/)

		Object.defineProperty(window, "innerHeight", { configurable: true, value: 400 })
		const viewport = {
			height: 400,
			width: window.innerWidth,
			offsetTop: 0,
			offsetLeft: 0,
			scale: 1,
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(() => true),
		}
		Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
		window.dispatchEvent(new Event("resize"))
		window.visualViewport?.dispatchEvent(new Event("resize"))

		expect(sheet).toHaveAttribute("data-state", "collapsed")
		expect(sheet.className).toBe(beforeClass)
		expect(sheet.getAttribute("style")).toBe(beforeStyle)
		expect(screen.getByTestId("uploaded-documents-sheet-list")).not.toBeVisible()

		Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight })
		if (visualViewport)
			Object.defineProperty(window, "visualViewport", { configurable: true, value: visualViewport })
	})
})
