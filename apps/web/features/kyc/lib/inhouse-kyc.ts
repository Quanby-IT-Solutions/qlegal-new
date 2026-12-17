import { env } from "@/env"

export type InhouseKycProvider = "hyperverge" | "inhouse"

export type InhouseKycConfig = {
	provider: InhouseKycProvider
	idTypes: { key: string; label: string }[]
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

function apiBase(): string {
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

let configLoad: Promise<InhouseKycConfig> | null = null

/** Which KYC provider the API uses (KYC_PROVIDER on the backend). Falls back to HyperVerge. */
export function loadInhouseKycConfig(): Promise<InhouseKycConfig> {
	if (!configLoad) {
		configLoad = fetch(`${apiBase()}/v1/onboarding/inhouse-kyc/config`, { credentials: "include" })
			.then(async res => {
				if (!res.ok) return { provider: "hyperverge" as const, idTypes: [] }
				const body = (await res.json()) as Partial<InhouseKycConfig>
				return {
					provider: body.provider === "inhouse" ? ("inhouse" as const) : ("hyperverge" as const),
					idTypes: Array.isArray(body.idTypes) ? body.idTypes : [],
				}
			})
			.catch(() => {
				configLoad = null
				return { provider: "hyperverge" as const, idTypes: [] }
			})
	}
	return configLoad
}

async function readErrorMessage(res: Response): Promise<string> {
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
	return `Verification failed (${res.status})`
}

export async function submitInhouseKyc(input: {
	idImage: Blob
	selfie: Blob
	idTypeHint?: string
}): Promise<InhouseKycResult> {
	const form = new FormData()
	form.append("id_image", input.idImage, "id.jpg")
	form.append("selfie", input.selfie, "selfie.jpg")
	if (input.idTypeHint) form.append("id_type_hint", input.idTypeHint)
	const res = await fetch(`${apiBase()}/v1/onboarding/inhouse-kyc/verify`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) throw new Error(await readErrorMessage(res))
	return (await res.json()) as InhouseKycResult
}

/** Downscale to at most maxSide px and re-encode as JPEG so uploads stay small. */
export async function toJpeg(source: Blob, maxSide = 1600, quality = 0.9): Promise<Blob> {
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
