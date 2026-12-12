import type { NotarialRequestStep } from "./notarial-request-step-emails"

export type EmailDeliveryItem = {
	template: string
	to: string
	ok: boolean
	error?: string
}

const ERROR_MAX = 300

function trimError(error: string | undefined): string {
	const text = (error ?? "").replace(/\s+/g, " ").trim()
	if (!text) return ""
	return text.length > ERROR_MAX ? `${text.slice(0, ERROR_MAX)}…` : text
}

/**
 * Merge a step's email send log into `notices.emailDelivery` without touching issued
 * letter payloads (acknowledgment, approval, denial).
 */
export function mergeEmailDeliveryNotice(
	notices: Record<string, Record<string, unknown>>,
	step: NotarialRequestStep,
	items: EmailDeliveryItem[],
	error?: string
): Record<string, Record<string, unknown>> {
	const at = new Date().toISOString()
	const outerError = trimError(error)
	const recorded = items.map(item => ({
		template: item.template,
		to: item.to,
		ok: item.ok,
		error: trimError(item.error),
	}))
	const ok = !outerError && recorded.length > 0 && recorded.every(item => item.ok)
	const prev = (notices.emailDelivery ?? {}) as Record<string, unknown>
	return {
		...notices,
		emailDelivery: {
			...prev,
			[step]: {
				at,
				ok,
				error: outerError,
				items: recorded,
			},
		},
	}
}
