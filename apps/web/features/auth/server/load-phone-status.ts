import "server-only"

import { getCookieHeader } from "@/core/lib/cookie-utils"
import { env } from "@/env"

function nestApiBase(): string {
	const internal = env.INTERNAL_API_BASE_URL?.replace(/\/$/, "")
	if (internal) return internal
	if (env.NODE_ENV === "development") {
		const proxyOrigin = env.BACKEND_PROXY_ORIGIN?.replace(/\/$/, "") ?? "http://127.0.0.1:3080"
		return `${proxyOrigin}/api`
	}
	return env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")
}

type ProfilePhoneSnapshot = {
	phone?: string | null
	role?: string | null
}

/**
 * Returns `true` when the user already has a contact number (or is an admin role
 * that is not required to provide one), `false` when a phone is still required,
 * and `null` when the profile could not be fetched.
 */
export async function loadPhoneStatus(): Promise<boolean | null> {
	const cookie = await getCookieHeader()
	if (!cookie.trim()) return null

	const base = nestApiBase()
	const version = env.NEXT_PUBLIC_API_VERSION.replace(/^\//, "")
	const url = `${base}/${version}/profile/me`

	try {
		const res = await fetch(url, { headers: { cookie }, cache: "no-store" })
		if (!res.ok) return null
		const profile = (await res.json()) as ProfilePhoneSnapshot
		const role = profile.role ?? ""
		if (role === "admin" || role === "super_admin" || role === "sub_org_admin") {
			return true
		}
		return Boolean(profile.phone?.trim())
	} catch {
		return null
	}
}
