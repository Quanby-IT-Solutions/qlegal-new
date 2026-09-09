const YMD_RE = /^(\d{4})-(\d{2})-(\d{2})$/

function pad2(value: number): string {
	return String(value).padStart(2, "0")
}

function toLocalYmd(date: Date): string {
	return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function parseValidLocalYmd(value: string): Date | null {
	const match = YMD_RE.exec(value)
	if (!match) return null
	const [, yearValue, monthValue, dayValue] = match
	const year = Number(yearValue)
	const month = Number(monthValue)
	const day = Number(dayValue)
	const parsed = new Date(year, month - 1, day)
	if (toLocalYmd(parsed) !== value) return null
	return parsed
}

export function todayYmd(now = new Date()): string {
	return toLocalYmd(now)
}

export function addDaysToYmd(value: string, days: number): string {
	const parsed = parseValidLocalYmd(value)
	if (!parsed) return todayYmd()
	parsed.setDate(parsed.getDate() + days)
	return toLocalYmd(parsed)
}

export function selectedOverviewDateFromSearch(
	params: { get(name: string): string | null },
	fallback = new Date()
): string {
	const value = params.get("date")
	if (!value) return todayYmd(fallback)
	const parsed = parseValidLocalYmd(value)
	if (!parsed) return todayYmd(fallback)
	return value
}

export function secretaryOverviewSearchParams(input: {
	date: string
	enpUserId: string
}): URLSearchParams {
	const params = new URLSearchParams()
	params.set("date", input.date)
	if (input.enpUserId !== "all") params.set("enpUserId", input.enpUserId)
	return params
}
