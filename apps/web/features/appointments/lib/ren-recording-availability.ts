/**
 * Whether this meeting may be recorded at all.
 *
 * **Never a consultation.** A notarial act is recorded as part of the record; a legal
 * consultation is privileged, and recording it is not offered. The API has always refused
 * — `startServerRecording` answers "Server recording is not used for consultation
 * sessions" — while three screens went on showing the checkbox, so a client could ask for
 * a recording they would never get, and a lawyer could believe one was being made.
 */
export function renRecordingAvailable(input: {
	sessionMode: "remote" | "in_person" | "hybrid" | string | null | undefined
	appointmentPurpose?: "notarization" | "consultation" | null
}): boolean {
	if (input.appointmentPurpose === "consultation") return false
	return input.sessionMode === "remote" || input.sessionMode === "hybrid"
}

/** True when a video REN meeting can be recorded and the user has not checked the box yet. */
export function shouldNudgeRenRecordingPreference(input: {
	sessionMode: "remote" | "in_person" | "hybrid" | string | null | undefined
	recordingRequested: boolean
	appointmentPurpose?: "notarization" | "consultation" | null
}): boolean {
	if (input.recordingRequested) return false
	return renRecordingAvailable(input)
}
