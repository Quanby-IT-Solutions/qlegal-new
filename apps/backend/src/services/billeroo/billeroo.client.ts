import { withProviderMetrics } from "@/common/metrics/observe-provider-call"
import { env } from "@/config/env.config"

import { summarizeBillerooErrorBody } from "./billeroo-errors"

export { summarizeBillerooErrorBody } from "./billeroo-errors"

export const BILLEROO_REQUEST_TIMEOUT_MS = 15_000

export class BillerooHttpError extends Error {
	constructor(
		message: string,
		readonly status: number,
		readonly detail: string
	) {
		super(message)
		this.name = "BillerooHttpError"
	}
}

/** Network failures, our timeout, and Billeroo 5xx are worth retrying; 4xx are not. */
export function isTransientBillerooError(e: unknown): boolean {
	if (e instanceof BillerooHttpError) return e.status >= 500
	return e instanceof Error
}

/** Outbound Billeroo calls need API URL + Authorization. */
export function billerooConfigured(): boolean {
	return Boolean(env.BILLEROO_VOUCHER_API_URL?.trim() && env.BILLEROO_VOUCHER_AUTHORIZATION?.trim())
}

export function billerooApiBaseUrl(): string {
	const raw = env.BILLEROO_VOUCHER_API_URL?.trim() ?? ""
	if (!raw) throw new Error("BILLEROO_VOUCHER_API_URL is not configured")
	return raw.replace(/\/$/, "")
}

export function billerooAuthorizationHeader(): string {
	const auth = env.BILLEROO_VOUCHER_AUTHORIZATION?.trim()
	if (!auth) throw new Error("BILLEROO_VOUCHER_AUTHORIZATION is not configured")
	return auth
}

export async function billerooRequest<T>(
	path: string,
	options: RequestInit & { body?: string } = {}
): Promise<T> {
	const method = (options.method ?? "GET").toUpperCase()
	return withProviderMetrics("billeroo", `${method} ${path}`, async () => {
		const base = billerooApiBaseUrl()
		const url = path.startsWith("http")
			? path
			: `${base}${path.startsWith("/") ? path : `/${path}`}`
		let response: Response
		try {
			response = await fetch(url, {
				...options,
				signal: options.signal ?? AbortSignal.timeout(BILLEROO_REQUEST_TIMEOUT_MS),
				headers: {
					"Content-Type": "application/json",
					"Authorization": billerooAuthorizationHeader(),
					...(options.headers as Record<string, string> | undefined),
				},
			})
		} catch (e) {
			if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) {
				throw new Error(
					`Billeroo request timed out after ${BILLEROO_REQUEST_TIMEOUT_MS}ms on ${path}`
				)
			}
			throw e
		}

		if (!response.ok) {
			const errorText = await response.text()
			const detail = summarizeBillerooErrorBody(errorText)
			throw new BillerooHttpError(
				`Billeroo ${method} ${path} failed (${response.status}): ${detail}`,
				response.status,
				detail
			)
		}

		const text = await response.text()
		if (!text.trim()) return {} as T
		return JSON.parse(text) as T
	})
}
