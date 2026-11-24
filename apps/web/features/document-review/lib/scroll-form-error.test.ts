import { afterEach, describe, expect, it, vi } from "vitest"

import {
	closestScrollport,
	firstInvalidField,
	revealAndFocusFirstInvalidField,
	revealInScrollport,
} from "./scroll-form-error"

function rect(top: number, height: number, width = 320): DOMRect {
	return {
		x: 0,
		y: top,
		top,
		left: 0,
		right: width,
		bottom: top + height,
		width,
		height,
		toJSON() {
			return {}
		},
	} as DOMRect
}

function mount(html: string): HTMLElement {
	const root = document.createElement("div")
	root.innerHTML = html
	document.body.appendChild(root)
	return root
}

describe("firstInvalidField", () => {
	afterEach(() => {
		document.body.replaceChildren()
	})

	it("skips hidden, disabled, and non-focusable marks and uses the combobox", () => {
		const root = mount(`
			<input id="hidden-input" aria-invalid="true" hidden />
			<div style="display: none"><input id="display-none" aria-invalid="true" /></div>
			<div aria-hidden="true"><input id="aria-hidden" aria-invalid="true" /></div>
			<input id="type-hidden" type="hidden" aria-invalid="true" />
			<button role="combobox" id="disabled-combo" aria-invalid="true" disabled>Closed</button>
			<div aria-invalid="true">No control here</div>
			<label for="type">Document type</label>
			<button role="combobox" id="type" aria-invalid="true" aria-describedby="type-error">Type</button>
			<p id="type-error">This field is required.</p>
			<input id="later" aria-invalid="true" />
		`)

		const target = firstInvalidField(root)
		expect(target?.focus.id).toBe("type")
		expect(target?.reveal.map(node => node.id || node.tagName)).toEqual([
			"type",
			"LABEL",
			"type-error",
		])
	})

	it("focuses the first enabled radio inside an invalid radiogroup", () => {
		const root = mount(`
			<div role="radiogroup" aria-invalid="true" aria-labelledby="who-label" aria-describedby="who-error">
				<button type="button" role="radio" disabled>Hidden choice</button>
				<button type="button" role="radio" id="only-me">Only me</button>
				<button type="button" role="radio" id="others">Others</button>
			</div>
			<p id="who-label">Who signs</p>
			<p id="who-error">Choose who signs this document.</p>
			<input id="after" aria-invalid="true" />
		`)

		const target = firstInvalidField(root)
		expect(target?.focus.id).toBe("only-me")
		expect(target?.reveal.map(node => node.id)).toEqual(
			expect.arrayContaining(["only-me", "who-label", "who-error"])
		)
		expect(target?.focus === root.querySelector("#after")).toBe(false)
	})

	it("skips a disabled fieldset and a visibility-hidden control", () => {
		const root = mount(`
			<fieldset disabled>
				<input id="locked" aria-invalid="true" />
			</fieldset>
			<input id="invisible" aria-invalid="true" style="visibility: hidden" />
			<input id="open" aria-invalid="true" />
		`)

		expect(firstInvalidField(root)?.focus.id).toBe("open")
	})
})

describe("revealInScrollport", () => {
	const originalMatchMedia = window.matchMedia

	afterEach(() => {
		window.matchMedia = originalMatchMedia
		document.body.replaceChildren()
		vi.restoreAllMocks()
	})

	function scrollerWith(): HTMLElement {
		const scroller = document.createElement("div")
		document.body.appendChild(scroller)
		Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 180 })
		Object.defineProperty(scroller, "scrollTop", { configurable: true, writable: true, value: 0 })
		scroller.scrollTo = vi.fn()
		vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(0, 180))
		return scroller
	}

	it("scrolls only its container far enough to show the label and the error", () => {
		const label = document.createElement("label")
		const input = document.createElement("input")
		const error = document.createElement("p")
		const scroller = scrollerWith()
		scroller.append(label, input, error)
		vi.spyOn(label, "getBoundingClientRect").mockReturnValue(rect(860, 20))
		vi.spyOn(input, "getBoundingClientRect").mockReturnValue(rect(900, 40))
		vi.spyOn(error, "getBoundingClientRect").mockReturnValue(rect(970, 18))
		const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
		document.documentElement.scrollTo = vi.fn()
		const originalIntoView = Element.prototype.scrollIntoView
		Element.prototype.scrollIntoView = vi.fn()

		revealInScrollport(scroller, [input, label, error])

		// Union bottom 988 sits past the 168px padded viewport, so the scroller moves by 820.
		expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 820, behavior: "smooth" })
		expect(windowScroll).not.toHaveBeenCalled()
		expect(document.documentElement.scrollTo).not.toHaveBeenCalled()
		expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
		Element.prototype.scrollIntoView = originalIntoView
	})

	it("jumps when reduced motion is requested", () => {
		window.matchMedia = vi.fn().mockImplementation((query: string) => ({
			matches: query === "(prefers-reduced-motion: reduce)",
			media: query,
			onchange: null,
			addListener: vi.fn(),
			removeListener: vi.fn(),
			addEventListener: vi.fn(),
			removeEventListener: vi.fn(),
			dispatchEvent: vi.fn(),
		}))
		const input = document.createElement("input")
		const scroller = scrollerWith()
		scroller.append(input)
		vi.spyOn(input, "getBoundingClientRect").mockReturnValue(rect(400, 30))

		revealInScrollport(scroller, [input])

		expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 262, behavior: "auto" })
	})

	it("leaves the scrollport alone when the label and error are already visible", () => {
		const input = document.createElement("input")
		const scroller = scrollerWith()
		scroller.append(input)
		vi.spyOn(input, "getBoundingClientRect").mockReturnValue(rect(40, 30))

		revealInScrollport(scroller, [input])

		expect(scroller.scrollTo).not.toHaveBeenCalled()
	})

	it("aligns a block taller than the scrollport to the label", () => {
		const label = document.createElement("label")
		const error = document.createElement("p")
		const scroller = scrollerWith()
		scroller.append(label, error)
		vi.spyOn(label, "getBoundingClientRect").mockReturnValue(rect(500, 20))
		vi.spyOn(error, "getBoundingClientRect").mockReturnValue(rect(800, 20))

		revealInScrollport(scroller, [label, error])

		// 320px block cannot fit the 156px padded view, so the label's top is pinned.
		expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 488, behavior: "smooth" })
	})
})

describe("revealAndFocusFirstInvalidField", () => {
	afterEach(() => {
		document.body.replaceChildren()
		vi.restoreAllMocks()
	})

	it("focuses the first invalid field and scrolls only the overflow parent", () => {
		const scroller = document.createElement("div")
		scroller.style.overflowY = "auto"
		Object.defineProperty(scroller, "clientHeight", { configurable: true, value: 180 })
		Object.defineProperty(scroller, "scrollTop", { configurable: true, writable: true, value: 0 })
		scroller.scrollTo = vi.fn()
		vi.spyOn(scroller, "getBoundingClientRect").mockReturnValue(rect(0, 180))
		const input = document.createElement("input")
		input.id = "signed-at"
		input.setAttribute("aria-invalid", "true")
		scroller.append(input)
		document.body.append(scroller)
		vi.spyOn(input, "getBoundingClientRect").mockReturnValue(rect(400, 30))
		const focus = vi.spyOn(input, "focus")
		const windowScroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
		Element.prototype.scrollIntoView = vi.fn()

		expect(closestScrollport(input)).toBe(scroller)
		const focused = revealAndFocusFirstInvalidField(scroller)
		expect(focused).toBe(input)
		expect(focus).toHaveBeenCalledWith({ preventScroll: true })
		expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 262, behavior: "smooth" })
		expect(windowScroll).not.toHaveBeenCalled()
		expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
	})
})
