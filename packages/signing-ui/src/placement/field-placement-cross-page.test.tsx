import { useEffect } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { toast } from "sonner"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { SigningUiDataSource, SigningUiField } from "../types.js"
import type { DocumentField } from "./field-model.js"
import { FieldPlacementEditor } from "./field-placement-editor.js"
import { CERTIFICATE_PAGE_REFUSAL } from "./notary-chrome.js"

/** Page 1 portrait letter, page 2 landscape: the mixed-size case (QUA-786). */
const PAGE_SIZES: Record<number, { width: number; height: number }> = {
	1: { width: 612, height: 792 },
	2: { width: 792, height: 612 },
}
const PAGE_GAP = 16

vi.mock("@repo/signing-ui/pdf", () => ({
	Document: ({
		children,
		onLoadSuccess,
	}: {
		children?: React.ReactNode
		onLoadSuccess?: (info: { numPages: number }) => void
	}) => {
		useEffect(() => {
			onLoadSuccess?.({ numPages: 2 })
		}, [onLoadSuccess])
		return <div data-testid="pdf-document">{children}</div>
	},
	Page: ({
		pageNumber,
		onLoadSuccess,
	}: {
		pageNumber: number
		onLoadSuccess?: (page: {
			originalWidth: number
			originalHeight: number
			width: number
			height: number
		}) => void
	}) => {
		useEffect(() => {
			const size = PAGE_SIZES[pageNumber] ?? PAGE_SIZES[1]!
			onLoadSuccess?.({
				originalWidth: size.width,
				originalHeight: size.height,
				width: size.width,
				height: size.height,
			})
		}, [onLoadSuccess, pageNumber])
		return <div data-testid={`pdf-page-${pageNumber}`} />
	},
}))

/**
 * jsdom lays nothing out, so page boxes come from the inline size the canvas
 * gives each page container (intrinsic × zoom), stacked with a 16px gap —
 * which is what a browser reports, and why zoom changes the numbers.
 */
function pageBox(pageNumber: number) {
	let top = 0
	for (let page = 1; page < pageNumber; page += 1) {
		const node = screen.getByTestId(`page-container-${page}`)
		top += Number.parseFloat(node.style.height) + PAGE_GAP
	}
	const node = screen.getByTestId(`page-container-${pageNumber}`)
	const width = Number.parseFloat(node.style.width)
	const height = Number.parseFloat(node.style.height)
	return { left: 0, top, width, height }
}

beforeEach(() => {
	Object.defineProperty(window, "innerWidth", { value: 1440, writable: true, configurable: true })
	window.matchMedia = vi.fn().mockImplementation((query: string) => ({
		matches: false,
		media: query,
		onchange: null,
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	}))
	HTMLElement.prototype.setPointerCapture = vi.fn()
	HTMLElement.prototype.releasePointerCapture = vi.fn()
	HTMLElement.prototype.hasPointerCapture = vi.fn(() => true)
	vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
		const testId = this.getAttribute("data-testid") ?? ""
		const match = /^page-container-(\d+)$/.exec(testId)
		const box = match ? pageBox(Number(match[1])) : { left: 0, top: 0, width: 1200, height: 4000 }
		return {
			...box,
			x: box.left,
			y: box.top,
			right: box.left + box.width,
			bottom: box.top + box.height,
			toJSON() {},
		} as DOMRect
	})
})

afterEach(() => {
	vi.restoreAllMocks()
})

const recipient = {
	id: "role-1",
	email: "elena@example.com",
	name: "Elena",
	role: "SIGNER" as const,
	color: "#3B82F6",
	userId: "user-1",
}

const placed: DocumentField = {
	id: "f1",
	type: "SIGNATURE",
	label: "Signature",
	required: true,
	options: [],
	position: { x: 72, y: 140, pageNumber: 1 },
	size: { width: 160, height: 48 },
	recipientId: "role-1",
}

const certificate: DocumentField = {
	id: "cert",
	type: "SIGNATURE",
	label: "Notary certificate",
	required: true,
	options: [],
	position: { x: 300, y: 600, pageNumber: 1 },
	size: { width: 160, height: 48 },
	recipientId: "role-1",
	purpose: "notary_certificate_signature",
}

function source() {
	return {
		loadDocument: vi.fn(async () => ({ url: "https://files.test/doc.pdf" })),
		listFields: vi.fn(async () => []),
		saveField: vi.fn(async () => {}),
		saveFields: vi.fn(async (_documentId: string, _fields: SigningUiField[]) => {}),
		signField: vi.fn(async () => {}),
		submit: vi.fn(async () => {}),
	} satisfies SigningUiDataSource
}

async function renderEditor(
	props: { existingFields?: DocumentField[]; fieldablePageCount?: number } = {}
) {
	const dataSource = source()
	render(
		<FieldPlacementEditor
			documentId="doc-1"
			documentUrl="https://files.test/doc.pdf"
			recipients={[recipient]}
			existingFields={props.existingFields ?? [placed]}
			fieldablePageCount={props.fieldablePageCount}
			dataSource={dataSource}
		/>
	)
	await screen.findByTestId("page-container-2")
	await waitFor(() =>
		expect(screen.getByTestId("page-container-2").style.width).toBe(`${PAGE_SIZES[2]!.width}px`)
	)
	return dataSource
}

/** The element a pointer grabs the field by (the one with the pointer handler). */
function grabTarget(fieldId: string) {
	return screen.getByTestId(`field-label-${fieldId}`).parentElement!
}

function drag(
	target: HTMLElement,
	from: { x: number; y: number },
	moves: { x: number; y: number }[]
) {
	fireEvent.pointerDown(target, { pointerId: 1, clientX: from.x, clientY: from.y, button: 0 })
	for (const move of moves) {
		fireEvent.pointerMove(target, { pointerId: 1, clientX: move.x, clientY: move.y })
	}
	const last = moves.at(-1) ?? from
	fireEvent.pointerUp(target, { pointerId: 1, clientX: last.x, clientY: last.y })
}

async function lastSaved(dataSource: ReturnType<typeof source>) {
	await waitFor(() => expect(dataSource.saveFields).toHaveBeenCalled(), { timeout: 4000 })
	return dataSource.saveFields.mock.calls.at(-1)![1]
}

describe("dragging a field across pages (QUA-786)", () => {
	it("drops a field from page 1 onto page 2 in page 2's PDF points", async () => {
		const dataSource = await renderEditor()
		const page2 = pageBox(2)
		// Grab 10pt in from the field's corner, drop 300,100 into page 2.
		drag(grabTarget("f1"), { x: 82, y: 150 }, [
			{ x: 200, y: 400 },
			{ x: 300, y: page2.top + 100 },
		])
		const saved = await lastSaved(dataSource)
		expect(saved).toEqual([expect.objectContaining({ id: "f1", pageNumber: 2, x: 290, y: 90 })])
		// Re-rendered inside page 2, not page 1.
		expect(
			screen.getByTestId("page-container-2").contains(screen.getByTestId("field-label-f1"))
		).toBe(true)
	})

	it("clamps inside the larger target page and saves against that page's size", async () => {
		const dataSource = await renderEditor()
		const page2 = pageBox(2)
		drag(grabTarget("f1"), { x: 82, y: 150 }, [{ x: 790, y: page2.top + 611 }])
		const saved = await lastSaved(dataSource)
		// Page 2 is 792 wide: a page-1 (612) clamp would have pulled x back to 452.
		expect(saved).toEqual([expect.objectContaining({ pageNumber: 2, x: 632, y: 564 })])
	})

	it("converts through the current zoom", async () => {
		const dataSource = await renderEditor()
		fireEvent.click(screen.getAllByRole("button", { name: "Zoom in" })[0]!)
		await waitFor(() =>
			expect(screen.getByTestId("page-container-2").style.width).not.toBe("792px")
		)
		const scale = Number.parseFloat(screen.getByTestId("page-container-1").style.width) / 612
		expect(scale).not.toBe(1)
		const page2 = pageBox(2)
		drag(grabTarget("f1"), { x: (72 + 10) * scale, y: (140 + 10) * scale }, [
			{ x: 300 * scale, y: page2.top + 100 * scale },
		])
		const saved = (await lastSaved(dataSource))[0]!
		expect(saved.pageNumber).toBe(2)
		expect(saved.x).toBeCloseTo(290)
		expect(saved.y).toBeCloseTo(90)
	})

	it("refuses the certificate page and keeps the field at its last fieldable spot", async () => {
		const refusal = vi.spyOn(toast, "error")
		const dataSource = await renderEditor({ fieldablePageCount: 1 })
		const page2 = pageBox(2)
		drag(grabTarget("f1"), { x: 82, y: 150 }, [
			{ x: 200, y: 300 },
			{ x: 200, y: page2.top + 50 },
		])
		const saved = await lastSaved(dataSource)
		expect(saved).toEqual([expect.objectContaining({ pageNumber: 1, x: 190, y: 290 })])
		expect(refusal).toHaveBeenCalledWith(CERTIFICATE_PAGE_REFUSAL)
	})

	it("never moves the locked notary certificate field", async () => {
		const dataSource = await renderEditor({ existingFields: [placed, certificate] })
		const locked = screen.getByTestId("locked-field")
		const page2 = pageBox(2)
		drag(locked, { x: 310, y: 610 }, [{ x: 300, y: page2.top + 100 }])
		await new Promise(resolve => setTimeout(resolve, 1300))
		expect(dataSource.saveFields).not.toHaveBeenCalled()
		expect(
			screen.getByTestId("page-container-1").contains(screen.getByTestId("locked-field"))
		).toBe(true)
	})

	it("undoes and redoes a cross-page move as one step, and saves each", async () => {
		const dataSource = await renderEditor()
		const page2 = pageBox(2)
		drag(grabTarget("f1"), { x: 82, y: 150 }, [
			{ x: 150, y: 500 },
			{ x: 250, y: page2.top + 60 },
			{ x: 300, y: page2.top + 100 },
		])
		expect(await lastSaved(dataSource)).toEqual([expect.objectContaining({ pageNumber: 2 })])

		act(() => {
			fireEvent.keyDown(document, { key: "z", ctrlKey: true })
		})
		await waitFor(() =>
			expect(dataSource.saveFields.mock.calls.at(-1)![1]).toEqual([
				expect.objectContaining({ id: "f1", pageNumber: 1, x: 72, y: 140 }),
			])
		)
		expect(
			screen.getByTestId("page-container-1").contains(screen.getByTestId("field-label-f1"))
		).toBe(true)

		act(() => {
			fireEvent.keyDown(document, { key: "z", ctrlKey: true, shiftKey: true })
		})
		await waitFor(() =>
			expect(dataSource.saveFields.mock.calls.at(-1)![1]).toEqual([
				expect.objectContaining({ id: "f1", pageNumber: 2, x: 290, y: 90 }),
			])
		)
	})

	it("does not record a tap without movement", async () => {
		const dataSource = await renderEditor()
		drag(grabTarget("f1"), { x: 82, y: 150 }, [])
		await new Promise(resolve => setTimeout(resolve, 1300))
		expect(dataSource.saveFields).not.toHaveBeenCalled()
	})

	it("moves a field to another page from the field list", async () => {
		const dataSource = await renderEditor()
		fireEvent.click(screen.getByRole("button", { name: /fields \(1\)/i }))
		fireEvent.change(screen.getByRole("combobox", { name: /move .* to page/i }), {
			target: { value: "2" },
		})
		const saved = await lastSaved(dataSource)
		expect(saved).toEqual([expect.objectContaining({ pageNumber: 2, x: 72, y: 140 })])
	})
})
