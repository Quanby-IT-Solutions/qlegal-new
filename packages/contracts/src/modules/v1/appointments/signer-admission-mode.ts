import { z } from "zod"

import { sessionUsesVideoMeeting, type AppointmentSessionMode } from "./session-mode.js"

/** How non-ENP signers are admitted to the LiveKit room. */
export const SignerAdmissionModeEnum = z.enum(["shared_room", "queued_1to1"])
export type SignerAdmissionMode = z.infer<typeof SignerAdmissionModeEnum>

export const DEFAULT_SIGNER_ADMISSION_MODE: SignerAdmissionMode = "shared_room"

/** New create and quote payloads. Existing rows still use {@link SignerAdmissionModeEnum}. */
export const QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE =
	"Queued one-at-a-time sessions are no longer offered."

export const NewBookingSignerAdmissionModeSchema = z.literal("shared_room", {
	error: QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE,
})

/**
 * Queued 1:1 is only meaningful for video REN/hybrid sessions.
 * Returns an error message when the combination is invalid; otherwise null.
 */
export function validateSignerAdmissionMode(args: {
	mode: SignerAdmissionMode
	sessionMode: AppointmentSessionMode
}): string | null {
	if (args.mode === "shared_room") return null
	if (!sessionUsesVideoMeeting(args.sessionMode)) {
		return "Queued one-at-a-time signer admission requires a remote or hybrid video session."
	}
	return null
}

export function isQueuedSignerAdmission(mode: SignerAdmissionMode | null | undefined): boolean {
	return mode === "queued_1to1"
}
