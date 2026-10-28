/** Shown instead of an admission-mode picker. New sessions are one shared room. */
export const SHARED_SESSION_ADMISSION_LINE = "All signers join one shared session."

/** One mode remains, so there is nothing to choose. */
export function admissionModeLabels(): { line: string } {
	return { line: SHARED_SESSION_ADMISSION_LINE }
}
