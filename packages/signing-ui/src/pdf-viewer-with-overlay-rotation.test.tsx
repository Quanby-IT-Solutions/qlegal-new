import { act, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { FieldOverlay } from "./pdf-viewer-with-overlay"

type DocumentProps = {
	children?: React.ReactNode
	onLoadSuccess?: (info: { numPages: number }) => void
}
const lastDocumentProps: { current: DocumentProps | null } = { current: null }

// react-pdf cannot run in jsdom; the overlay layer is what is under test.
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

const SIGNATURE_PNG =
	"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg=="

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

function renderOverlay(fields: FieldOverlay[], currentFieldId?: string) {
	render(
		<PDFViewerWithOverlay
			fileUrl="https://example.test/doc.pdf"
			fields={fields}
			currentFieldId={currentFieldId}
		/>
	)
	act(() => lastDocumentProps.current?.onLoadSuccess?.({ numPages: 1 }))
}

describe("signing view — rotated fields (AD4)", () => {
	it("draws an upright field exactly as before: no rotation style at all", () => {
		renderOverlay([overlay()])
		const content = screen.getByTestId("signing-field-content-f1")
		expect(content).toHaveAttribute("data-rotation", "0")
		expect(content.getAttribute("style")).toBeNull()
	})

	it("turns a rotated field's content and lays it out across the box", () => {
		renderOverlay([overlay({ rotation: 90 })])
		const content = screen.getByTestId("signing-field-content-f1")
		expect(content).toHaveAttribute("data-rotation", "90")
		expect(content.style.transform).toContain("rotate(90deg)")
		// Box is 160×40 at scale 1; sideways content is laid out 40 wide, 160 tall.
		expect(content.style.width).toBe("40px")
		expect(content.style.height).toBe("160px")
	})

	it("previews a captured signature turned the same way, before it is saved", () => {
		renderOverlay([overlay({ rotation: 270, previewValue: SIGNATURE_PNG })], "f1")
		const content = screen.getByTestId("signing-field-content-f1")
		expect(content.style.transform).toContain("rotate(270deg)")
		expect(screen.getByAltText("Signature preview")).toBeInTheDocument()
	})

	it("shows a signed rotated signature turned", () => {
		renderOverlay([overlay({ rotation: 180, signed: true, signatureValue: SIGNATURE_PNG })])
		expect(screen.getByTestId("signing-field-content-f1").style.transform).toContain(
			"rotate(180deg)"
		)
		expect(screen.getByAltText("Signature")).toBeInTheDocument()
	})
})
