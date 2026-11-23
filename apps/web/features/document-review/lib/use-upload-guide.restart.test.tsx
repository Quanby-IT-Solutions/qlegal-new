import { act, renderHook } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import type { GuidedStep } from "./guided-upload-steps"
import { useUploadGuide } from "./use-upload-guide"

const steps: GuidedStep[] = [
	{
		id: "act",
		wizard: "details",
		label: "Notarial act / request",
		hint: "Confirm it",
		kind: "confirm",
		valid: true,
		canContinue: true,
		prefilled: true,
		anchor: "act",
		docIndex: 0,
	},
	{
		id: "purpose",
		wizard: "details",
		label: "Purpose of notarization",
		hint: "Type it",
		kind: "text",
		valid: true,
		canContinue: true,
		prefilled: false,
		anchor: "purpose",
		docIndex: 0,
	},
]

function mount() {
	const scroll = document.createElement("div")
	scroll.scrollTo = () => {}
	const root = document.createElement("div")
	const actAnchor = document.createElement("div")
	actAnchor.dataset.guideField = "act"
	actAnchor.append(document.createElement("button"))
	const purposeAnchor = document.createElement("div")
	purposeAnchor.dataset.guideField = "purpose"
	const input = document.createElement("input")
	purposeAnchor.append(input)
	root.append(actAnchor, purposeAnchor)
	document.body.append(scroll, root)
	const hook = renderHook(() =>
		useUploadGuide({
			enabled: true,
			wizard: "details",
			steps,
			scrollRef: { current: scroll },
			rootRef: { current: root },
			documentPage: 0,
			showDocumentPage: () => {},
		})
	)
	return { hook, input, root, scroll }
}

afterEach(() => {
	vi.useRealTimers()
	document.body.replaceChildren()
})

describe("useUploadGuide restart", () => {
	it("stays on step 1 when restart blurs a field that was already filled", () => {
		vi.useFakeTimers()
		const { hook, input } = mount()
		act(() => {
			hook.result.current.confirm("act")
			hook.result.current.confirm("purpose")
		})
		expect(hook.result.current.bar).toBe("all-set")

		act(() => {
			hook.result.current.restart()
		})
		act(() => {
			hook.result.current.handlers.onBlurCapture({
				target: input,
				relatedTarget: document.body,
			} as unknown as React.FocusEvent)
		})
		act(() => {
			vi.advanceTimersByTime(300)
		})

		expect(hook.result.current.current?.id).toBe("act")
		expect(hook.result.current.position).toBe(1)
		expect(hook.result.current.current?.label).toBe("Notarial act / request")
	})

	it("drops a confirm timer that was already waiting when Restart is pressed", () => {
		vi.useFakeTimers()
		const { hook, input } = mount()
		act(() => {
			hook.result.current.confirm("act")
		})
		expect(hook.result.current.current?.id).toBe("purpose")
		act(() => {
			hook.result.current.handlers.onBlurCapture({
				target: input,
				relatedTarget: document.body,
			} as unknown as React.FocusEvent)
		})
		act(() => {
			vi.advanceTimersByTime(100)
			hook.result.current.restart()
			vi.advanceTimersByTime(300)
		})

		expect(hook.result.current.current?.id).toBe("act")
		expect(hook.result.current.position).toBe(1)
	})
})
