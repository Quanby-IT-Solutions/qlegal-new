import { ORPCError } from "@orpc/server"

import { normalizePhilippineMobile } from "@repo/contracts"

export const CLIENT_UPLOAD_PHONE_REQUIRED_MESSAGE =
	"Add a Philippine mobile number to your profile before uploading a document."

/** Profile phone required on a client document upload, stored as E.164. */
export function resolveClientUploadPhone(raw: string | null | undefined): string {
	const normalized = normalizePhilippineMobile(raw ?? "")
	if (!normalized) {
		throw new ORPCError("BAD_REQUEST", { message: CLIENT_UPLOAD_PHONE_REQUIRED_MESSAGE })
	}
	return normalized
}
