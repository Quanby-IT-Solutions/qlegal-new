import {
	MANUAL_ID_IMAGE_MAX_BYTES,
	MANUAL_ID_IMAGE_MIMES,
	type AdminManualIdentityImageUploadResult,
} from "@repo/contracts"

import { env } from "@/env"

export const MANUAL_ID_IMAGE_ACCEPT = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"

export function validateManualIdImage(file: File): string | null {
	if (!(MANUAL_ID_IMAGE_MIMES as readonly string[]).includes(file.type.toLowerCase())) {
		return "Upload a JPEG, PNG or WebP image."
	}
	if (file.size <= 0) return "The image is empty."
	if (file.size > MANUAL_ID_IMAGE_MAX_BYTES) return "The image must be 10 MB or smaller."
	return null
}

/**
 * Super admin uploads one side of a user's government ID for the manual ID record. The image is
 * stored as the user's KYC ID file; nothing on the profile changes until the record is saved.
 */
export async function uploadManualIdImage(args: {
	userId: string
	file: File
}): Promise<AdminManualIdentityImageUploadResult> {
	const err = validateManualIdImage(args.file)
	if (err) throw new Error(err)

	const form = new FormData()
	form.append("file", args.file)
	form.append("userId", args.userId)

	const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
	const res = await fetch(`${base}/v1/files/admin/manual-id-image-upload`, {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) {
		let message = `Upload failed (${res.status})`
		try {
			const body = (await res.json()) as {
				message?: string | string[]
				error?: { message?: string | string[] }
			}
			const raw = body.error?.message ?? body.message
			if (typeof raw === "string" && raw.trim()) message = raw.trim()
			else if (Array.isArray(raw) && raw.length > 0) message = raw.join(", ")
		} catch {
			/* not JSON */
		}
		throw new Error(message)
	}
	const data = (await res.json()) as { fileObjectId?: string }
	if (!data.fileObjectId) throw new Error("Upload succeeded but no file id was returned")
	return { fileObjectId: data.fileObjectId }
}
