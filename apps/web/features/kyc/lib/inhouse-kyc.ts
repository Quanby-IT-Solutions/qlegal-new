import { env } from "@/env"

export type InhouseKycProvider = "hyperverge" | "inhouse"

export type InhouseKycIdType = { key: string; label: string; back?: boolean }

export type InhouseKycConfig = {
	provider: InhouseKycProvider
	idTypes: InhouseKycIdType[]
	precheck: boolean
	phoneHandoff: boolean
}

export type InhouseKycResult = {
	transactionId: string
	decision: "approved" | "declined" | "review" | "retake"
	status: "approved" | "declined" | "needs_review" | "retake"
	identityStatus: string
	reasons: string[]
	reasonCode: string | null
	nextAction: string | null
	retryAllowed: boolean
	userMessage: string | null
	idType: string | null
	expiryDate: string | null
}

export type PhotoKind = "id_front" | "id_back" | "selfie"

export type PrecheckResult = {
	kind: PhotoKind
	ok: boolean
	retake: boolean
	issues: string[]
	warnings: string[]
	messages: string[]
	suggest_phone: boolean
}

export function apiBase(): string {
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

const KYC = () => apiBase() + "/v1/onboarding/inhouse-kyc"

let configLoad: Promise<InhouseKycConfig> | null = null

const FALLBACK: InhouseKycConfig = { provider: "hyperverge", idTypes: [], precheck: false, phoneHandoff: false }

/** Which KYC provider the API uses (KYC_PROVIDER on the backend). Falls back to HyperVerge. */
export function loadInhouseKycConfig(): Promise<InhouseKycConfig> {
	if (!configLoad) {
		configLoad = fetch(KYC() + "/config", { credentials: "include" })
			.then(async res => {
				if (!res.ok) return FALLBACK
				const body = (await res.json()) as Partial<InhouseKycConfig>
				return {
					provider: body.provider === "inhouse" ? ("inhouse" as const) : ("hyperverge" as const),
					idTypes: Array.isArray(body.idTypes) ? body.idTypes : [],
					precheck: body.precheck === true,
					phoneHandoff: body.phoneHandoff === true,
				}
			})
			.catch(() => {
				configLoad = null
				return FALLBACK
			})
	}
	return configLoad
}

export async function readErrorMessage(res: Response): Promise<string> {
	try {
		const body = (await res.json()) as {
			message?: string | string[]
			error?: { message?: string | string[] }
		}
		const message = body.error?.message ?? body.message
		if (typeof message === "string" && message.trim()) return message.trim()
		if (Array.isArray(message) && message.length > 0) return message.join(", ")
	} catch {
		/* not JSON */
	}
	return "Verification failed (" + res.status + ")"
}

/** Where a capture is sent: the signed-in session, or a phone link (token + device secret). */
export type KycChannel = { kind: "session" } | { kind: "phone"; token: string; device: string }

function channelUrl(ch: KycChannel, path: "precheck" | "verify"): string {
	return ch.kind === "session"
		? KYC() + "/" + path
		: KYC() + "/phone/" + encodeURIComponent(ch.token) + "/" + path
}

function channelInit(ch: KycChannel, body: FormData): RequestInit {
	return ch.kind === "session"
		? { method: "POST", body, credentials: "include" }
		: { method: "POST", body, headers: { "X-Handoff-Device": ch.device } }
}

export async function submitInhouseKyc(
	input: { idImage: Blob; selfie: Blob; idBack?: Blob | null; idTypeHint?: string },
	ch: KycChannel = { kind: "session" }
): Promise<InhouseKycResult> {
	const form = new FormData()
	form.append("id_image", input.idImage, "id.jpg")
	if (input.idBack) form.append("id_back", input.idBack, "id-back.jpg")
	form.append("selfie", input.selfie, "selfie.jpg")
	if (input.idTypeHint) form.append("id_type_hint", input.idTypeHint)
	const res = await fetch(channelUrl(ch, "verify"), channelInit(ch, form))
	if (!res.ok) throw new Error(await readErrorMessage(res))
	return (await res.json()) as InhouseKycResult
}

/** Server-side quality gate (blur, glare, size, face, framing). Never blocks if the check itself fails. */
export async function precheckPhoto(
	image: Blob,
	kind: PhotoKind,
	ch: KycChannel = { kind: "session" }
): Promise<PrecheckResult | null> {
	try {
		const form = new FormData()
		form.append("image", image, kind + ".jpg")
		form.append("kind", kind)
		const res = await fetch(channelUrl(ch, "precheck"), channelInit(ch, form))
		if (!res.ok) return null
		return (await res.json()) as PrecheckResult
	} catch {
		return null
	}
}

export type HandoffInfo = { handoffId: string; url: string; expiresAt: string }
export type HandoffStatus = {
	handoffId: string
	status: "waiting" | "opened" | "submitting" | "done" | "expired" | "cancelled"
	expiresAt: string
	openedOnPhone: boolean
	result: InhouseKycResult | null
	error: string | null
}

export async function createPhoneHandoff(): Promise<HandoffInfo> {
	const res = await fetch(KYC() + "/handoff", { method: "POST", credentials: "include" })
	if (!res.ok) throw new Error(await readErrorMessage(res))
	return (await res.json()) as HandoffInfo
}

export async function getPhoneHandoff(id: string): Promise<HandoffStatus | null> {
	const res = await fetch(KYC() + "/handoff/" + encodeURIComponent(id), { credentials: "include" })
	if (!res.ok) return null
	return (await res.json()) as HandoffStatus
}

export async function cancelPhoneHandoff(id: string): Promise<void> {
	await fetch(KYC() + "/handoff/" + encodeURIComponent(id), { method: "DELETE", credentials: "include" }).catch(
		() => undefined
	)
}

export async function openPhoneLink(
	token: string,
	device: string | null
): Promise<{ deviceSecret: string | null; expiresAt: string; idTypes: InhouseKycIdType[] }> {
	const res = await fetch(KYC() + "/phone/" + encodeURIComponent(token) + "/open", {
		method: "POST",
		headers: device ? { "X-Handoff-Device": device } : {},
	})
	if (!res.ok) throw new Error(await readErrorMessage(res))
	return (await res.json()) as { deviceSecret: string | null; expiresAt: string; idTypes: InhouseKycIdType[] }
}

/** Downscale to at most maxSide px and re-encode as JPEG so uploads stay small. */
export async function toJpeg(source: Blob, maxSide = 2400, quality = 0.92): Promise<Blob> {
	const url = URL.createObjectURL(source)
	try {
		const img = await new Promise<HTMLImageElement>((resolve, reject) => {
			const el = new Image()
			el.onload = () => resolve(el)
			el.onerror = () => reject(new Error("Could not read the image. Try a JPEG or PNG photo."))
			el.src = url
		})
		const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight))
		const canvas = document.createElement("canvas")
		canvas.width = Math.max(1, Math.round(img.naturalWidth * scale))
		canvas.height = Math.max(1, Math.round(img.naturalHeight * scale))
		const ctx = canvas.getContext("2d")
		if (!ctx) return source
		ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
		return await new Promise<Blob>((resolve, reject) => {
			canvas.toBlob(
				b => (b ? resolve(b) : reject(new Error("Could not encode the image"))),
				"image/jpeg",
				quality
			)
		})
	} finally {
		URL.revokeObjectURL(url)
	}
}

/**
 * Quick client-side focus check before upload: variance of the Laplacian on a 1000px grey copy
 * (same measure and scale as the qkyc pre-check). Returns null if the browser cannot decode it.
 */
export async function estimateSharpness(source: Blob): Promise<{ lapVar: number; width: number; height: number } | null> {
	const url = URL.createObjectURL(source)
	try {
		const img = await new Promise<HTMLImageElement>((resolve, reject) => {
			const el = new Image()
			el.onload = () => resolve(el)
			el.onerror = () => reject(new Error("decode"))
			el.src = url
		})
		const s = Math.min(1, 1000 / Math.max(img.naturalWidth, img.naturalHeight))
		const w = Math.max(3, Math.round(img.naturalWidth * s))
		const h = Math.max(3, Math.round(img.naturalHeight * s))
		const c = document.createElement("canvas")
		c.width = w
		c.height = h
		const ctx = c.getContext("2d", { willReadFrequently: true })
		if (!ctx) return null
		ctx.drawImage(img, 0, 0, w, h)
		const d = ctx.getImageData(0, 0, w, h).data
		const g = new Float32Array(w * h)
		for (let i = 0, p = 0; i < g.length; i++, p += 4) g[i] = 0.299 * d[p]! + 0.587 * d[p + 1]! + 0.114 * d[p + 2]!
		let sum = 0
		let sq = 0
		let n = 0
		for (let y = 1; y < h - 1; y++) {
			for (let x = 1; x < w - 1; x++) {
				const i = y * w + x
				const v = g[i - w]! + g[i + w]! + g[i - 1]! + g[i + 1]! - 4 * g[i]!
				sum += v
				sq += v * v
				n++
			}
		}
		const mean = sum / n
		return { lapVar: sq / n - mean * mean, width: img.naturalWidth, height: img.naturalHeight }
	} catch {
		return null
	} finally {
		URL.revokeObjectURL(url)
	}
}

/** Client-side focus thresholds (match qkyc Q_BLUR_ID_LAPVAR / Q_BLUR_SELFIE_LAPVAR). */
export const CLIENT_BLUR_ID = 40
export const CLIENT_BLUR_SELFIE = 8
