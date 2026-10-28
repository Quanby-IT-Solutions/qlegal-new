/**
 * Whether send-quote shows the shared-room / queued admission Select.
 * When the platform flag is off there is nothing to choose — force shared room.
 */
export function showSignerAdmissionSelect(args: {
	isVideoMeeting: boolean
	queuedAdmissionEnabled: boolean
}): boolean {
	return args.isVideoMeeting && args.queuedAdmissionEnabled
}
