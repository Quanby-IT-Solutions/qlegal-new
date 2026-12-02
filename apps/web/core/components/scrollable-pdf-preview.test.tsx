import { act, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { ScrollablePdfPreview } from "./scrollable-pdf-preview"

const pdfjs = vi.hoisted(() => ({ getDocument: vi.fn(), GlobalWorkerOptions: { workerSrc: "" } }))
vi.mock("pdfjs-dist", () => pdfjs)

let measuredWidth = 824
let resize: ResizeObserverCallback
let observers: Array<{
	callback: IntersectionObserverCallback
	element?: Element
	disconnect: ReturnType<typeof vi.fn>
}>

function fakeDocument(numPages = 3) {
	const pages = Array.from({ length: numPages }, () => ({
		getViewport: vi.fn(({ scale }: { scale: number }) => ({
			width: 600 * scale,
			height: 800 * scale,
		})),
		render: vi.fn(() => ({ promise: Promise.resolve(), cancel: vi.fn() })),
		cleanup: vi.fn(),
	}))
	return { numPages, getPage: vi.fn(async (number: number) => pages[number - 1]!), pages }
}

function setVisible(pageNumber: number, visible: boolean) {
	const observer = observers[pageNumber - 1]!
	act(() =>
		observer.callback(
			[{ target: observer.element!, isIntersecting: visible } as IntersectionObserverEntry],
			{} as IntersectionObserver
		)
	)
}

beforeEach(() => {
	measuredWidth = 824
	observers = []
	pdfjs.getDocument.mockReset()
	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
		{} as CanvasRenderingContext2D
	)
	vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({
		width: measuredWidth,
		height: 800,
		top: 0,
		bottom: 800,
		left: 0,
		right: measuredWidth,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	}))
	vi.stubGlobal(
		"ResizeObserver",
		class {
			disconnect = vi.fn()
			constructor(callback: ResizeObserverCallback) {
				resize = callback
			}
			observe() {}
		}
	)
	vi.stubGlobal(
		"IntersectionObserver",
		class {
			state: (typeof observers)[number]
			constructor(callback: IntersectionObserverCallback) {
				this.state = { callback, disconnect: vi.fn() }
				observers.push(this.state)
			}
			observe(element: Element) {
				this.state.element = element
			}
			disconnect() {
				this.state.disconnect()
			}
		}
	)
})

afterEach(() => {
	vi.restoreAllMocks()
	vi.unstubAllGlobals()
})

describe("ScrollablePdfPreview", () => {
	it("shows all pages as a scroll-only preview, renders near-visible pages, and resizes them", async () => {
		const pdf = fakeDocument()
		const destroy = vi.fn(async () => undefined)
		pdfjs.getDocument.mockReturnValue({ promise: Promise.resolve(pdf), destroy })
		const { container } = render(
			<ScrollablePdfPreview src="blob:document" title="Document preview" />
		)
		await waitFor(() => expect(pdf.pages[0]!.render).toHaveBeenCalled())
		expect(screen.getByRole("region", { name: "Document preview" })).toHaveAttribute(
			"tabindex",
			"0"
		)
		expect(container.querySelector("iframe, embed, object")).toBeNull()
		expect(screen.queryByRole("toolbar")).not.toBeInTheDocument()
		expect(pdfjs.GlobalWorkerOptions.workerSrc).toBe("/pdf.worker.min.mjs")
		expect(pdfjs.getDocument).toHaveBeenCalledWith(
			expect.objectContaining({ url: "blob:document", withCredentials: false })
		)
		expect(pdf.pages[1]!.render).not.toHaveBeenCalled()
		expect(screen.getByText("Page 3")).toBeInTheDocument()
		setVisible(2, true)
		await waitFor(() => expect(pdf.pages[1]!.render).toHaveBeenCalled())
		expect(screen.getByRole("img", { name: "Page 2 of 3" })).toBeInTheDocument()
		measuredWidth = 524
		act(() => resize([], {} as ResizeObserver))
		await waitFor(() =>
			expect(pdf.pages[1]!.render).toHaveBeenLastCalledWith(
				expect.objectContaining({ viewport: expect.objectContaining({ width: 500 }) })
			)
		)
		setVisible(2, false)
		expect(screen.queryByRole("img", { name: "Page 2 of 3" })).not.toBeInTheDocument()
		expect(pdf.pages[2]!.render).not.toHaveBeenCalled()
	})

	it("does not enlarge pages past 100% when the pane is wider than the page", async () => {
		const pdf = fakeDocument()
		pdfjs.getDocument.mockReturnValue({
			promise: Promise.resolve(pdf),
			destroy: vi.fn(async () => undefined),
		})
		render(<ScrollablePdfPreview src="blob:document" title="Document preview" />)
		await waitFor(() => expect(pdf.pages[0]!.render).toHaveBeenCalled())
		// Container is 824px minus 24px padding = 800, page is 600px at 100%.
		expect(pdf.pages[0]!.render).toHaveBeenCalledWith(
			expect.objectContaining({ viewport: expect.objectContaining({ width: 600 }) })
		)
	})

	it("cancels in-flight rendering and destroys the document when closed", async () => {
		const pdf = fakeDocument(1)
		let finish!: () => void
		const promise = new Promise<void>(resolve => {
			finish = resolve
		})
		const cancel = vi.fn(() => finish())
		pdf.pages[0]!.render.mockReturnValue({ promise, cancel })
		const destroy = vi.fn(async () => undefined)
		pdfjs.getDocument.mockReturnValue({ promise: Promise.resolve(pdf), destroy })
		const { unmount } = render(
			<ScrollablePdfPreview src="blob:document" title="Document preview" />
		)
		await waitFor(() => expect(pdf.pages[0]!.render).toHaveBeenCalled())
		const canvas = screen.getByRole("img", {
			name: "Page 1 of 1",
			hidden: true,
		}) as HTMLCanvasElement
		unmount()
		expect(cancel).toHaveBeenCalled()
		expect(destroy).toHaveBeenCalled()
		expect(canvas.width).toBe(0)
		expect(canvas.height).toBe(0)
		await act(async () => {
			await promise
		})
		expect(observers[0]!.disconnect).toHaveBeenCalled()
	})

	it("ignores an old source that finishes loading after the preview changes", async () => {
		let finishOld!: (document: ReturnType<typeof fakeDocument>) => void
		const oldPromise = new Promise(resolve => {
			finishOld = resolve
		})
		const oldDestroy = vi.fn(async () => undefined)
		const current = fakeDocument(2)
		pdfjs.getDocument
			.mockReturnValueOnce({ promise: oldPromise, destroy: oldDestroy })
			.mockReturnValueOnce({
				promise: Promise.resolve(current),
				destroy: vi.fn(async () => undefined),
			})
		const { rerender } = render(<ScrollablePdfPreview src="blob:old" title="Document preview" />)
		await waitFor(() => expect(pdfjs.getDocument).toHaveBeenCalledTimes(1))
		rerender(<ScrollablePdfPreview src="blob:current" title="Document preview" />)
		await waitFor(() => expect(current.pages[0]!.render).toHaveBeenCalled())
		expect(oldDestroy).toHaveBeenCalled()
		const old = fakeDocument(9)
		await act(async () => {
			finishOld(old)
			await oldPromise
		})
		expect(old.getPage).not.toHaveBeenCalled()
		expect(screen.getByRole("img", { name: "Page 1 of 2" })).toBeInTheDocument()
		expect(screen.queryByText("Page 9")).not.toBeInTheDocument()
	})

	it("offers the original document if PDF loading fails instead of a native viewer", async () => {
		const destroy = vi.fn(async () => undefined)
		pdfjs.getDocument.mockReturnValue({
			promise: Promise.reject(new Error("Invalid PDF")),
			destroy,
		})
		const { container } = render(
			<ScrollablePdfPreview src="blob:broken" title="Document preview" />
		)
		expect(await screen.findByRole("alert")).toHaveTextContent("Could not display this PDF.")
		expect(destroy).toHaveBeenCalled()
		expect(screen.getByRole("link", { name: "Open the original PDF" })).toHaveAttribute(
			"href",
			"blob:broken"
		)
		expect(container.querySelector("iframe, embed, object")).toBeNull()
	})
})
