export const EMAIL_ADAPTER = Symbol("EMAIL_ADAPTER")

export type TransactionalEmailTemplate =
	| "welcome"
	| "exam_pass"
	| "exam_fail"
	| "certificate_issued"
	| "exam_retake_instructions"
	| "appointment_confirmed"
	| "appointment_declined"
	| "quicksign_session_invite"

export interface EmailAdapter {
	sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>
	): Promise<void>
}
