export const BATCH_DOCUMENT_CATEGORIES = [
	"Affidavit",
	"Special Power of Attorney",
	"Board Resolution",
	"Secretary's Certificate",
	"Deed of Sale",
	"Contract / Agreement",
	"Authorization Letter",
	"Promissory Note / Loan",
	"Lease Agreement",
	"Other",
] as const

export type BatchDocumentCategory = (typeof BATCH_DOCUMENT_CATEGORIES)[number] | (string & {})

export const BATCH_MAX_FILES = 100
export const BATCH_MAX_FILE_BYTES = 25 * 1024 * 1024 // 25 MB per PDF
export const BATCH_MAX_TOTAL_BYTES = 1024 * 1024 * 1024 // 1 GB aggregate per batch

const CATEGORY_RULES: { category: BatchDocumentCategory; patterns: RegExp[] }[] = [
	{
		category: "Special Power of Attorney",
		patterns: [/\bspa\b/i, /special\s+power\s+of\s+attorney/i, /power\s+of\s+attorney/i],
	},
	{
		category: "Board Resolution",
		patterns: [/board\s+res(olution)?/i, /\bbr[-_\s]?\d/i, /corporate\s+resolution/i],
	},
	{
		category: "Secretary's Certificate",
		patterns: [/sec(retary)?'?s?\s+cert(ificate)?/i, /\bseccert\b/i],
	},
	{
		category: "Deed of Sale",
		patterns: [/deed\s+of\s+(absolute\s+|conditional\s+)?sale/i, /\bdos\b/i, /\bdoas\b/i],
	},
	{
		category: "Lease Agreement",
		patterns: [/lease\s+(agreement|contract)/i, /contract\s+of\s+lease/i],
	},
	{
		category: "Promissory Note / Loan",
		patterns: [/promissory\s+note/i, /loan\s+agreement/i, /mortgage/i, /chattel/i, /\bpn[-_\s]?\d/i],
	},
	{
		category: "Authorization Letter",
		patterns: [/authorization\s+letter/i, /letter\s+of\s+authorization/i, /\bloa\b/i],
	},
	{
		category: "Affidavit",
		patterns: [/affidavit/i, /sworn\s+statement/i, /undertaking/i, /waiver/i, /quitclaim/i],
	},
	{
		category: "Contract / Agreement",
		patterns: [/contract/i, /agreement/i, /memorandum\s+of\s+(agreement|understanding)/i, /\bmoa\b/i, /\bmou\b/i, /nda/i],
	},
]

/**
 * Lightweight filename/title heuristic to suggest a document category on batch upload.
 * Always falls back cleanly to "Other".
 */
export function suggestDocumentCategory(
	filename: string,
	title?: string | null
): BatchDocumentCategory {
	const haystack = [filename, title ?? ""].join(" ").replace(/[_-]+/g, " ")
	for (const rule of CATEGORY_RULES) {
		if (rule.patterns.some(re => re.test(haystack))) {
			return rule.category
		}
	}
	return "Other"
}

export function normalizeDocumentCategory(raw?: string | null): string {
	const trimmed = raw?.trim()
	if (!trimmed) return "Other"
	return trimmed.slice(0, 80)
}

export interface CategoryCountItem {
	category: string
	count: number
	includedCount: number
	excludedCount: number
	totalPages: number
}

export function summarizeCategoryCounts(
	files: { documentCategory?: string | null; reviewExcluded?: boolean; pageCount?: number | null }[]
): CategoryCountItem[] {
	const map = new Map<string, CategoryCountItem>()
	for (const f of files) {
		const cat = normalizeDocumentCategory(f.documentCategory)
		const entry = map.get(cat) ?? {
			category: cat,
			count: 0,
			includedCount: 0,
			excludedCount: 0,
			totalPages: 0,
		}
		entry.count += 1
		if (f.reviewExcluded) {
			entry.excludedCount += 1
		} else {
			entry.includedCount += 1
			entry.totalPages += f.pageCount && f.pageCount > 0 ? f.pageCount : 0
		}
		map.set(cat, entry)
	}
	return Array.from(map.values()).sort((a, b) => b.count - a.count || a.category.localeCompare(b.category))
}
