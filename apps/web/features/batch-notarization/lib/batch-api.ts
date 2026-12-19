import { env } from "@/env"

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

export const BATCH_MAX_FILES = 100
export const BATCH_MAX_FILE_BYTES = 25 * 1024 * 1024
export const BATCH_MAX_TOTAL_BYTES = 1024 * 1024 * 1024

export type PageAnchorMode = "last_page" | "from_end" | "fixed_page"

export interface CategoryCount {
	category: string
	count: number
	includedCount: number
	excludedCount: number
	totalPages: number
}

export interface BatchListItem {
	id: string
	title: string
	status: string
	sessionMode: string
	notarizationType: string
	quoteFeePhp: number | null
	quotePaymentChannel: string | null
	approvedAppointmentId: string | null
	quoteAppointmentId: string | null
	createdAt: string
	totalDocs: number
	includedDocs: number
	excludedDocs: number
	totalPages: number
	categories: CategoryCount[]
}

export interface BatchFileRow {
	fileObjectId: string
	displayName: string | null
	documentType: string | null
	documentCategory: string
	pageCount: number
	reviewExcluded: boolean
	reviewExcludeReason: string | null
	feePhp: number | null
	sortOrder: number
	sizeBytes: number
	scanStatus: string
}

export interface BatchSealStatus {
	batchRunId: string | null
	total: number
	queued: number
	processing: number
	completed: number
	failed: number
	jobs: {
		id: string
		documentFileObjectId: string
		status: string
		attempts: number
		lastError: string | null
		completedAt: string | null
	}[]
}

export interface LayoutOutlier {
	fileObjectId: string
	displayName: string
	pageCount: number
	targetPage: number
	widthPt: number
	heightPt: number
	reasons: string[]
}

export interface LayoutPreset {
	id: string
	subOrgId: string
	category: string
	presetName: string
	pageAnchor: PageAnchorMode
	pageOffset: number
	referenceWidthPt: number
	referenceHeightPt: number
	fieldsJson: {
		role: "principal" | "witness" | "notary"
		type: "signature" | "initials" | "date" | "text"
		x: number
		y: number
		width: number
		height: number
		rotation?: 0 | 90 | 180 | 270
		label?: string | null
	}[]
}

export interface BatchRequestDetail {
	request: {
		id: string
		title: string
		note: string | null
		status: string
		sessionMode: string
		notarizationType: string
		workspaceSubOrgId: string | null
		enpUserId: string | null
		clientUserId: string
		quoteFeePhp: number | null
		quotePaymentChannel: string | null
		quoteBillingCompanyId: string | null
		quoteNotes: string | null
		appointmentId: string | null
		createdAt: string
	}
	summary: {
		totalDocs: number
		includedDocs: number
		excludedDocs: number
		totalPages: number
	}
	categoryCounts: CategoryCount[]
	categories: string[]
	files: BatchFileRow[]
	postpaidBillingAccounts: { id: string; status: string; workspaceSubOrgId: string | null }[]
	sealStatus: BatchSealStatus | null
}

function apiBase(): string {
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
	const res = await fetch(`${apiBase()}/v1/batch-notarization${path}`, {
		...init,
		credentials: "include",
		headers: {
			"Content-Type": "application/json",
			...(init?.headers ?? {}),
		},
	})
	if (!res.ok) {
		const text = await res.text().catch(() => "")
		let msg = text || `Request failed (${res.status})`
		try {
			const parsed = JSON.parse(text) as { message?: string | string[] }
			if (Array.isArray(parsed.message)) msg = parsed.message.join(", ")
			else if (parsed.message) msg = parsed.message
		} catch {
			// keep raw text
		}
		throw new Error(msg)
	}
	return res.json() as Promise<T>
}

export function suggestCategoryClient(filename: string): string {
	const s = filename.replace(/[_-]+/g, " ")
	if (/\bspa\b|power\s+of\s+attorney/i.test(s)) return "Special Power of Attorney"
	if (/board\s+res(olution)?|\bbr\s*\d/i.test(s)) return "Board Resolution"
	if (/sec(retary)?'?s?\s+cert/i.test(s)) return "Secretary's Certificate"
	if (/deed\s+of\s+(absolute\s+)?sale|\bdoas\b|\bdos\b/i.test(s)) return "Deed of Sale"
	if (/lease/i.test(s)) return "Lease Agreement"
	if (/promissory|loan|mortgage/i.test(s)) return "Promissory Note / Loan"
	if (/authorization\s+letter|\bloa\b/i.test(s)) return "Authorization Letter"
	if (/affidavit|sworn|undertaking|waiver|quitclaim/i.test(s)) return "Affidavit"
	if (/contract|agreement|\bmoa\b|\bmou\b|\bnda\b/i.test(s)) return "Contract / Agreement"
	return "Other"
}

export function formatBytesCompact(bytes: number): string {
	if (bytes < 1024) return `${bytes} B`
	if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
	return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export async function presignBatchUploads(
	files: { filename: string; sizeBytes: number; contentType?: string }[]
) {
	return apiJson<{
		subOrgId: string
		uploads: {
			objectId: string
			filename: string
			s3Key: string
			contentType: string
			sizeBytes: number
			putUrl: string | null
			suggestedCategory: string
		}[]
	}>("/presign-uploads", {
		method: "POST",
		body: JSON.stringify({ files }),
	})
}

export async function completeBatchUploads(
	items: { objectId: string; s3Key: string; filename: string; sizeBytes: number; category?: string }[]
) {
	return apiJson<{
		registered: {
			fileObjectId: string
			filename: string
			sizeBytes: number
			pageCount: number
			category: string
			scanStatus: string
		}[]
	}>("/complete-uploads", {
		method: "POST",
		body: JSON.stringify({ items }),
	})
}

/** Uploads files directly to S3 presigned PUT URLs with bounded concurrency (default 5). */
export async function uploadPresignedWithConcurrency(
	tasks: { file: File; putUrl: string; contentType: string; onDone: () => void; onError: (msg: string) => void }[],
	concurrency = 5
): Promise<void> {
	let cursor = 0
	async function worker() {
		while (cursor < tasks.length) {
			const idx = cursor++
			const task = tasks[idx]
			if (!task) break
			try {
				const res = await fetch(task.putUrl, {
					method: "PUT",
					headers: { "Content-Type": task.contentType },
					body: task.file,
				})
				if (!res.ok) throw new Error(`S3 upload failed (${res.status})`)
				task.onDone()
			} catch (err) {
				task.onError(err instanceof Error ? err.message : "Upload failed")
			}
		}
	}
	await Promise.all(Array.from({ length: Math.min(concurrency, tasks.length) }, () => worker()))
}

export async function createBatchRequest(body: {
	title: string
	note?: string
	notarizationType: "acknowledgment" | "jurat" | "oath_affirmation" | "copy_certification" | "signature_witnessing"
	sessionMode: "remote" | "in_person"
	documentType: string
	parties: { name: string; email?: string; role: "client" | "witness" }[]
	files: {
		fileObjectId: string
		displayName: string
		documentCategory: string
		pageCount: number
	}[]
}) {
	return apiJson<BatchRequestDetail>("/requests", {
		method: "POST",
		body: JSON.stringify(body),
	})
}

export async function listBatchRequests() {
	return apiJson<{ batches: BatchListItem[] }>("/requests")
}

export async function getBatchRequest(id: string, category?: string) {
	const q = category && category !== "ALL" ? `?category=${encodeURIComponent(category)}` : ""
	return apiJson<BatchRequestDetail>(`/requests/${encodeURIComponent(id)}${q}`)
}

export async function bulkUpdateBatchCategory(id: string, fileObjectIds: string[], category: string) {
	return apiJson<BatchRequestDetail>(`/requests/${encodeURIComponent(id)}/files/category`, {
		method: "PATCH",
		body: JSON.stringify({ fileObjectIds, category }),
	})
}

export async function applyBatchReviewDecisions(
	id: string,
	body: { approveAllClean?: boolean; exclusions?: { fileObjectId: string; excluded: boolean; reason?: string }[] }
) {
	return apiJson<BatchRequestDetail>(`/requests/${encodeURIComponent(id)}/review-decisions`, {
		method: "PATCH",
		body: JSON.stringify(body),
	})
}

export async function issueBatchQuote(
	id: string,
	body: {
		perDocumentFeePhp: number
		paymentChannel: "paymongo" | "billing_arrangement"
		billingAccountId?: string | null
		quoteNotes?: string
	}
) {
	return apiJson<BatchRequestDetail>(`/requests/${encodeURIComponent(id)}/quote`, {
		method: "POST",
		body: JSON.stringify(body),
	})
}

export async function listLayoutPresets(subOrgId?: string, category?: string) {
	const params = new URLSearchParams()
	if (subOrgId) params.set("subOrgId", subOrgId)
	if (category && category !== "ALL") params.set("category", category)
	const q = params.toString() ? `?${params.toString()}` : ""
	return apiJson<{ presets: LayoutPreset[] }>(`/layout-presets${q}`)
}

export async function saveLayoutPreset(body: {
	subOrgId?: string
	category: string
	presetName: string
	pageAnchor: PageAnchorMode
	pageOffset: number
	fields: LayoutPreset["fieldsJson"]
}) {
	return apiJson<{ preset: LayoutPreset }>("/layout-presets", {
		method: "POST",
		body: JSON.stringify(body),
	})
}

export async function applyLayoutToCategory(
	appointmentId: string,
	body: {
		category?: string | null
		presetId?: string | null
		sourceFileObjectId?: string | null
		pageAnchor: PageAnchorMode
		pageOffset: number
		fields?: LayoutPreset["fieldsJson"]
	}
) {
	return apiJson<{
		appliedCount: number
		skippedOverrides: number
		pageAnchor: PageAnchorMode
		pageOffset: number
		outliers: LayoutOutlier[]
	}>(`/appointments/${encodeURIComponent(appointmentId)}/apply-layout`, {
		method: "POST",
		body: JSON.stringify(body),
	})
}

export async function signAllBatchDocuments(
	appointmentId: string,
	body: { signatureType: "typed" | "drawn" | "default"; signatureValue: string; assentVersionId: string }
) {
	return apiJson<{ totalDocs: number; signedDocs: number; failures: { fileObjectId: string; error: string }[] }>(
		`/appointments/${encodeURIComponent(appointmentId)}/sign-all`,
		{ method: "POST", body: JSON.stringify(body) }
	)
}

export async function enqueueBatchSeal(appointmentId: string, assentVersionId: string) {
	return apiJson<BatchSealStatus>(`/appointments/${encodeURIComponent(appointmentId)}/seal-batch`, {
		method: "POST",
		body: JSON.stringify({ assentVersionId }),
	})
}

export async function getBatchSealStatus(appointmentId: string) {
	return apiJson<BatchSealStatus>(`/appointments/${encodeURIComponent(appointmentId)}/seal-status`)
}

export async function retryFailedBatchSealJobs(appointmentId: string) {
	return apiJson<BatchSealStatus>(`/appointments/${encodeURIComponent(appointmentId)}/retry-failed`, {
		method: "POST",
	})
}

export function batchZipDownloadUrl(appointmentId: string): string {
	return `${apiBase()}/v1/batch-notarization/appointments/${encodeURIComponent(appointmentId)}/download-zip`
}

export function batchManifestCsvUrl(appointmentId: string): string {
	return `${apiBase()}/v1/batch-notarization/appointments/${encodeURIComponent(appointmentId)}/manifest.csv`
}
