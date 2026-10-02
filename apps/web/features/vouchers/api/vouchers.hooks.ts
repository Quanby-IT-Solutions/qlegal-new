"use client"

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query"

import type {
	GenerateQreditVouchersInput,
	GenerateQreditVouchersResult,
	ListQreditVouchersInput,
	ListQreditVouchersResult,
	QreditVoucher,
	RedeemQreditVoucherResult,
} from "@repo/contracts"

import { orpcClient } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client inference gap
const vouchersApi = () => (orpcClient as any).vouchers

const VOUCHERS_KEY = ["vouchers"] as const

export function useQreditVouchersQuery(input: Partial<ListQreditVouchersInput>) {
	return useQuery({
		queryKey: [...VOUCHERS_KEY, "list", input],
		placeholderData: keepPreviousData,
		queryFn: async () => vouchersApi().list(input) as Promise<ListQreditVouchersResult>,
	})
}

const EXPORT_PAGE_SIZE = 500

export async function fetchAllQreditVouchers(
	input: Pick<ListQreditVouchersInput, "status" | "search">
): Promise<QreditVoucher[]> {
	const all: QreditVoucher[] = []
	for (;;) {
		const page = (await vouchersApi().list({
			...input,
			limit: EXPORT_PAGE_SIZE,
			offset: all.length,
		})) as ListQreditVouchersResult
		all.push(...page.items)
		if (page.items.length < EXPORT_PAGE_SIZE || all.length >= page.total) return all
	}
}

export function useGenerateQreditVouchersMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (input: GenerateQreditVouchersInput) =>
			vouchersApi().generate(input) as Promise<GenerateQreditVouchersResult>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: VOUCHERS_KEY }),
	})
}

export function useRevokeQreditVoucherMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (id: string) => vouchersApi().revoke({ id }) as Promise<QreditVoucher>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: VOUCHERS_KEY }),
	})
}

export function useRedeemQreditVoucherMutation() {
	const queryClient = useQueryClient()
	return useMutation({
		mutationFn: async (code: string) =>
			vouchersApi().redeem({ code }) as Promise<RedeemQreditVoucherResult>,
		onSuccess: () => queryClient.invalidateQueries({ queryKey: ["tokens"] }),
	})
}
