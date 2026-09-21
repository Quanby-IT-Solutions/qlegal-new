/** Pure gate used by firm upload Submit (and unit-tested). */
export function canSubmitDocumentUploadWithOfflineSchedule(input: {
	baseValid: boolean
	requiresOfflineSchedule: boolean
	scheduledSlotIso: string | null
}): boolean {
	if (!input.baseValid) return false
	if (input.requiresOfflineSchedule && !input.scheduledSlotIso?.trim()) return false
	return true
}
