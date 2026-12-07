import type { PostpaidStatementStatus } from "@repo/contracts"

type BadgeVariant = "default" | "secondary" | "destructive" | "outline"

const STATUS_LABELS: Record<PostpaidStatementStatus, { label: string; variant: BadgeVariant }> = {
	pending_issue: { label: "Preparing invoice", variant: "secondary" },
	issued: { label: "Awaiting payment", variant: "outline" },
	overdue: { label: "Overdue", variant: "destructive" },
	paid: { label: "Paid · settling", variant: "secondary" },
	settled: { label: "Paid", variant: "default" },
	void: { label: "Void", variant: "secondary" },
}

export function postpaidStatusBadge(status: PostpaidStatementStatus) {
	return STATUS_LABELS[status]
}

export function formatPhpAmount(n: number): string {
	return `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`
}

export function formatPostpaidDate(iso: string | null): string {
	if (!iso) return "—"
	return new Date(iso).toLocaleDateString("en-PH", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

/** e.g. 10 → "10th" for due-day copy. */
export function formatDueDayOfMonth(day: number): string {
	const lastTwo = day % 100
	if (lastTwo >= 11 && lastTwo <= 13) return `${day}th`
	const suffix = { 1: "st", 2: "nd", 3: "rd" }[day % 10] ?? "th"
	return `${day}${suffix}`
}

export type PostpaidLimitLevel = "ok" | "near" | "reached"

export function postpaidLimitUsage(input: {
	creditLimitTokens: number
	outstandingTokens: number
	remainingTokens: number
	nearLimit: boolean
}): { percent: number; level: PostpaidLimitLevel } {
	const percent =
		input.creditLimitTokens > 0
			? Math.min(100, Math.round((input.outstandingTokens / input.creditLimitTokens) * 100))
			: 100
	const level: PostpaidLimitLevel =
		input.remainingTokens <= 0 ? "reached" : input.nearLimit ? "near" : "ok"
	return { percent, level }
}

export function postpaidUsageHref(
	statementId?: string | null,
	periodKey?: string | null,
	basePath: "/tokens/usage" | "/admin/tokens/usage" = "/tokens/usage"
): string {
	if (statementId) return `${basePath}?statementId=${encodeURIComponent(statementId)}`
	if (periodKey) return `${basePath}?periodKey=${encodeURIComponent(periodKey)}`
	return basePath
}
