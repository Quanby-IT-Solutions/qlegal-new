import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { NotarizedPdfHttpError } from "@/features/appointments/lib/open-notarized-pdf"
import {
	NOTARIZED_PDF_NOT_READY_COOLDOWN_MS,
	useNotarizedPdfViewCooldown,
} from "@/features/appointments/lib/use-notarized-pdf-view-cooldown"

vi.mock("sonner", () => ({
	toast: { error: vi.fn() },
}))

describe("useNotarizedPdfViewCooldown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("keeps View pending for 10s after DocOnChain has not published yet", async () => {
		const { result } = renderHook(() => useNotarizedPdfViewCooldown())

		await act(async () => {
			const run = result.current.runView(async () => {
				throw new NotarizedPdfHttpError(
					425,
					"DocOnChain has not published the sealed notarized PDF yet. Wait a moment and try View again."
				)
			})
			await run
		})

		expect(result.current.onCooldown).toBe(true)
		expect(result.current.pending).toBe(true)
		expect(result.current.viewLabel).toBe("Pending…")

		await act(async () => {
			await vi.advanceTimersByTimeAsync(NOTARIZED_PDF_NOT_READY_COOLDOWN_MS - 1)
		})
		expect(result.current.onCooldown).toBe(true)

		await act(async () => {
			await vi.advanceTimersByTimeAsync(1)
		})
		expect(result.current.onCooldown).toBe(false)
		expect(result.current.pending).toBe(false)
		expect(result.current.viewLabel).toBe("View")
	})
})
