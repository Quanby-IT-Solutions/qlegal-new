import { describe, expect, it, vi } from "vitest"

import { useMyEnpCommissionApplicationsQuery } from "./enp-commission-application.hooks"

const mocks = vi.hoisted(() => ({
	useQuery: vi.fn((options: unknown) => options),
}))

vi.mock("@tanstack/react-query", () => ({
	useMutation: vi.fn(),
	useQuery: mocks.useQuery,
	useQueryClient: vi.fn(() => ({
		invalidateQueries: vi.fn(),
	})),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		enpCommissionApplication: {
			listMine: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["enpCommissionApplication", "listMine"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["enpCommissionApplication", "listMine"]),
			},
			listForReview: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["enpCommissionApplication", "listForReview"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["enpCommissionApplication", "listForReview"]),
			},
			get: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["enpCommissionApplication", "get"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["enpCommissionApplication", "get"]),
			},
			getCommission: {
				queryOptions: vi.fn((options?: unknown) => ({
					queryKey: ["enpCommissionApplication", "getCommission"],
					...((options as Record<string, unknown> | undefined) ?? {}),
				})),
				key: vi.fn(() => ["enpCommissionApplication", "getCommission"]),
			},
		},
	},
	orpcClient: {
		enpCommissionApplication: {},
	},
}))

describe("useMyEnpCommissionApplicationsQuery", () => {
	it("can be disabled before the ENP-only endpoint is requested", () => {
		useMyEnpCommissionApplicationsQuery({ enabled: false })

		expect(mocks.useQuery).toHaveBeenCalledWith(
			expect.objectContaining({
				enabled: false,
				queryKey: ["enpCommissionApplication", "listMine"],
			})
		)
	})
})
