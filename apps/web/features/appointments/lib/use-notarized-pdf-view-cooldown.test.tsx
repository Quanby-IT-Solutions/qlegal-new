import { act, renderHook } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	NOTARIZED_PDF_PROCESSING_MESSAGE,
	NotarizedPdfHttpError,
} from "@/features/appointments/lib/open-notarized-pdf"
import {
	NOTARIZED_PDF_NOT_READY_COOLDOWN_MS,
	useNotarizedPdfViewCooldown,
} from "@/features/appointments/lib/use-notarized-pdf-view-cooldown"

const toastMessage = vi.fn()
const toastError = vi.fn()

vi.mock("sonner", () => ({
	toast: {
		message: (...args: unknown[]) => toastMessage(...args),
		error: (...args: unknown[]) => toastError(...args),
	},
}))

describe("useNotarizedPdfViewCooldown", () => {
	beforeEach(() => {
		vi.useFakeTimers()
		toastMessage.mockClear()
		toastError.mockClear()
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it("keeps View pending for 10s while the sealed PDF is still processing", async () => {
		const { result } = renderHook(() => useNotarizedPdfViewCooldown())

		await act(async () => {
			const run = result.current.runView(async () => {
				throw new NotarizedPdfHttpError(425, NOTARIZED_PDF_PROCESSING_MESSAGE)
			})
			await run
		})

		expect(toastMessage).toHaveBeenCalledWith(NOTARIZED_PDF_PROCESSING_MESSAGE)
		expect(toastError).not.toHaveBeenCalled()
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
