import * as React from "react"
import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it } from "vitest"

import { useMobileKeyboardOpen } from "./use-mobile-keyboard-open"

class FakeViewport extends EventTarget {
	height = 800
	offsetTop = 0
}

function Probe({ enabled = true }: { enabled?: boolean }) {
	const sheetRef = React.useRef<HTMLDivElement>(null)
	const open = useMobileKeyboardOpen(enabled, sheetRef)
	return (
		<div>
			<input aria-label="Purpose" />
			<input type="checkbox" aria-label="Agree" />
			<div ref={sheetRef}>
				<input aria-label="In sheet" />
			</div>
			<output data-testid="state">{open ? "open" : "closed"}</output>
		</div>
	)
}

describe("useMobileKeyboardOpen", () => {
	const innerHeight = window.innerHeight
	const original = Object.getOwnPropertyDescriptor(window, "visualViewport")
	let viewport: FakeViewport
	const resizeTo = (height: number) =>
		act(() => {
			viewport.height = height
			viewport.dispatchEvent(new Event("resize"))
		})
	beforeEach(() => {
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 })
		viewport = new FakeViewport()
		Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
	})
	afterEach(() => {
		Object.defineProperty(window, "innerHeight", { configurable: true, value: innerHeight })
		if (original) Object.defineProperty(window, "visualViewport", original)
		else delete (window as { visualViewport?: unknown }).visualViewport
	})

	it("opens only with a focused text field and a clearly shorter visible area", () => {
		render(<Probe />)
		const state = screen.getByTestId("state")
		resizeTo(450)
		expect(state).toHaveTextContent("closed")
		resizeTo(800)
		fireEvent.focusIn(screen.getByLabelText("Purpose"))
		screen.getByLabelText("Purpose").focus()
		expect(state).toHaveTextContent("closed")
		resizeTo(450)
		expect(state).toHaveTextContent("open")
		act(() => screen.getByLabelText("Purpose").blur())
		return new Promise<void>(resolve =>
			setTimeout(() => {
				expect(state).toHaveTextContent("closed")
				resolve()
			}, 10)
		)
	})

	it("stays closed for small viewport changes, checkboxes and fields inside the ignored area", () => {
		render(<Probe />)
		const state = screen.getByTestId("state")
		screen.getByLabelText("Purpose").focus()
		resizeTo(740)
		expect(state).toHaveTextContent("closed")
		act(() => screen.getByLabelText("Agree").focus())
		resizeTo(450)
		expect(state).toHaveTextContent("closed")
		act(() => screen.getByLabelText("In sheet").focus())
		expect(state).toHaveTextContent("closed")
	})

	it("is always closed when disabled", () => {
		render(<Probe enabled={false} />)
		screen.getByLabelText("Purpose").focus()
		resizeTo(450)
		expect(screen.getByTestId("state")).toHaveTextContent("closed")
	})
})
