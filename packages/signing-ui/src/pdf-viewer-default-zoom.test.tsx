import { act, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { AUTO_FIT_MOBILE_BREAKPOINT, computeFitScale, defaultFitScale } from "./fit-scale"

type PageProps = {
	onLoadSuccess?: (page: {
		width: number
		height: number
		originalWidth: number
		originalHeight: number
	}) => void
}
type DocumentProps = {
	children?: React.ReactNode
	onLoadSuccess?: (info: { numPages: number }) => void
}
const lastDocumentProps: { current: DocumentProps | null } = { current: null }

// A US Letter page at 72dpi, the usual case.
const LETTER = { width: 612, height: 792 }

vi.mock("@repo/signing-ui/pdf", async () => {
	const React = await import("react")
	return {
		Document: (props: DocumentProps) => {
			lastDocumentProps.current = props
			return <div data-testid="pdf-document">{props.children}</div>
		},
		Page: ({ onLoadSuccess }: PageProps) => {
			React.useEffect(() => {
				onLoadSuccess?.({
					width: LETTER.width,
					height: LETTER.height,
					originalWidth: LETTER.width,
					originalHeight: LETTER.height,
				})
			}, [onLoadSuccess])
			return <div data-testid="pdf-page" />
		},
	}
})

let resizeCallback: ResizeObserverCallback | null = null

function setViewportWidth(width: number) {
	Object.defineProperty(window, "innerWidth", { value: width, configurable: true, writable: true })
}

const { PdfViewerWithOverlay } = await import("./pdf-viewer-with-overlay")

/** Mounts the signing viewer in a pane of `paneWidth` and returns the zoom it opens at. */
async function openZoom(paneWidth: number, viewportWidth: number) {
	setViewportWidth(viewportWidth)
	render(
		<PdfViewerWithOverlay fileUrl="https://example.test/doc.pdf" fields={[]} fitMode="width" />
	)
	act(() => lastDocumentProps.current?.onLoadSuccess?.({ numPages: 1 }))
	act(() => {
		resizeCallback?.(
			[{ contentRect: { width: paneWidth, height: 900 } } as ResizeObserverEntry],
			{} as ResizeObserver
		)
	})
	await act(async () => {
		await vi.advanceTimersByTimeAsync(300)
	})
	return screen.getByText(/^\d+%$/).textContent
}

beforeEach(() => {
	vi.useFakeTimers()
	resizeCallback = null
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
	vi.stubGlobal(
		"ResizeObserver",
		class {
			constructor(callback: ResizeObserverCallback) {
				resizeCallback = callback
			}
			observe() {}
			disconnect() {}
			unobserve() {}
		}
	)
})

afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

describe("defaultFitScale", () => {
	it("keeps a desktop default at or below 100% however wide the pane is", () => {
		expect(defaultFitScale(2.2, false)).toBe(1)
		expect(defaultFitScale(1, false)).toBe(1)
	})

	it("still shrinks a desktop default to fit a narrow pane", () => {
		expect(defaultFitScale(0.6, false)).toBe(0.6)
	})

	it("lets a small screen fill the width", () => {
		expect(defaultFitScale(1.5, true)).toBe(1.5)
	})
})

describe("signing viewer default zoom matches the placement editor", () => {
	const fitFor = (paneWidth: number) =>
		computeFitScale({
			fitMode: "width",
			available: { width: paneWidth, height: 900 },
			page: LETTER,
		})!

	it("opens at 100%, not the raw fit, on a wide desktop pane", async () => {
		// 1440 − 32 padding fits to ~2.3x; the plot editor would cap this at 100%.
		expect(fitFor(1440 - 32)).toBeGreaterThan(2)
		expect(await openZoom(1440, 1920)).toBe(
			`${Math.round(defaultFitScale(fitFor(1440 - 32), false) * 100)}%`
		)
		expect(screen.getByText("100%")).toBeInTheDocument()
	})

	it("scales down to fit on a narrow desktop pane, like the plot editor", async () => {
		const expected = Math.round(defaultFitScale(fitFor(500 - 32), false) * 100)
		expect(expected).toBeLessThan(100)
		expect(await openZoom(500, 1400)).toBe(`${expected}%`)
	})

	it("fills the width below the shared breakpoint, like the plot editor", async () => {
		const viewport = AUTO_FIT_MOBILE_BREAKPOINT - 200
		const expected = Math.round(defaultFitScale(fitFor(1000 - 32), true) * 100)
		expect(expected).toBeGreaterThan(100)
		expect(await openZoom(1000, viewport)).toBe(`${expected}%`)
	})
})
