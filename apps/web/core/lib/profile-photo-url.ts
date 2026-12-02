import { env } from "@/env"

const PROFILE_PHOTO_PATH =
	/^\/api\/v1\/profile-photos\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/**
 * Browser `src` for a stored `users.image` value.
 * Uploaded photos are saved as `/api/v1/profile-photos/<uuid>` (same-origin). Booking /
 * directory cards must still resolve them against `NEXT_PUBLIC_API_BASE_URL` so the image
 * loads when the page origin does not proxy `/api` the same way the ENP portal does.
 */
export function resolveProfilePhotoSrc(image: string | null | undefined): string | null {
	const value = image?.trim()
	if (!value) return null
	if (/^https?:\/\//i.test(value)) return value

	const match = PROFILE_PHOTO_PATH.exec(value)
	if (match) {
		const base = env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
		const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
		return `${base}/${version}/profile-photos/${match[1]}`
	}

	if (value.startsWith("/")) return value
	return value
}
