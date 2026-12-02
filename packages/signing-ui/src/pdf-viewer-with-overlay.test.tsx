import { act, render, screen, within } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { FieldOverlay } from "./pdf-viewer-with-overlay"

type DocumentProps = {
	children?: React.ReactNode
	onLoadSuccess?: (info: { numPages: number }) => void
}
const lastDocumentProps: { current: DocumentProps | null } = { current: null }

// react-pdf cannot run in jsdom; the stacked pages and their overlays are what
// is under test.
vi.mock("@repo/signing-ui/pdf", () => ({
	Document: (props: DocumentProps) => {
		lastDocumentProps.current = props
		return <div data-testid="pdf-document">{props.children}</div>
	},
	Page: () => <div data-testid="pdf-page" />,
}))

// jsdom has no matchMedia; useIsMobile needs one.
window.matchMedia = vi.fn().mockImplementation((query: string) => ({
	matches: false,
	media: query,
	onchange: null,
	addEventListener: vi.fn(),
	removeEventListener: vi.fn(),
	addListener: vi.fn(),
	removeListener: vi.fn(),
	dispatchEvent: vi.fn(),
}))

const { PDFViewerWithOverlay } = await import("./pdf-viewer-with-overlay")

function overlay(overrides: Partial<FieldOverlay> = {}): FieldOverlay {
	return {
		id: "f1",
		type: "SIGNATURE",
		label: "Sign here",
		position: { x: 40, y: 60, pageNumber: 1 },
		size: { width: 160, height: 40 },
		signed: false,
		...overrides,
	}
}

function renderViewer(
	fields: FieldOverlay[],
	{
		numPages = 1,
		...props
	}: Partial<Parameters<typeof PDFViewerWithOverlay>[0]> & { numPages?: number } = {}
) {
	const result = render(
		<PDFViewerWithOverlay fileUrl="https://example.test/doc.pdf" fields={fields} {...props} />
	)
	act(() => lastDocumentProps.current?.onLoadSuccess?.({ numPages }))
	return result
}

afterEach(() => {
	vi.restoreAllMocks()
})

/**
 * Every page in one scroll, each page owning its own overlays.
 *
 * The viewer used to render ONE page and filter the field boxes to it, with
 * Prev/Next underneath. That made a field on another page invisible rather than
 * merely out of view — including the field the signer had just been sent to.
 */
describe("signing viewer — continuous scroll", () => {
	it("renders every page the document reports", () => {
		renderViewer([overlay()], { numPages: 3 })

		expect(screen.getAllByTestId("pdf-page")).toHaveLength(3)
		expect(screen.getByTestId("pdf-page-container-1")).toBeInTheDocument()
		expect(screen.getByTestId("pdf-page-container-3")).toBeInTheDocument()
	})

	it("gives each page only its own field boxes", () => {
		renderViewer(
			[
				overlay({ id: "f1", position: { x: 40, y: 60, pageNumber: 1 } }),
				overlay({ id: "f2", label: "Second page", position: { x: 10, y: 10, pageNumber: 2 } }),
			],
			{ numPages: 2 }
		)

		// Each box is positioned against the container of the page it belongs to,
		// which is what leaves the per-field coordinate maths untouched: it was
		// always container-relative, and now there is one container per page.
		const pageOne = screen.getByTestId("pdf-page-container-1")
		const pageTwo = screen.getByTestId("pdf-page-container-2")

		expect(within(pageOne).getByTestId("signing-field-content-f1")).toBeInTheDocument()
		expect(within(pageOne).queryByTestId("signing-field-content-f2")).not.toBeInTheDocument()
		expect(within(pageTwo).getByTestId("signing-field-content-f2")).toBeInTheDocument()
	})

	it("replaces the pager with the page count", () => {
		renderViewer([overlay()], { numPages: 4 })

		expect(screen.queryByRole("button", { name: /previous page/i })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /next page/i })).not.toBeInTheDocument()
		expect(screen.getByText("4 pages")).toBeInTheDocument()
		// Zoom survives the change — it is the control a scroll does not replace.
		expect(screen.getByRole("button", { name: /zoom in/i })).toBeInTheDocument()
	})

	/**
	 * The current field brings itself into view.
	 *
	 * This is what the pager used to be needed for, badly: a field on page four
	 * was highlighted on a page nobody was looking at, and nothing said so.
	 */
	it("scrolls the current field into view instead of switching pages", () => {
		const scrollIntoView = vi.fn()
		Object.defineProperty(Element.prototype, "scrollIntoView", {
			value: scrollIntoView,
			writable: true,
			configurable: true,
		})

		renderViewer([overlay({ id: "f1", position: { x: 10, y: 10, pageNumber: 3 } })], {
			numPages: 3,
			currentFieldId: "f1",
		})

		expect(scrollIntoView).toHaveBeenCalled()
	})

	it("keeps the overlays inert when no click handler is given", () => {
		const { unmount } = renderViewer([overlay()], { numPages: 2 })

		// Withholding `onFieldClick` is how a blocked signer gets a document that
		// reads but does not act. The box must not become a button on any page.
		expect(screen.queryByRole("button", { name: /sign sign here/i })).not.toBeInTheDocument()
		unmount()

		renderViewer([overlay()], { numPages: 2, onFieldClick: vi.fn() })
		expect(screen.getByRole("button", { name: "Sign Sign here" })).toBeInTheDocument()
	})

	it("draws a highlighted unsigned field with the heavier outline, and never a signed one", () => {
		renderViewer([
			overlay({ id: "f1", highlighted: true }),
			overlay({ id: "f2", highlighted: true, signed: true }),
			overlay({ id: "f3" }),
		])
		const box = (id: string) => screen.getByTestId(`signing-field-content-${id}`).parentElement!
		expect(box("f1").style.border).toContain("3px")
		expect(box("f2").style.border).not.toContain("3px")
		expect(box("f3").style.border).not.toContain("3px")
	})
})
