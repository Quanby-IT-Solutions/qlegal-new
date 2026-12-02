import * as React from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { SignaturePadRef } from "./signature-pad"

const toastError = vi.fn()
const toastInfo = vi.fn()
vi.mock("sonner", () => ({
	toast: {
		error: (...args: unknown[]) => toastError(...args),
		success: vi.fn(),
		info: (...args: unknown[]) => toastInfo(...args),
	},
}))

const loadSignatureUpload = vi.fn()
const renderProcessedSignature = vi.fn()
vi.mock("./remove-signature-background", async importOriginal => {
	const actual = await importOriginal<typeof import("./remove-signature-background")>()
	return {
		...actual,
		loadSignatureUpload: (...args: unknown[]) => loadSignatureUpload(...args),
		renderProcessedSignature: (...args: unknown[]) => renderProcessedSignature(...args),
	}
})

const { SignaturePad } = await import("./signature-pad")

const DEFAULT_SIGNATURE = "data:image/png;base64,SAVED"
const DRAWN_DATA_URL = "data:image/png;base64,DRAWN"
const ORIGINAL_UPLOAD = "data:image/png;base64,ORIGINAL"
const PROCESSED_UPLOAD = "data:image/png;base64,PROCESSED"
const UPLOAD_SOURCE = {
	data: new Uint8ClampedArray(4),
	width: 1,
	height: 1,
}
const UPLOAD_ANALYSIS = { kind: "opaque" as const, source: UPLOAD_SOURCE }

/**
 * jsdom has no 2D context and no canvas encoder, so every pixel path in the pad
 * — ink detection, `toDataURL`, the backing-store resize — returns nothing
 * useful unless it is stood up here. `inkAlpha` is the one knob the tests
 * need: it decides what `canvasHasInk` sees.
 */
function stubCanvas({ inkAlpha = 0 }: { inkAlpha?: number } = {}) {
	const context = {
		clearRect: vi.fn(),
		fillRect: vi.fn(),
		beginPath: vi.fn(),
		moveTo: vi.fn(),
		lineTo: vi.fn(),
		stroke: vi.fn(),
		arc: vi.fn(),
		fill: vi.fn(),
		closePath: vi.fn(),
		save: vi.fn(),
		restore: vi.fn(),
		scale: vi.fn(),
		drawImage: vi.fn(),
		setTransform: vi.fn(),
		globalCompositeOperation: "source-over",
		lineWidth: 1,
		lineCap: "round",
		lineJoin: "round",
		strokeStyle: "#000",
		fillStyle: "#000",
		// One opaque-or-not pixel is enough: the detector scans every 4th byte
		// and returns on the first non-zero alpha.
		getImageData: vi.fn(() => ({ data: new Uint8ClampedArray([0, 0, 0, inkAlpha]) })),
	}

	vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(
		context as unknown as CanvasRenderingContext2D
	)
	vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(DRAWN_DATA_URL)
	// Canvases are 0×0 in jsdom, and both the ink scan and `rememberDrawing`
	// bail out on a zero width.
	vi.spyOn(HTMLCanvasElement.prototype, "getBoundingClientRect").mockReturnValue({
		width: 600,
		height: 200,
		top: 0,
		left: 0,
		right: 600,
		bottom: 200,
		x: 0,
		y: 0,
		toJSON: () => ({}),
	})
	Object.defineProperty(HTMLCanvasElement.prototype, "width", {
		configurable: true,
		get: () => 600,
		set: () => {},
	})
	Object.defineProperty(HTMLCanvasElement.prototype, "height", {
		configurable: true,
		get: () => 200,
		set: () => {},
	})

	return context
}

function renderPad(props: Partial<React.ComponentProps<typeof SignaturePad>> = {}) {
	const ref = React.createRef<SignaturePadRef>()
	const onSignatureChange = vi.fn()
	const result = render(<SignaturePad ref={ref} onSignatureChange={onSignatureChange} {...props} />)
	return { ...result, ref, onSignatureChange }
}

const tab = (name: "Draw" | "Type" | "Upload" | "Default") => screen.getByRole("tab", { name })

beforeEach(() => {
	toastError.mockClear()
	stubCanvas()
})

afterEach(() => {
	vi.restoreAllMocks()
})

describe("SignaturePad tab selection", () => {
	it("opens on Draw when the signer has no saved signature", () => {
		renderPad()
		expect(tab("Draw")).toHaveAttribute("aria-selected", "true")
	})

	it("opens on Default when a saved signature exists", () => {
		renderPad({ defaultSignature: DEFAULT_SIGNATURE })
		expect(tab("Default")).toHaveAttribute("aria-selected", "true")
	})

	it("switches to Default when the saved signature arrives after mount", () => {
		// The query usually resolves after the first render. A `useState`
		// initialiser would already have settled on Draw and left the signer
		// staring at an empty canvas despite having a signature on file.
		const { rerender } = renderPad()
		expect(tab("Draw")).toHaveAttribute("aria-selected", "true")

		rerender(<SignaturePad defaultSignature={DEFAULT_SIGNATURE} />)

		expect(tab("Default")).toHaveAttribute("aria-selected", "true")
	})

	it("keeps the signer's own choice once they have made one", async () => {
		const user = userEvent.setup()
		const { rerender } = renderPad()

		await user.click(tab("Type"))
		rerender(<SignaturePad defaultSignature={DEFAULT_SIGNATURE} />)

		// A late-arriving default must not yank the signer off the tab they picked.
		expect(tab("Type")).toHaveAttribute("aria-selected", "true")
	})
})

describe("SignaturePad typed signatures", () => {
	it("reports a typed name as a signature and carries the text, not an image", async () => {
		const user = userEvent.setup()
		const { ref, onSignatureChange } = renderPad()

		await user.click(tab("Type"))
		await user.type(screen.getByLabelText("Type your signature"), "Juan Dela Cruz")

		await waitFor(() => expect(onSignatureChange).toHaveBeenCalledWith(true))
		expect(ref.current?.getSignatureType()).toBe("typed")
		expect(ref.current?.getSignatureText()).toBe("Juan Dela Cruz")
		// A typed name is rendered as text by the consumer, so there is
		// deliberately no data URL for it.
		expect(ref.current?.getSignatureData()).toBeNull()
	})

	it("does not count whitespace as a typed signature", async () => {
		const user = userEvent.setup()
		const { ref } = renderPad()

		await user.click(tab("Type"))
		await user.type(screen.getByLabelText("Type your signature"), "   ")

		expect(ref.current?.getSignatureType()).toBeNull()
	})

	it("shows a preview of what will be applied", async () => {
		const user = userEvent.setup()
		renderPad()

		await user.click(tab("Type"))
		await user.type(screen.getByLabelText("Type your signature"), "Maria")

		expect(screen.getByText("Maria", { selector: "p" })).toBeInTheDocument()
	})
})

describe("SignaturePad uploads", () => {
	beforeEach(() => {
		loadSignatureUpload.mockReset()
		renderProcessedSignature.mockReset()
		loadSignatureUpload.mockResolvedValue({
			source: UPLOAD_SOURCE,
			analysis: UPLOAD_ANALYSIS,
			originalDataUrl: ORIGINAL_UPLOAD,
			processedDataUrl: PROCESSED_UPLOAD,
		})
		renderProcessedSignature.mockReturnValue(PROCESSED_UPLOAD)
	})

	it("selects a successfully uploaded mark immediately", async () => {
		const user = userEvent.setup()
		const { ref, onSignatureChange } = renderPad()
		await user.click(tab("Upload"))
		dropFile(new File(["image"], "signature.png", { type: "image/png" }))
		await waitFor(() => expect(ref.current?.getSignatureType()).toBe("uploaded"))
		expect(ref.current?.getSignatureData()).toBe(PROCESSED_UPLOAD)
		expect(onSignatureChange).toHaveBeenLastCalledWith(true)
		expect(screen.getByAltText("Signature with background removed")).toBeInTheDocument()
		expect(screen.getByLabelText("Background removal sensitivity")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Keep original" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Auto" })).toHaveAttribute("aria-pressed", "true")
		expect(screen.getByText(/Photograph on plain paper in even light/)).toBeInTheDocument()
		expect(loadSignatureUpload).toHaveBeenCalledWith(expect.any(File), 50, "auto")
	})

	it("can keep the original photo instead of the keyed image", async () => {
		const user = userEvent.setup()
		const { ref } = renderPad()
		await user.click(tab("Upload"))
		dropFile(new File(["image"], "signature.png", { type: "image/png" }))
		await waitFor(() => expect(ref.current?.getSignatureData()).toBe(PROCESSED_UPLOAD))

		await user.click(screen.getByRole("button", { name: "Keep original" }))
		expect(ref.current?.getSignatureData()).toBe(ORIGINAL_UPLOAD)
		expect(screen.getByAltText("Original signature upload")).toBeInTheDocument()
		expect(screen.getByLabelText("Background removal sensitivity")).toBeDisabled()
	})

	it("re-keys the upload when the sensitivity slider moves", async () => {
		renderProcessedSignature.mockReturnValue("data:image/png;base64,REKEYED")
		const user = userEvent.setup()
		const { ref } = renderPad()
		await user.click(tab("Upload"))
		dropFile(new File(["image"], "signature.png", { type: "image/png" }))
		await waitFor(() => expect(ref.current?.getSignatureData()).toBe(PROCESSED_UPLOAD))

		const slider = screen.getByLabelText("Background removal sensitivity")
		fireEvent.change(slider, { target: { value: "70" } })
		fireEvent.change(slider, { target: { value: "80" } })
		// Debounced: nothing is re-keyed until the slider settles, then once.
		expect(renderProcessedSignature).not.toHaveBeenCalled()
		await waitFor(() => expect(ref.current?.getSignatureData()).toBe("data:image/png;base64,REKEYED"))
		expect(renderProcessedSignature).toHaveBeenCalledTimes(1)
		expect(renderProcessedSignature).toHaveBeenCalledWith(UPLOAD_ANALYSIS, 80, "auto")
	})

	it("re-colours the ink from the chips", async () => {
		renderProcessedSignature.mockReturnValue("data:image/png;base64,BLUE")
		const user = userEvent.setup()
		const { ref } = renderPad()
		await user.click(tab("Upload"))
		dropFile(new File(["image"], "signature.png", { type: "image/png" }))
		await waitFor(() => expect(ref.current?.getSignatureData()).toBe(PROCESSED_UPLOAD))

		await user.click(screen.getByRole("button", { name: "Blue" }))
		expect(renderProcessedSignature).toHaveBeenCalledWith(UPLOAD_ANALYSIS, 50, "blue")
		expect(ref.current?.getSignatureData()).toBe("data:image/png;base64,BLUE")
		expect(screen.getByRole("button", { name: "Blue" })).toHaveAttribute("aria-pressed", "true")
	})

	it("disables the slider for an image that is already transparent", async () => {
		loadSignatureUpload.mockResolvedValue({
			source: UPLOAD_SOURCE,
			analysis: { kind: "transparent", source: UPLOAD_SOURCE },
			originalDataUrl: ORIGINAL_UPLOAD,
			processedDataUrl: PROCESSED_UPLOAD,
		})
		const user = userEvent.setup()
		const { ref } = renderPad()
		await user.click(tab("Upload"))
		dropFile(new File(["image"], "signature.png", { type: "image/png" }))
		await waitFor(() => expect(ref.current?.getSignatureData()).toBe(PROCESSED_UPLOAD))

		expect(screen.getByLabelText("Background removal sensitivity")).toBeDisabled()
		expect(screen.getByText(/already has a transparent background/)).toBeInTheDocument()
	})

	/** Used when a decode failure is simulated without going through loadSignatureUpload. */
	function stubImageDecode(succeed: boolean) {
		class StubImage {
			onload: (() => void) | null = null
			onerror: (() => void) | null = null
			width = 400
			height = 100
			set src(_value: string) {
				queueMicrotask(() => (succeed ? this.onload?.() : this.onerror?.()))
			}
		}
		vi.stubGlobal("Image", StubImage)
	}

	/**
	 * `fireEvent`, not `userEvent.upload`.
	 *
	 * `userEvent` enforces the input's `accept` attribute and silently drops a
	 * non-matching file, so it can never reach the handler — which would make
	 * these two tests vacuously green. In a real browser `accept` is only a
	 * filter on the picker: a drag-and-drop, or a file whose type the OS
	 * reports differently, arrives anyway. The JS guard is the real check, and
	 * that is what is under test here.
	 */
	function dropFile(file: File) {
		const input = screen.getByLabelText("Upload signature image") as HTMLInputElement
		Object.defineProperty(input, "files", { configurable: true, value: [file] })
		fireEvent.change(input)
	}

	it("rejects a file that is not a PNG or JPG", async () => {
		renderPad()
		await userEvent.click(tab("Upload"))
		const input = screen.getByLabelText("Upload signature image")
		const file = new File(["gif"], "signature.gif", { type: "image/gif" })
		fireEvent.change(input, { target: { files: [file] } })
		expect(toastError).toHaveBeenCalledWith("Please choose a PNG or JPG image")
	})

	it("rejects an image larger than 5 MB", async () => {
		renderPad()
		await userEvent.click(tab("Upload"))
		const input = screen.getByLabelText("Upload signature image")
		const file = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "signature.png", {
			type: "image/png",
		})
		fireEvent.change(input, { target: { files: [file] } })
		expect(toastError).toHaveBeenCalledWith(
			"That image is too large. Please choose a PNG or JPG up to 5 MB."
		)
	})

	it("rejects a non-image file before reading it", async () => {
		const user = userEvent.setup()
		const { ref } = renderPad()

		await user.click(tab("Upload"))
		dropFile(new File(["not an image"], "contract.pdf", { type: "application/pdf" }))

		expect(toastError).toHaveBeenCalledWith("Please choose a PNG or JPG image")
		expect(ref.current?.getSignatureType()).toBeNull()
	})

	it("explains the HEIC case rather than failing silently", async () => {
		// An iPhone photo is HEIC, which no browser can decode — the single most
		// likely upload failure, and the one worth naming.
		stubImageDecode(false)
		const user = userEvent.setup()
		const { ref } = renderPad()

		await user.click(tab("Upload"))
		dropFile(new File(["\x89PNG"], "photo.heic", { type: "image/heic" }))

		await waitFor(() =>
			expect(toastError).toHaveBeenCalledWith(
				"That image could not be read",
				expect.objectContaining({ description: expect.stringContaining("HEIC") })
			)
		)
		expect(ref.current?.getSignatureType()).toBeNull()
	})
})

describe("SignaturePad saved default", () => {
	it("notifies the host with a readable saved mark on mount", () => {
		const ref = React.createRef<SignaturePadRef>()
		const onSignatureChange = vi.fn((ready: boolean) => {
			if (ready) expect(ref.current?.getSignatureType()).toBe("default")
		})
		render(
			<SignaturePad
				ref={ref}
				defaultSignature={DEFAULT_SIGNATURE}
				onSignatureChange={onSignatureChange}
			/>
		)
		expect(onSignatureChange).toHaveBeenCalledWith(true)
		expect(screen.getByText("Default signature selected")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /^use default$/i })).not.toBeInTheDocument()
	})

	it("notifies the host when a saved mark arrives asynchronously", () => {
		const ref = React.createRef<SignaturePadRef>()
		const onSignatureChange = vi.fn()
		const { rerender } = render(<SignaturePad ref={ref} onSignatureChange={onSignatureChange} />)
		rerender(
			<SignaturePad
				ref={ref}
				defaultSignature={DEFAULT_SIGNATURE}
				onSignatureChange={onSignatureChange}
			/>
		)
		expect(onSignatureChange).toHaveBeenLastCalledWith(true)
		expect(ref.current?.getSignatureData()).toBe(DEFAULT_SIGNATURE)
	})

	it("keeps a freshly drawn mark selected when a saved signature arrives later", () => {
		stubCanvas({ inkAlpha: 255 })
		const ref = React.createRef<SignaturePadRef>()
		const onSignatureChange = vi.fn()
		const { container, rerender } = render(
			<SignaturePad ref={ref} onSignatureChange={onSignatureChange} />
		)
		const canvas = container.querySelector("canvas")!
		fireEvent.mouseDown(canvas, { clientX: 10, clientY: 10 })
		fireEvent.mouseUp(canvas)
		expect(ref.current?.getSignatureType()).toBe("drawn")
		expect(onSignatureChange).toHaveBeenLastCalledWith(true)
		rerender(
			<SignaturePad
				ref={ref}
				defaultSignature={DEFAULT_SIGNATURE}
				onSignatureChange={onSignatureChange}
			/>
		)
		expect(tab("Draw")).toHaveAttribute("aria-selected", "true")
		expect(ref.current?.getSignatureData()).toBe(DRAWN_DATA_URL)
	})

	it("treats opening the Default tab as the choice, with no extra click", () => {
		// Requiring a separate "Use Default" press cost two clicks per field, and
		// the pad remounts per field so the choice never stuck.
		const { ref } = renderPad({ defaultSignature: DEFAULT_SIGNATURE })

		expect(ref.current?.isEmpty()).toBe(false)
		expect(ref.current?.getSignatureType()).toBe("default")
		expect(ref.current?.getSignatureData()).toBe(DEFAULT_SIGNATURE)
	})

	it("is empty on the Default tab when there is nothing saved", async () => {
		const user = userEvent.setup()
		const { ref } = renderPad()

		await user.click(tab("Default"))

		expect(ref.current?.getSignatureType()).toBeNull()
		expect(ref.current?.isEmpty()).toBe(true)
	})

	it("says it is still loading rather than claiming there is no default", () => {
		// Otherwise the tab tells the signer something untrue for the duration
		// of the request.
		renderPad({ isLoadingDefaultSignature: true })
		expect(screen.queryByText(/no default signature/i)).not.toBeInTheDocument()
	})
})


	it("opens on Default and applies a saved typed name", () => {
		const { ref, onSignatureChange } = renderPad({ defaultTypedText: "Elena Reyes" })
		expect(tab("Default")).toHaveAttribute("aria-selected", "true")
		expect(screen.getByText("Elena Reyes")).toBeInTheDocument()
		expect(ref.current?.getSignatureType()).toBe("typed")
		expect(ref.current?.getSignatureText()).toBe("Elena Reyes")
		expect(ref.current?.getSignatureData()).toBeNull()
		expect(onSignatureChange).toHaveBeenCalledWith(true)
	})

	it("prefers a saved image over typed text on the Default tab", () => {
		const { ref } = renderPad({
			defaultSignature: DEFAULT_SIGNATURE,
			defaultTypedText: "Elena Reyes",
		})
		expect(ref.current?.getSignatureType()).toBe("default")
		expect(ref.current?.getSignatureData()).toBe(DEFAULT_SIGNATURE)
	})

describe("SignaturePad save-as-default control", () => {
	it("is absent entirely when the caller offers no handler", async () => {
		const user = userEvent.setup()
		stubCanvas({ inkAlpha: 255 })
		renderPad()

		await user.click(tab("Draw"))

		expect(screen.queryByRole("button", { name: /save as default/i })).not.toBeInTheDocument()
	})

	it("is not offered for a typed name, which is not a new mark", async () => {
		const user = userEvent.setup()
		renderPad({ onSaveAsDefault: vi.fn() })

		await user.click(tab("Type"))
		await user.type(screen.getByLabelText("Type your signature"), "Juan")

		expect(screen.queryByRole("button", { name: /save as default/i })).not.toBeInTheDocument()
	})
})

describe("SignaturePad imperative handle", () => {
	it("clears every mode and reports back to the parent", async () => {
		const user = userEvent.setup()
		const { ref, onSignatureChange } = renderPad()

		await user.click(tab("Type"))
		await user.type(screen.getByLabelText("Type your signature"), "Juan")
		onSignatureChange.mockClear()

		act(() => ref.current?.clear())

		expect(onSignatureChange).toHaveBeenCalledWith(false)
		expect(ref.current?.getSignatureText()).toBe("")
		expect(ref.current?.getSignatureType()).toBeNull()
		expect(ref.current?.isEmpty()).toBe(true)
	})

	it("reads the current mark through refs, so it is valid mid-event", async () => {
		// The handle is invoked before React re-renders; reading state there
		// reported a just-typed signature's type as null and made it
		// unsubmittable.
		const user = userEvent.setup()
		const { ref } = renderPad()

		await user.click(tab("Type"))
		const input = screen.getByLabelText("Type your signature")
		await user.type(input, "A")

		expect(ref.current?.getSignatureText()).toBe("A")
	})
})
