import {
	formatEnbEntryNumber,
	manilaYearMonth,
	parseDocumentNoFromActNumber,
} from "@repo/contracts"

/** SC entry number: Document No.-Page No.-Month No.-Year (e.g. `15-003-10-2026`). */
const SC_ENTRY_NO_PATTERN = /^(\d+)-(\d{3})-(\d{2})-(\d{4})$/

export type ParsedEnbEntry = {
	docNo: number
	page: number
	month: number
	year: number
	entryNumber: string
}

export type EnbAllocationCursor = {
	/** Registry acts created in the allocation year. Same floor as `nextActNumber`. */
	yearlyActCount: number
	/** Highest document number already used in that year, including locked eDST entries. */
	maxDocNo: number
	/** Highest page already used in the allocation month, including locked eDST entries. */
	maxPage: number
}

export type AllocatedEnbEntry = {
	entryNumber: string
	actNumber: string
	bookNo: string
	pageNo: string
	docNo: number
	page: number
}

export function parseEnbEntryNumber(value: string | null | undefined): ParsedEnbEntry | null {
	const match = SC_ENTRY_NO_PATTERN.exec(value?.trim() ?? "")
	if (!match) return null
	const docNo = Number.parseInt(match[1] ?? "", 10)
	const page = Number.parseInt(match[2] ?? "", 10)
	const month = Number.parseInt(match[3] ?? "", 10)
	const year = Number.parseInt(match[4] ?? "", 10)
	if (!Number.isFinite(docNo) || docNo < 1) return null
	if (!Number.isFinite(page) || page < 1) return null
	if (!Number.isFinite(month) || month < 1 || month > 12) return null
	if (!Number.isFinite(year) || year < 1000) return null
	return {
		docNo,
		page,
		month,
		year,
		entryNumber: `${docNo}-${String(page).padStart(3, "0")}-${String(month).padStart(2, "0")}-${year}`,
	}
}

function docNoFromActNumber(actNumber: string | null | undefined): number {
	const parsed = Number.parseInt(parseDocumentNoFromActNumber(actNumber?.trim() ?? ""), 10)
	return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

function pageNoFromText(pageNo: string | null | undefined): number {
	const digits = (pageNo ?? "").replace(/\D/g, "")
	const n = Number.parseInt(digits, 10)
	return Number.isFinite(n) && n > 0 ? n : 0
}

/**
 * Next notarial-book slot is one past the higher of the yearly act count and the
 * highest document number already taken, and one past the highest page in the month.
 * Locked eDST entries that do not have a registry act yet are included in those highs.
 */
export function buildAllocationCursor(args: {
	referenceDate: Date
	yearlyActCount: number
	yearlyActNumbers: Array<string | null | undefined>
	yearlyActEntryNumbers: Array<string | null | undefined>
	monthPageNos: Array<string | null | undefined>
	monthEntryNumbers: Array<string | null | undefined>
	lockedEntryNumbers: Array<string | null | undefined>
}): EnbAllocationCursor {
	const { year, month } = manilaYearMonth(args.referenceDate)
	let maxDocNo = 0
	for (const actNumber of args.yearlyActNumbers) {
		maxDocNo = Math.max(maxDocNo, docNoFromActNumber(actNumber))
	}
	for (const entry of args.yearlyActEntryNumbers) {
		const parsed = parseEnbEntryNumber(entry)
		if (parsed?.year === year) maxDocNo = Math.max(maxDocNo, parsed.docNo)
	}
	for (const entry of args.lockedEntryNumbers) {
		const parsed = parseEnbEntryNumber(entry)
		if (parsed?.year === year) maxDocNo = Math.max(maxDocNo, parsed.docNo)
	}

	let maxPage = 0
	for (const pageNo of args.monthPageNos) {
		maxPage = Math.max(maxPage, pageNoFromText(pageNo))
	}
	for (const entry of [...args.monthEntryNumbers, ...args.lockedEntryNumbers]) {
		const parsed = parseEnbEntryNumber(entry)
		if (parsed && parsed.year === year && parsed.month === month) {
			maxPage = Math.max(maxPage, parsed.page)
		}
	}

	return {
		yearlyActCount: Math.max(0, args.yearlyActCount),
		maxDocNo,
		maxPage,
	}
}

export function allocateEnbEntries(
	cursor: EnbAllocationCursor,
	count: number,
	referenceDate: Date
): AllocatedEnbEntry[] {
	if (count <= 0) return []
	const { year, month } = manilaYearMonth(referenceDate)
	let docNo = Math.max(cursor.yearlyActCount, cursor.maxDocNo) + 1
	let page = cursor.maxPage + 1
	const bookNo = String(month)
	const slots: AllocatedEnbEntry[] = []
	for (let i = 0; i < count; i++) {
		const actNumber = `ACT-${year}-${String(docNo).padStart(3, "0")}`
		const pageNo = String(page)
		slots.push({
			entryNumber: formatEnbEntryNumber({ actNumber, pageNo, executedAt: referenceDate }),
			actNumber,
			bookNo,
			pageNo,
			docNo,
			page,
		})
		docNo += 1
		page += 1
	}
	return slots
}

/** Book, page, act, and entry fields stored on a registry act for a locked eDST entry. */
export function registryFieldsFromEntryNumber(entryNumber: string): {
	actNumber: string
	bookNo: string
	pageNo: string
	entryNumber: string
} | null {
	const parsed = parseEnbEntryNumber(entryNumber)
	if (!parsed) return null
	return {
		entryNumber: parsed.entryNumber,
		actNumber: `ACT-${parsed.year}-${String(parsed.docNo).padStart(3, "0")}`,
		bookNo: String(parsed.month),
		pageNo: String(parsed.page),
	}
}

export function previewEntryNumbers<T extends { entryNumber: string | null }>(
	documents: T[],
	cursor: EnbAllocationCursor,
	referenceDate: Date
): Array<T & { entryNumber: string | null; entryNumberLocked: boolean }> {
	const unlockedCount = documents.filter(doc => !doc.entryNumber?.trim()).length
	const slots = allocateEnbEntries(cursor, unlockedCount, referenceDate)
	let slotIndex = 0
	return documents.map(doc => {
		const locked = doc.entryNumber?.trim() || null
		if (locked) {
			return { ...doc, entryNumber: locked, entryNumberLocked: true }
		}
		const slot = slots[slotIndex]
		slotIndex += 1
		return {
			...doc,
			entryNumber: slot?.entryNumber ?? null,
			entryNumberLocked: false,
		}
	})
}
