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
	return `₱${n.toLocaleString("en-PH")}`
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

export function postpaidUsageHref(statementId?: string | null): string {
	return statementId
		? `/tokens/usage?statementId=${encodeURIComponent(statementId)}`
		: "/tokens/usage"
}
