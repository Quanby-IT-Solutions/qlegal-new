import { act, renderHook } from "@testing-library/react"
import * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type { GuidedStep } from "./guided-upload-steps"
import { useUploadGuide } from "./use-upload-guide"

function step(id: string, kind: GuidedStep["kind"]): GuidedStep {
	return {
		id,
		wizard: "details",
		label: id,
		hint: "Pick an option",
		kind,
		valid: true,
		canContinue: true,
		prefilled: false,
		anchor: id,
	}
}

const STEPS: readonly GuidedStep[] = [step("act", "confirm"), step("time", "auto")]

function renderGuide() {
	return renderHook(() => {
		const scrollRef = React.useRef<HTMLElement | null>(null)
		const rootRef = React.useRef<HTMLElement | null>(null)
		return useUploadGuide({
			enabled: true,
			wizard: "details",
			steps: STEPS,
			scrollRef,
			rootRef,
			documentPage: 0,
			showDocumentPage: () => {},
		})
	})
}

describe("useUploadGuide restart", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it("starts the new run at Step 1 even when a confirm from the finished run is still queued", () => {
		const { result } = renderGuide()
		act(() => result.current.confirm("act"))
		// "time" is an auto step that is already valid, so the hook queued its delayed confirm.
		expect(result.current.current?.id).toBe("time")
		// The user confirms it at once (Continue) and the guide finishes before the timer fires.
		act(() => result.current.confirm("time"))
		expect(result.current.bar).toBe("all-set")

		act(() => result.current.restart())
		act(() => {
			vi.advanceTimersByTime(5_000)
		})

		expect(result.current.current?.id).toBe("act")
		expect(result.current.position).toBe(1)
		expect(result.current.total).toBe(2)
	})
})