import { act, fireEvent, render, screen } from "@testing-library/react"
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

function renderOverlay(
	fields: FieldOverlay[],
	currentFieldId?: string,
	handlers: {
		onFieldRotate?: (fieldId: string) => void
		onFieldClick?: (fieldId: string) => void
	} = {}
) {
	render(
		<PDFViewerWithOverlay
			fileUrl="https://example.test/doc.pdf"
			fields={fields}
			currentFieldId={currentFieldId}
			{...handlers}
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

describe("signing view — signer rotates their own mark (AD4)", () => {
	it("offers a rotate control only on rotatable fields, and only when the host handles it", () => {
		renderOverlay(
			[overlay({ rotatable: true }), overlay({ id: "f2", label: "Other" })],
			undefined,
			{
				onFieldRotate: vi.fn(),
			}
		)
		expect(screen.getByTestId("rotate-field-f1")).toBeInTheDocument()
		expect(screen.queryByTestId("rotate-field-f2")).toBeNull()
	})

	it("draws no control without an onFieldRotate handler", () => {
		renderOverlay([overlay({ rotatable: true })])
		expect(screen.queryByTestId("rotate-field-f1")).toBeNull()
	})

	it("asks the host to rotate without also opening the field to sign", () => {
		const onFieldRotate = vi.fn()
		const onFieldClick = vi.fn()
		renderOverlay([overlay({ rotatable: true, rotation: 90 })], undefined, {
			onFieldRotate,
			onFieldClick,
		})
		const control = screen.getByRole("button", { name: "Rotate Sign here 90 degrees clockwise" })
		expect(control).toHaveAttribute("title", "Rotate 90° (now 90°)")
		fireEvent.click(control)
		expect(onFieldRotate).toHaveBeenCalledWith("f1")
		expect(onFieldClick).not.toHaveBeenCalled()
	})

	it("keeps the control on a signed field so the placed signature can still be turned", () => {
		renderOverlay(
			[overlay({ rotatable: true, signed: true, signatureValue: SIGNATURE_PNG })],
			undefined,
			{ onFieldRotate: vi.fn() }
		)
		expect(screen.getByTestId("rotate-field-f1")).toBeInTheDocument()
	})
})

describe("signing view — a placed signature fits inside its field", () => {
	function expectContained(image: HTMLElement) {
		// Full size of the wrapper, never larger than it can shrink to, aspect kept, centred.
		expect(image.style.width).toBe("100%")
		expect(image.style.height).toBe("100%")
		expect(image.style.minWidth).toBe("0px")
		expect(image.style.minHeight).toBe("0px")
		expect(image.style.objectFit).toBe("contain")
		expect(image.style.objectPosition).toBe("center")
		// The old max-width/max-height pair could not resolve against an auto-height parent.
		expect(image.style.maxWidth).toBe("")
		expect(image.style.maxHeight).toBe("")
	}

	it("gives an upright signed image the whole field and contains it (uploaded or drawn alike)", () => {
		renderOverlay([overlay({ signed: true, signatureValue: SIGNATURE_PNG })])
		const content = screen.getByTestId("signing-field-content-f1")
		expect(content.style.position).toBe("absolute")
		expect(content.style.display).toBe("flex")
		expect(content.style.alignItems).toBe("center")
		expect(content.style.justifyContent).toBe("center")
		// No inner padding: the seal has none, so the preview must not shrink the ink further.
		expect(content.style.padding).toBe("0px")
		// Upright: no turn.
		expect(content.style.transform).toBe("")
		expectContained(screen.getByAltText("Signature"))
	})

	it("contains the live preview before the signature is saved", () => {
		renderOverlay([overlay({ previewValue: SIGNATURE_PNG })], "f1")
		expect(screen.getByTestId("signing-field-content-f1").style.display).toBe("flex")
		expectContained(screen.getByAltText("Signature preview"))
	})

	it("contains the ink-only signed-appearance preview too", () => {
		renderOverlay([
			overlay({ signed: true, signatureValue: SIGNATURE_PNG, inkOnly: true, interactive: false }),
		])
		expectContained(screen.getByAltText("Signature"))
	})

	it("contains a rotated signature inside the already turned, swapped-size wrapper", () => {
		renderOverlay([overlay({ rotation: 90, signed: true, signatureValue: SIGNATURE_PNG })])
		const content = screen.getByTestId("signing-field-content-f1")
		// 160x40 box → 40x160 content frame, turned: the image is contained in THAT frame, the
		// same frame mergeSignatures uses, so preview and seal letterbox identically.
		expect(content.style.width).toBe("40px")
		expect(content.style.height).toBe("160px")
		expect(content.style.transform).toContain("rotate(90deg)")
		expect(content.style.padding).toBe("0px")
		expectContained(screen.getByAltText("Signature"))
	})

	it("leaves text-only fields exactly as they were: no wrapper style", () => {
		renderOverlay([overlay({ signed: true, signatureValue: "Maria Santos" })])
		expect(screen.getByTestId("signing-field-content-f1").getAttribute("style")).toBeNull()
	})
})

describe("signing view — sample and saved marks stay inside the field", () => {
	it("draws an unsigned sample (plotting preview) even when the field is not current", () => {
		renderOverlay([overlay({ previewValue: SIGNATURE_PNG, signed: false })])
		const image = screen.getByAltText("Signature preview")
		expect(image).toHaveAttribute("src", SIGNATURE_PNG)
		expect(image).toHaveStyle({ objectFit: "contain", width: "100%", height: "100%" })
		const content = screen.getByTestId("signing-field-content-f1")
		// Upright marks fill the field box (inset 0) so the 100% image fit can resolve,
		// and overflow is clipped at the border.
		expect(content.style.position).toBe("absolute")
		expect(content.style.inset).toMatch(/^0/)
		expect(content.className).toContain("overflow-hidden")
	})

	it("contain-fits a saved signature the same way", () => {
		renderOverlay([overlay({ signed: true, signatureValue: SIGNATURE_PNG })])
		const image = screen.getByAltText("Signature")
		expect(image).toHaveStyle({ objectFit: "contain", width: "100%", height: "100%" })
	})

	it("does not treat a name field's text as a signature image", () => {
		renderOverlay([
			overlay({
				id: "name",
				type: "NAME",
				label: "Name",
				previewValue: "Elena Cruz",
				signed: false,
			}),
		])
		expect(screen.queryByAltText("Signature preview")).toBeNull()
		expect(screen.getByText("Name")).toBeInTheDocument()
	})
})
