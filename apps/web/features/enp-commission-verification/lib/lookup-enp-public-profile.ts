import { getApiUrl } from "@/core/lib/utils"

export interface VerifyEnpPublicProfileResponse {
	found: boolean
	enpName: string | null
	avatarUrl: string | null
	rollNo: string | null
	rollDate: string | null
	commissionNo: string | null
	commissionValidUntil: string | null
	scCommissionStatus: string | null
	commissionRecordStatus: "active" | "expired" | "suspended" | null
	ptrNo: string | null
	ptrDate: string | null
	ptrLocation: string | null
	ibpNo: string | null
	ibpDate: string | null
	ibpChapter: string | null
	mcleNo: string | null
	mcleStatus: "newly_admitted" | "practicing" | null
	mclePeriod: string | null
	mcleDate: string | null
	ulasCompliance: string | null
	ulasNote: string | null
	ulasDate: string | null
	officeAddress: string | null
	commissionArea: string | null
	headline: string | null
	message: string | null
}

const ENP_USER_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

export function isEnpVerificationUserId(userId: string): boolean {
	return ENP_USER_ID_PATTERN.test(userId.trim())
}

export async function lookupEnpPublicProfile(
	userId: string
): Promise<VerifyEnpPublicProfileResponse> {
	const id = userId.trim()
	if (!isEnpVerificationUserId(id)) {
		throw new Error("This verification link is not valid.")
	}
	const base = getApiUrl()
	const res = await fetch(`${base}/verify/enp/${encodeURIComponent(id)}`, {
		method: "GET",
		headers: { Accept: "application/json" },
	})
	const json = (await res.json().catch(() => ({}))) as VerifyEnpPublicProfileResponse & {
		message?: string
	}
	if (!res.ok) {
		const err =
			typeof json === "object" && json && "message" in json && typeof json.message === "string"
				? json.message
				: `ENP verification failed (${res.status})`
		throw new Error(err)
	}
	return json
}
