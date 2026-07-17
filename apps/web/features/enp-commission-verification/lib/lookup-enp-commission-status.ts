import { getApiUrl } from "@/core/lib/utils"

export interface VerifyEnpCommissionStatusResponse {
	found: boolean
	enpName: string | null
	commissionNo: string | null
	rollNo: string | null
	commissionValidUntil: string | null
	scCommissionStatus: string | null
	commissionRecordStatus: "active" | "expired" | "suspended" | null
	headline: string | null
	message: string | null
}

export async function lookupEnpCommissionStatus(input: {
	commission: string
	roll: string
}): Promise<VerifyEnpCommissionStatusResponse> {
	const base = getApiUrl()
	const params = new URLSearchParams({
		commission: input.commission.trim(),
		roll: input.roll.trim(),
	})
	const res = await fetch(`${base}/verify/enp-commission?${params.toString()}`, {
		method: "GET",
		headers: { Accept: "application/json" },
	})
	const json = (await res.json().catch(() => ({}))) as VerifyEnpCommissionStatusResponse & {
		message?: string
	}
	if (!res.ok) {
		const err =
			typeof json === "object" && json && "message" in json && typeof json.message === "string"
				? json.message
				: `Commission status lookup failed (${res.status})`
		throw new Error(err)
	}
	return json
}
