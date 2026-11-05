import type { AdminMonthlyBookSubmission } from "@repo/contracts"

/** Display status for one ENP row in the Admin ENB oversight table. */
export type EnbOversightStatus =
	| "submitted"
	| "submitted_zero"
	| "not_submitted"
	| "not_submitted_zero"
	| "sync_failed"

export type EnbOversightStatusFilter =
	| "all"
	| "not_submitted"
	| "submitted"
	| "submitted_zero"
	| "sync_failed"

export type EnbOversightEntriesFilter = "any" | "has_entries" | "no_entries"

export type EnbOversightSummaryCard =
	| "total"
	| "submitted"
	| "not_submitted"
	| "sync_failed"
	| "zero_entries"

export type EnbOversightSortKey =
	| "name"
	| "location"
	| "entries"
	| "status"
	| "submittedOn"
	| "scSync"

export type EnbOversightFilters = {
	search: string
	status: EnbOversightStatusFilter
	region: string
	actType: string
	entries: EnbOversightEntriesFilter
	summaryCard: EnbOversightSummaryCard | null
}

export const EMPTY_ENB_OVERSIGHT_FILTERS: EnbOversightFilters = {
	search: "",
	status: "all",
	region: "all",
	actType: "all",
	entries: "any",
	summaryCard: null,
}

export const ENB_STATUS_FILTER_OPTIONS: { value: EnbOversightStatusFilter; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "not_submitted", label: "Not submitted" },
	{ value: "submitted", label: "Submitted" },
	{ value: "submitted_zero", label: "Submitted – 0 entries" },
	{ value: "sync_failed", label: "Sync failed" },
]

export const ENB_ENTRIES_FILTER_OPTIONS: { value: EnbOversightEntriesFilter; label: string }[] = [
	{ value: "any", label: "Any" },
	{ value: "has_entries", label: "Has entries" },
	{ value: "no_entries", label: "No entries" },
]

export const ACT_TYPE_LABELS: Record<string, string> = {
	deed_of_sale: "Deed of sale",
	affidavit: "Affidavit",
	special_power_of_attorney: "Special power of attorney",
	general_power_of_attorney: "General power of attorney",
	acknowledgment: "Acknowledgment",
	jurat: "Jurat",
	oath: "Oath",
	certification: "Certification",
	protest: "Protest",
	deposition: "Deposition",
	other: "Other",
}

/** Whether this ENP already emailed ENF and/or successfully uploaded to SCP. */
export function isEnbSubmitted(
	row: Pick<AdminMonthlyBookSubmission, "emailedAt" | "scpStatus">
): boolean {
	return Boolean(row.emailedAt) || row.scpStatus === "submitted" || row.scpStatus === "skipped"
}

export function resolveEnbOversightStatus(
	row: Pick<AdminMonthlyBookSubmission, "entryCount" | "emailedAt" | "scpStatus">
): EnbOversightStatus {
	if (row.scpStatus === "failed") return "sync_failed"
	const submitted = isEnbSubmitted(row)
	if (submitted && row.entryCount === 0) return "submitted_zero"
	if (submitted) return "submitted"
	if (row.entryCount === 0) return "not_submitted_zero"
	return "not_submitted"
}

export function enbOversightStatusLabel(status: EnbOversightStatus): string {
	switch (status) {
		case "submitted":
			return "Submitted"
		case "submitted_zero":
			return "Submitted · 0 entries"
		case "not_submitted":
			return "Not submitted"
		case "not_submitted_zero":
			return "0 entries · Not submitted"
		case "sync_failed":
			return "Sync failed"
	}
}

export function enbOversightStatusBadgeClass(status: EnbOversightStatus): string {
	switch (status) {
		case "submitted":
			return "border-transparent bg-green-100 text-green-900 dark:bg-green-500/20 dark:text-green-100"
		case "submitted_zero":
			return "border-transparent bg-sky-100 text-sky-900 dark:bg-sky-500/20 dark:text-sky-100"
		case "not_submitted":
		case "not_submitted_zero":
			return "border-transparent bg-orange-100 text-orange-950 dark:bg-orange-500/20 dark:text-orange-100"
		case "sync_failed":
			return "border-transparent bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-100"
	}
}

export type EnbScSyncDisplay = {
	kind: "synced" | "failed" | "none"
	label: string
}

export function resolveEnbScSync(
	row: Pick<AdminMonthlyBookSubmission, "scpStatus">
): EnbScSyncDisplay {
	if (row.scpStatus === "submitted" || row.scpStatus === "skipped") {
		return { kind: "synced", label: "✓ Synced" }
	}
	if (row.scpStatus === "failed") {
		return { kind: "failed", label: "⚠ Failed · Retry" }
	}
	return { kind: "none", label: "— Not started" }
}

/** Submission deadline is the 10th of the month after the book month (Manila calendar). */
export function enbSubmissionDueDate(bookYearKey: string): Date | null {
	const [yearStr, monthStr] = bookYearKey.split("-", 2)
	const year = Number.parseInt(yearStr ?? "", 10)
	const month = Number.parseInt(monthStr ?? "", 10)
	if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return null
	// Date months are 0-indexed; `month` from YYYY-MM is 1–12, so `month` as index = next month.
	return new Date(year, month, 10)
}

export function formatEnbMonthLabel(bookYearKey: string): string {
	const [yearStr, monthStr] = bookYearKey.split("-", 2)
	const year = Number.parseInt(yearStr ?? "", 10)
	const month = Number.parseInt(monthStr ?? "", 10)
	if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
		return bookYearKey
	}
	return new Date(year, month - 1, 1).toLocaleString("en-US", {
		month: "long",
		year: "numeric",
	})
}

export function formatEnbShortMonthLabel(bookYearKey: string): string {
	const [yearStr, monthStr] = bookYearKey.split("-", 2)
	const year = Number.parseInt(yearStr ?? "", 10)
	const month = Number.parseInt(monthStr ?? "", 10)
	if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
		return bookYearKey
	}
	return new Date(year, month - 1, 1).toLocaleString("en-US", {
		month: "short",
		year: "numeric",
	})
}

export type EnbDeadlineCallout = {
	dueLabel: string
	headline: string
	detail: string
}

/** Manila calendar day YYYY-MM-DD for an instant. */
function manilaDayKey(date: Date): string {
	const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
	const y = shifted.getUTCFullYear()
	const m = String(shifted.getUTCMonth() + 1).padStart(2, "0")
	const d = String(shifted.getUTCDate()).padStart(2, "0")
	return `${y}-${m}-${d}`
}

export function buildEnbDeadlineCallout(
	bookYearKey: string,
	now: Date = new Date()
): EnbDeadlineCallout | null {
	const due = enbSubmissionDueDate(bookYearKey)
	if (!due) return null
	const monthLabel = formatEnbMonthLabel(bookYearKey)
	const dueLabel = due.toLocaleString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
	})
	const todayKey = manilaDayKey(now)
	const dueKey = `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, "0")}-${String(due.getDate()).padStart(2, "0")}`
	const todayParts = todayKey.split("-").map(Number) as [number, number, number]
	const dueParts = dueKey.split("-").map(Number) as [number, number, number]
	const todayUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2])
	const dueUtc = Date.UTC(dueParts[0], dueParts[1] - 1, dueParts[2])
	const dayDiff = Math.round((dueUtc - todayUtc) / (24 * 60 * 60 * 1000))

	let timing: string
	if (dayDiff > 1) timing = `${dayDiff} days left`
	else if (dayDiff === 1) timing = "1 day left"
	else if (dayDiff === 0) timing = "Due today"
	else if (dayDiff === -1) timing = "1 day overdue"
	else timing = `${Math.abs(dayDiff)} days overdue`

	return {
		dueLabel,
		headline: `Submission due ${dueLabel} · ${timing}`,
		detail: `Every ENP must submit their ${monthLabel} ENB within 10 days after month-end, even with 0 entries.`,
	}
}

export type EnbOversightSummary = {
	total: number
	submitted: number
	notSubmitted: number
	syncFailed: number
	zeroEntries: number
}

export function summarizeEnbOversightRows(rows: AdminMonthlyBookSubmission[]): EnbOversightSummary {
	let submitted = 0
	let notSubmitted = 0
	let syncFailed = 0
	let zeroEntries = 0
	for (const row of rows) {
		const status = resolveEnbOversightStatus(row)
		if (status === "sync_failed") syncFailed += 1
		else if (status === "submitted" || status === "submitted_zero") submitted += 1
		else notSubmitted += 1
		if (row.entryCount === 0) zeroEntries += 1
	}
	return {
		total: rows.length,
		submitted,
		notSubmitted,
		syncFailed,
		zeroEntries,
	}
}

function matchesStatusFilter(
	status: EnbOversightStatus,
	filter: EnbOversightStatusFilter
): boolean {
	if (filter === "all") return true
	if (filter === "not_submitted") {
		return status === "not_submitted" || status === "not_submitted_zero"
	}
	if (filter === "submitted") {
		return status === "submitted" || status === "submitted_zero"
	}
	if (filter === "submitted_zero") return status === "submitted_zero"
	if (filter === "sync_failed") return status === "sync_failed"
	return true
}

function matchesSummaryCard(
	row: AdminMonthlyBookSubmission,
	status: EnbOversightStatus,
	card: EnbOversightSummaryCard | null
): boolean {
	if (!card || card === "total") return true
	if (card === "submitted") return status === "submitted" || status === "submitted_zero"
	if (card === "not_submitted") {
		return status === "not_submitted" || status === "not_submitted_zero"
	}
	if (card === "sync_failed") return status === "sync_failed"
	if (card === "zero_entries") return row.entryCount === 0
	return true
}

export function filterEnbOversightRows(
	rows: AdminMonthlyBookSubmission[],
	filters: EnbOversightFilters
): AdminMonthlyBookSubmission[] {
	const search = filters.search.trim().toLowerCase()
	return rows.filter(row => {
		const status = resolveEnbOversightStatus(row)
		if (!matchesStatusFilter(status, filters.status)) return false
		if (!matchesSummaryCard(row, status, filters.summaryCard)) return false
		if (filters.region !== "all") {
			const loc = (row.location ?? "").trim()
			if (loc !== filters.region) return false
		}
		if (filters.actType !== "all") {
			if (!(row.actTypes ?? []).includes(filters.actType)) return false
		}
		if (filters.entries === "has_entries" && row.entryCount <= 0) return false
		if (filters.entries === "no_entries" && row.entryCount > 0) return false
		if (search) {
			const hay = `${row.name} ${row.commissionNumber ?? ""} ${row.email ?? ""}`.toLowerCase()
			if (!hay.includes(search)) return false
		}
		return true
	})
}

export function collectEnbRegions(rows: AdminMonthlyBookSubmission[]): string[] {
	const set = new Set<string>()
	for (const row of rows) {
		const loc = row.location?.trim()
		if (loc) set.add(loc)
	}
	return [...set].sort((a, b) => a.localeCompare(b))
}

export function collectEnbActTypes(rows: AdminMonthlyBookSubmission[]): string[] {
	const set = new Set<string>()
	for (const row of rows) {
		for (const type of row.actTypes ?? []) {
			if (type) set.add(type)
		}
	}
	return [...set].sort((a, b) => a.localeCompare(b))
}

export type EnbActiveFilterChip = {
	id: string
	label: string
}

export function buildEnbActiveFilterChips(filters: EnbOversightFilters): EnbActiveFilterChip[] {
	const chips: EnbActiveFilterChip[] = []
	if (filters.summaryCard && filters.summaryCard !== "total") {
		const labels: Record<Exclude<EnbOversightSummaryCard, "total">, string> = {
			submitted: "Submitted",
			not_submitted: "Not submitted",
			sync_failed: "Sync failed",
			zero_entries: "Zero entries",
		}
		chips.push({
			id: "summaryCard",
			label: `Card: ${labels[filters.summaryCard]}`,
		})
	}
	if (filters.search.trim()) {
		chips.push({ id: "search", label: `Search: ${filters.search.trim()}` })
	}
	if (filters.status !== "all") {
		const opt = ENB_STATUS_FILTER_OPTIONS.find(o => o.value === filters.status)
		chips.push({ id: "status", label: `Status: ${opt?.label ?? filters.status}` })
	}
	if (filters.region !== "all") {
		chips.push({ id: "region", label: `Region: ${filters.region}` })
	}
	if (filters.actType !== "all") {
		chips.push({
			id: "actType",
			label: `Act type: ${ACT_TYPE_LABELS[filters.actType] ?? filters.actType}`,
		})
	}
	if (filters.entries !== "any") {
		const opt = ENB_ENTRIES_FILTER_OPTIONS.find(o => o.value === filters.entries)
		chips.push({ id: "entries", label: `Entries: ${opt?.label ?? filters.entries}` })
	}
	return chips
}

export function clearEnbFilterChip(
	filters: EnbOversightFilters,
	chipId: string
): EnbOversightFilters {
	switch (chipId) {
		case "summaryCard":
			return { ...filters, summaryCard: null }
		case "search":
			return { ...filters, search: "" }
		case "status":
			return { ...filters, status: "all" }
		case "region":
			return { ...filters, region: "all" }
		case "actType":
			return { ...filters, actType: "all" }
		case "entries":
			return { ...filters, entries: "any" }
		default:
			return filters
	}
}

function statusSortRank(status: EnbOversightStatus): number {
	switch (status) {
		case "not_submitted_zero":
			return 0
		case "not_submitted":
			return 1
		case "sync_failed":
			return 2
		case "submitted_zero":
			return 3
		case "submitted":
			return 4
	}
}

function submittedAtMs(row: AdminMonthlyBookSubmission): number {
	const iso = row.emailedAt ?? row.scpSubmittedAt
	if (!iso) return 0
	const t = new Date(iso).getTime()
	return Number.isNaN(t) ? 0 : t
}

function scSyncRank(row: AdminMonthlyBookSubmission): number {
	if (row.scpStatus === "failed") return 0
	if (row.scpStatus === "submitted" || row.scpStatus === "skipped") return 2
	return 1
}

export function sortEnbOversightRows(
	rows: AdminMonthlyBookSubmission[],
	sortKey: EnbOversightSortKey,
	direction: "asc" | "desc"
): AdminMonthlyBookSubmission[] {
	const dir = direction === "asc" ? 1 : -1
	return [...rows].sort((a, b) => {
		let cmp = 0
		switch (sortKey) {
			case "name":
				cmp = a.name.localeCompare(b.name)
				break
			case "location":
				cmp = (a.location ?? "").localeCompare(b.location ?? "")
				break
			case "entries":
				cmp = a.entryCount - b.entryCount
				break
			case "status":
				cmp =
					statusSortRank(resolveEnbOversightStatus(a)) -
					statusSortRank(resolveEnbOversightStatus(b))
				break
			case "submittedOn":
				cmp = submittedAtMs(a) - submittedAtMs(b)
				break
			case "scSync":
				cmp = scSyncRank(a) - scSyncRank(b)
				break
		}
		if (cmp !== 0) return cmp * dir
		return a.name.localeCompare(b.name)
	})
}

export function formatEnbSubmittedOn(row: AdminMonthlyBookSubmission): string {
	const iso = row.emailedAt ?? row.scpSubmittedAt
	if (!iso) return "—"
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return "—"
	return d.toLocaleString("en-US", {
		month: "short",
		day: "numeric",
		year: "numeric",
		timeZone: "Asia/Manila",
	})
}

export const ENB_OVERSIGHT_PAGE_SIZE = 10
