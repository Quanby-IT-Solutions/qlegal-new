import { env } from "@/env"

const ORG_LOGO_MAX_BYTES = 2 * 1024 * 1024
const ORG_LOGO_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"])

export function validateOrgLogoFile(file: File): string | null {
	const mime = file.type.toLowerCase()
	if (!ORG_LOGO_MIMES.has(mime)) {
		return "Logo must be a PNG, JPEG, WebP, or SVG file."
	}
	if (file.size <= 0) return "File is empty."
	if (file.size > ORG_LOGO_MAX_BYTES) return "Logo must be 2MB or smaller."
	return null
}

export async function uploadOrgLogoFile(args: {
	file: File
	subOrgId: string
}): Promise<{ fileObjectId: string }> {
	const error = validateOrgLogoFile(args.file)
	if (error) throw new Error(error)

	const form = new FormData()
	form.append("file", args.file)
	form.append("bucket", "qlegal-documents")
	form.append("purpose", "org_logo")
	form.append("sub_org_id", args.subOrgId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const url = `${base}/v1/files?sub_org_id=${encodeURIComponent(args.subOrgId)}`
	const res = await fetch(url, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) {
		let message = `Upload failed (${res.status})`
		try {
			const body = (await res.json()) as { message?: string }
			if (typeof body.message === "string" && body.message.trim()) message = body.message
		} catch {
			/* ignore */
		}
		throw new Error(message)
	}
	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
