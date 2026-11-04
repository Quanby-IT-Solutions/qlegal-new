import type { HybridParticipant } from "@repo/contracts"

import type {
	WizardAppointmentPurpose,
	WizardClientAppearanceMode,
	WizardSessionMode,
} from "@/features/document-review/lib/constants"

export const LANDING_PENDING_UPLOAD_DRAFT_KEY = "qlegal-landing-pending-upload-draft:v1"
export const LANDING_PENDING_UPLOAD_RESUME_PATH = "/book-appointments?resumeLandingUpload=1"

const DB_NAME = "qlegal-landing-upload"
const DB_VERSION = 1
const FILES_STORE = "pending-files"

export interface LandingPendingUploadDraftMeta {
	version: 1
	savedAt: string
	appointmentPurpose: WizardAppointmentPurpose
	sessionMode: WizardSessionMode
	clientAppearanceMode?: WizardClientAppearanceMode
	/** Hybrid only: extra principals/witnesses with their IEN/REN mode. */
	hybridParticipants?: HybridParticipant[]
	clientRecordingRequested?: boolean
	/** Consultation (30-min steps) or notarization REN session length (30 / 60 / 120). */
	durationMinutes?: number
	/** Consultation only — client-requested meeting time (ISO). */
	scheduledAtIso?: string
	/** Consultation only — fields of law the concern falls under. */
	legalSpecializations?: string[]
	/** Consultation only — the client accepted the Online Consultation Disclaimer. */
	disclaimerAccepted?: boolean
	note?: string
	files: Array<{
		id: string
		displayName: string
		sizeBytes: number
		mimeType: string
	}>
}

export interface LandingPendingUploadFileRecord {
	id: string
	displayName: string
	sizeBytes: number
	mimeType: string
	blob: Blob
}

function canUseSessionStorage(): boolean {
	return typeof window !== "undefined" && typeof window.sessionStorage !== "undefined"
}

function canUseIndexedDb(): boolean {
	return typeof window !== "undefined" && typeof window.indexedDB !== "undefined"
}

function openDb(): Promise<IDBDatabase> {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION)
		request.onerror = () =>
			reject(request.error ?? new Error("Could not open landing upload storage"))
		request.onsuccess = () => resolve(request.result)
		request.onupgradeneeded = () => {
			const db = request.result
			if (!db.objectStoreNames.contains(FILES_STORE)) {
				db.createObjectStore(FILES_STORE, { keyPath: "id" })
			}
		}
	})
}

function runTransaction<T>(
	mode: IDBTransactionMode,
	run: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
	return openDb().then(
		db =>
			new Promise<T>((resolve, reject) => {
				const tx = db.transaction(FILES_STORE, mode)
				const store = tx.objectStore(FILES_STORE)
				const request = run(store)
				request.onerror = () => reject(request.error ?? new Error("Landing upload storage failed"))
				tx.oncomplete = () => resolve(request.result)
				tx.onerror = () => reject(tx.error ?? new Error("Landing upload storage failed"))
			})
	)
}

export function hasLandingPendingUploadDraft(): boolean {
	if (!canUseSessionStorage()) return false
	try {
		return Boolean(sessionStorage.getItem(LANDING_PENDING_UPLOAD_DRAFT_KEY))
	} catch {
		return false
	}
}

export function readLandingPendingUploadDraftMeta(): LandingPendingUploadDraftMeta | null {
	if (!canUseSessionStorage()) return null
	try {
		const raw = sessionStorage.getItem(LANDING_PENDING_UPLOAD_DRAFT_KEY)
		if (!raw) return null
		const parsed = JSON.parse(raw) as LandingPendingUploadDraftMeta
		if (parsed?.version !== 1 || !Array.isArray(parsed.files)) return null
		return parsed
	} catch {
		return null
	}
}

export async function saveLandingPendingUploadDraft(args: {
	appointmentPurpose: WizardAppointmentPurpose
	sessionMode: WizardSessionMode
	clientAppearanceMode?: WizardClientAppearanceMode
	hybridParticipants?: HybridParticipant[]
	clientRecordingRequested?: boolean
	durationMinutes?: number
	scheduledAtIso?: string
	legalSpecializations?: string[]
	disclaimerAccepted?: boolean
	note?: string
	files: Array<{ id: string; file: File; displayName: string; sizeBytes: number; mimeType: string }>
}): Promise<void> {
	if (!canUseSessionStorage() || !canUseIndexedDb()) {
		throw new Error("Your browser cannot save uploads for sign-up. Try a different browser.")
	}

	const meta: LandingPendingUploadDraftMeta = {
		version: 1,
		savedAt: new Date().toISOString(),
		appointmentPurpose: args.appointmentPurpose,
		sessionMode: args.sessionMode,
		clientAppearanceMode:
			args.sessionMode === "hybrid"
				? args.clientAppearanceMode === "remote"
					? "remote"
					: "in_person"
				: undefined,
		hybridParticipants:
			args.sessionMode === "hybrid" && args.hybridParticipants?.length
				? args.hybridParticipants
				: undefined,
		clientRecordingRequested:
			args.sessionMode === "remote" || args.sessionMode === "hybrid"
				? Boolean(args.clientRecordingRequested)
				: false,
		durationMinutes:
			args.appointmentPurpose === "consultation" && typeof args.durationMinutes === "number"
				? args.durationMinutes
				: undefined,
		legalSpecializations:
			args.appointmentPurpose === "consultation" ? args.legalSpecializations : undefined,
		disclaimerAccepted:
			args.appointmentPurpose === "consultation" ? args.disclaimerAccepted : undefined,
		scheduledAtIso:
			args.appointmentPurpose === "consultation" && args.scheduledAtIso?.trim()
				? args.scheduledAtIso.trim()
				: undefined,
		note: args.note?.trim() || undefined,
		files: args.files.map(file => ({
			id: file.id,
			displayName: file.displayName,
			sizeBytes: file.sizeBytes,
			mimeType: file.mimeType,
		})),
	}

	await clearLandingPendingUploadDraftFiles()
	for (const file of args.files) {
		await runTransaction("readwrite", store =>
			store.put({
				id: file.id,
				displayName: file.displayName,
				sizeBytes: file.sizeBytes,
				mimeType: file.mimeType,
				blob: file.file,
			} satisfies LandingPendingUploadFileRecord)
		)
	}

	sessionStorage.setItem(LANDING_PENDING_UPLOAD_DRAFT_KEY, JSON.stringify(meta))
}

export async function loadLandingPendingUploadDraftFiles(
	meta: LandingPendingUploadDraftMeta
): Promise<LandingPendingUploadFileRecord[]> {
	if (!canUseIndexedDb()) return []

	const records: LandingPendingUploadFileRecord[] = []
	for (const fileMeta of meta.files) {
		const record = await runTransaction<LandingPendingUploadFileRecord | undefined>(
			"readonly",
			store => store.get(fileMeta.id)
		)
		if (record?.blob) {
			records.push(record)
		}
	}
	return records
}

async function clearLandingPendingUploadDraftFiles(): Promise<void> {
	if (!canUseIndexedDb()) return
	await runTransaction("readwrite", store => store.clear())
}

export async function clearLandingPendingUploadDraft(): Promise<void> {
	if (canUseSessionStorage()) {
		try {
			sessionStorage.removeItem(LANDING_PENDING_UPLOAD_DRAFT_KEY)
		} catch {
			/* ignore */
		}
	}
	await clearLandingPendingUploadDraftFiles()
}
