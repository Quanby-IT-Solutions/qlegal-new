import type { RegistryAct } from "@repo/contracts"

/** PURPOSE OF REQUEST: the client's upload reason, then any later inspect/copy purpose. */
export function requestPurposes(act: RegistryAct): string {
	const upload = act.purposeOfNotarization?.trim() || ""
	const requests = act.enbAccessRequests ?? []
	const requestText = requests
		.map(req => req.enbComplianceForm?.purposeOfRequest?.trim() || req.lawfulPurpose)
		.join(" | ")
	if (upload && requestText) return `${upload} | ${requestText}`
	if (upload) return upload
	return requestText || "-"
}
