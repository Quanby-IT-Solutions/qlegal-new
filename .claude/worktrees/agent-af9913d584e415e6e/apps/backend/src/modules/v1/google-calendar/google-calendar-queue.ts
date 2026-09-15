type GoogleCalendarConnectionStatus = "connected" | "reauthorize_required" | "disconnected" | null
type EnpWorkspaceKind = "personal" | "firm" | null

export function isIndependentEnpCalendarSyncCandidate(input: {
	subOrgKind: EnpWorkspaceKind
	connectionStatus: GoogleCalendarConnectionStatus
}): boolean {
	return input.subOrgKind === "personal" && input.connectionStatus === "connected"
}
