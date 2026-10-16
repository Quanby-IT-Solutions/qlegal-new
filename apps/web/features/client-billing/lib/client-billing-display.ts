import type {
	ClientBillingAccount,
	ClientBillingAccountStatus,
	ClientBillingPaymentStatus,
	ClientBillingStatement,
	ClientBillingStatementStatus,
} from "@repo/contracts"

type BadgeVariant = "default" | "secondary" | "destructive" | "outline"

const ACCOUNT_STATUS: Record<ClientBillingAccountStatus, { label: string; variant: BadgeVariant }> =
	{
		active: { label: "Active", variant: "default" },
		suspended: { label: "Suspended", variant: "destructive" },
		closed: { label: "Closed", variant: "secondary" },
	}

const STATEMENT_STATUS: Record<
	ClientBillingStatementStatus,
	{ label: string; variant: BadgeVariant }
> = {
	issued: { label: "Awaiting payment", variant: "outline" },
	partially_paid: { label: "Partially paid", variant: "outline" },
	paid: { label: "Paid", variant: "default" },
	overdue: { label: "Overdue", variant: "destructive" },
	void: { label: "Void", variant: "secondary" },
}

const PAYMENT_STATUS: Record<ClientBillingPaymentStatus, { label: string; variant: BadgeVariant }> =
	{
		submitted: { label: "Awaiting confirmation", variant: "outline" },
		confirmed: { label: "Confirmed", variant: "default" },
		rejected: { label: "Rejected", variant: "destructive" },
	}

export function accountStatusBadge(status: ClientBillingAccountStatus) {
	return ACCOUNT_STATUS[status]
}

export function statementStatusBadge(status: ClientBillingStatementStatus) {
	return STATEMENT_STATUS[status]
}

export function paymentStatusBadge(status: ClientBillingPaymentStatus) {
	return PAYMENT_STATUS[status]
}

export function formatBillingPhp(amountPhp: number): string {
	const sign = amountPhp < 0 ? "−" : ""
	return `${sign}₱${Math.abs(amountPhp).toLocaleString("en-PH")}`
}

export function formatBillingDate(iso: string | null | undefined): string {
	if (!iso) return "—"
	return new Date(iso).toLocaleDateString("en-PH", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

/** Client can submit a payment against issued, partially paid, and overdue statements. */
export function statementAcceptsPayment(statement: Pick<ClientBillingStatement, "status">): boolean {
	return (
		statement.status === "issued" ||
		statement.status === "partially_paid" ||
		statement.status === "overdue"
	)
}

export function creditLimitLabel(account: Pick<ClientBillingAccount, "creditLimitPhp">): string {
	return account.creditLimitPhp ? formatBillingPhp(account.creditLimitPhp) : "No limit"
}
