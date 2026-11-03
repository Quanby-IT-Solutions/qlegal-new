import { useQuery } from "@tanstack/react-query"

import type {
	AdminEnpNotarialBook,
	AdminEnpNotarialBookSummary,
	AdminMonthlyBookSubmission,
} from "@repo/contracts"

import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const api = orpc as any

export function useAdminEnpNotarialBooksQuery() {
	return useQuery<AdminEnpNotarialBookSummary[]>({
		...api.registry.listAdminEnpBooks.queryOptions({ staleTime: 30 * 1000 }),
	})
}

export function useAdminEnpNotarialBookQuery(enpUserId: string) {
	return useQuery<AdminEnpNotarialBook>({
		...api.registry.getAdminEnpBook.queryOptions({
			input: { enpUserId },
			staleTime: 30 * 1000,
		}),
		enabled: enpUserId.length > 0,
	})
}

export function useAdminMonthlyBookSubmissionsQuery(bookYearKey: string) {
	return useQuery<AdminMonthlyBookSubmission[]>({
		...api.registry.listAdminMonthlyBookSubmissions.queryOptions({
			input: { bookYearKey },
			staleTime: 30 * 1000,
		}),
		enabled: /^\d{4}-(0[1-9]|1[0-2])$/.test(bookYearKey),
	})
}
