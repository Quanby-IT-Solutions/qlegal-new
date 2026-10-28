/**
 * New bookings are shared-room only. The admission picker stays hidden even
 * when a legacy platform flag is still on.
 */
export function showSignerAdmissionSelect(_args: {
	isVideoMeeting: boolean
	queuedAdmissionEnabled: boolean
}): boolean {
	return false
}
