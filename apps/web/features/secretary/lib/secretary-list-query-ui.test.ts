import { describe, expect, it, vi } from "vitest"

import { secretaryListQueryUi } from "./secretary-list-query-ui"

describe("secretaryListQueryUi", () => {
	it("treats a failed cold load as error, not empty", () => {
		const refetch = vi.fn()
		const ui = secretaryListQueryUi({
			isPending: false,
			isFetching: false,
			isError: true,
			data: undefined,
			refetch,
		})

		expect(ui).toEqual({
			loading: false,
			error: true,
			onRetry: expect.any(Function),
		})

		ui.onRetry()
		expect(refetch).toHaveBeenCalledTimes(1)
	})

	it("keeps skeletons while refetching after an error with no data", () => {
		const ui = secretaryListQueryUi({
			isPending: false,
			isFetching: true,
			isError: true,
			data: undefined,
			refetch: vi.fn(),
		})

		expect(ui.loading).toBe(true)
		expect(ui.error).toBe(true)
	})

	it("treats a successful empty page as loaded empty, not error", () => {
		const ui = secretaryListQueryUi({
			isPending: false,
			isFetching: false,
			isError: false,
			data: { items: [], total: 0 },
			refetch: vi.fn(),
		})

		expect(ui.loading).toBe(false)
		expect(ui.error).toBe(false)
	})

	it("treats a successful page with items as loaded", () => {
		const ui = secretaryListQueryUi({
			isPending: false,
			isFetching: false,
			isError: false,
			data: { items: [{ id: "1" }], total: 1 },
			refetch: vi.fn(),
		})

		expect(ui.loading).toBe(false)
		expect(ui.error).toBe(false)
	})

	it("shows loading on first pending fetch", () => {
		const ui = secretaryListQueryUi({
			isPending: true,
			isFetching: true,
			isError: false,
			data: undefined,
			refetch: vi.fn(),
		})

		expect(ui.loading).toBe(true)
		expect(ui.error).toBe(false)
	})
})
