/** Placeholder stored in `recording_egress_id` while one request is starting LiveKit egress. */
export const RECORDING_CLAIM_PREFIX = "claiming:"

export function isRecordingClaim(egressId: string): boolean {
	return egressId.startsWith(RECORDING_CLAIM_PREFIX)
}
