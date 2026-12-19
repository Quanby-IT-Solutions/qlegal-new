import { deflateSync } from "node:zlib"
import { act, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { FieldOverlay } from "./pdf-viewer-with-overlay"

type DocumentProps = {
	children?: React.ReactNode
	onLoadSuccess?: (info: { numPages: number }) => void
}
const lastDocumentProps: { current: DocumentProps | null } = { current: null }

vi.mock("@repo/signing-ui/pdf", () => ({
	Document: (props: DocumentProps) => {
		lastDocumentProps.current = props
		return <div data-testid="pdf-document">{props.children}</div>
	},
	Page: () => <div data-testid="pdf-page" />,
}))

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

/** Minimal 8-bit RGBA PNG writer (filter 0) for fixtures. */
function crc32(buf: Uint8Array): number {
	let c = ~0
	for (const b of buf) {
		c ^= b
		for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
	}
	return ~c >>> 0
}
function chunk(type: string, data: Uint8Array): Uint8Array {
	const out = new Uint8Array(12 + data.length)
	const v = new DataView(out.buffer)
	v.setUint32(0, data.length)
	out.set(new TextEncoder().encode(type), 4)
	out.set(data, 8)
	v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
	return out
}
function pngDataUrl(
	width: number,
	height: number,
	pixel: (x: number, y: number) => [number, number, number, number]
): string {
	const raw = new Uint8Array((width * 4 + 1) * height)
	for (let y = 0; y < height; y++) {
		raw[y * (width * 4 + 1)] = 0
		for (let x = 0; x < width; x++) raw.set(pixel(x, y), y * (width * 4 + 1) + 1 + x * 4)
	}
	const ihdr = new Uint8Array(13)
	const v = new DataView(ihdr.buffer)
	v.setUint32(0, width)
	v.setUint32(4, height)
	ihdr[8] = 8
	ihdr[9] = 6
	const parts = [
		new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
		chunk("IHDR", ihdr),
		chunk("IDAT", new Uint8Array(deflateSync(raw))),
		chunk("IEND", new Uint8Array()),
	]
	const total = parts.reduce((n, p) => n + p.length, 0)
	const bytes = new Uint8Array(total)
	let at = 0
	for (const p of parts) {
		bytes.set(p, at)
		at += p.length
	}
	return `data:image/png;base64,${Buffer.from(bytes).toString("base64")}`
}

const clear: [number, number, number, number] = [0, 0, 0, 0]
const black: [number, number, number, number] = [0, 0, 0, 255]
// Vertical stroke on a wide pad canvas: landscape image, portrait ink.
const verticalOnWidePad = pngDataUrl(500, 200, (x, y) =>
	(x >= 240 && x <= 258 && y >= 10 && y <= 190) || (x >= 200 && x <= 300 && y >= 150 && y <= 160)
		? black
		: clear
)
const horizontal = pngDataUrl(500, 200, (x, y) =>
	y >= 95 && y <= 105 && x >= 20 && x <= 480 ? black : clear
)

function overlay(overrides: Partial<FieldOverlay> = {}): FieldOverlay {
	return {
		id: "f1",
		type: "SIGNATURE",
		label: "Sign here",
		position: { x: 40, y: 60, pageNumber: 1 },
		size: { width: 200, height: 60 },
		signed: true,
		signatureValue: verticalOnWidePad,
		...overrides,
	}
}

function renderOverlay(fields: FieldOverlay[]) {
	render(<PDFViewerWithOverlay fileUrl="https://example.test/doc.pdf" fields={fields} />)
	act(() => lastDocumentProps.current?.onLoadSuccess?.({ numPages: 1 }))
}

const content = (id = "f1") => screen.getByTestId(`signing-field-content-${id}`)

describe("signing view — vertical signatures auto-rotate in horizontal plotted fields", () => {
	it("turns a vertical drawn signature 90° counter-clockwise (270° clockwise)", async () => {
		renderOverlay([overlay()])
		await waitFor(() => expect(content()).toHaveAttribute("data-rotation", "270"))
		expect(content().getAttribute("style")).toContain("rotate(270deg)")
	})

	it("leaves a horizontal signature upright", async () => {
		renderOverlay([overlay({ signatureValue: horizontal })])
		await act(async () => {
			await new Promise(r => setTimeout(r, 50))
		})
		expect(content()).toHaveAttribute("data-rotation", "0")
	})

	it("does not turn sideways fields (land-margin rotation 270) or initials", async () => {
		renderOverlay([
			overlay({ id: "side", rotation: 270, size: { width: 60, height: 200 } }),
			overlay({ id: "ini", type: "INITIAL", size: { width: 60, height: 60 } }),
		])
		await act(async () => {
			await new Promise(r => setTimeout(r, 50))
		})
		expect(content("side")).toHaveAttribute("data-rotation", "270")
		expect(content("side")).toHaveAttribute("data-auto-rotation", "0")
		expect(content("ini")).toHaveAttribute("data-rotation", "0")
	})

	it("adds the auto turn to a field the ENP turned 180°", async () => {
		renderOverlay([overlay({ rotation: 180 })])
		await waitFor(() => expect(content()).toHaveAttribute("data-rotation", "90"))
	})
})
