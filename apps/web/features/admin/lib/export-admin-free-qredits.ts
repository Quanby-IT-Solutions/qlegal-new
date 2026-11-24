import type {
	AdminFreeQreditBalanceItem,
	AdminFreeQreditUsageItem,
	AdminListFreeQreditUsageResult,
} from "@repo/contracts"

function downloadBlob(blob: Blob, filename: string) {
	const url = URL.createObjectURL(blob)
	const anchor = document.createElement("a")
	anchor.href = url
	anchor.download = filename
	anchor.click()
	URL.revokeObjectURL(url)
}

function csvEscape(value: string | number | null | undefined): string {
	const text = value === null || value === undefined ? "" : String(value)
	if (/[",\n\r]/.test(text)) return `"${text.replaceAll('"', '""')}"`
	return text
}

export function downloadAdminFreeQreditBalancesCsv(items: AdminFreeQreditBalanceItem[]): void {
	const header = [
		"ENP",
		"Email",
		"Workspace",
		"Workspace kind",
		"Free Qredits remaining",
		"Available",
		"Purchased",
		"Lifetime admin granted",
		"Lifetime other free credits",
	]
	const rows = items.map(item => [
		item.userName,
		item.userEmail,
		item.workspaceName,
		item.workspaceKind,
		item.bonusTokens,
		item.availableTokens,
		item.purchasedTokens,
		item.lifetimeAdminGranted,
		item.lifetimeOtherBonusCredits,
	])
	const csv = [header, ...rows].map(row => row.map(csvEscape).join(",")).join("\n")
	downloadBlob(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
		`free-qredit-balances-${new Date().toISOString().slice(0, 10)}.csv`
	)
}

export function downloadAdminFreeQreditUsageCsv(result: AdminListFreeQreditUsageResult): void {
	const header = [
		"ENP",
		"Email",
		"Workspace",
		"Workspace kind",
		"Free remaining",
		"Free spent",
		"Purchased spent",
		"Admin granted in period",
	]
	const rows = result.items.map((item: AdminFreeQreditUsageItem) => [
		item.userName,
		item.userEmail,
		item.workspaceName,
		item.workspaceKind,
		item.bonusTokens,
		item.freeQreditsSpent,
		item.purchasedQreditsSpent,
		item.adminGrantedInPeriod,
	])
	const csv = [header, ...rows].map(row => row.map(csvEscape).join(",")).join("\n")
	downloadBlob(
		new Blob([csv], { type: "text/csv;charset=utf-8" }),
		`free-qredit-usage-${result.period.preset}.csv`
	)
}
