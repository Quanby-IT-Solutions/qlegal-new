import { oc } from "@orpc/contract"

import {
	EmailMfaPreferenceSchema,
	EmailMfaStatusSchema,
	RequestEmailMfaOtpInputSchema,
	RequestEmailMfaOtpResultSchema,
	SetEmailMfaPreferenceSchema,
	VerifyEmailMfaOtpInputSchema,
	VerifyEmailMfaOtpResultSchema,
} from "./email-mfa.schema.js"

export const emailMfaContract = {
	status: oc
		.route({
			method: "GET",
			path: "/email/mfa/status",
			summary: "Get current email MFA status for this session",
			tags: ["Email MFA"],
		})
		.output(EmailMfaStatusSchema),

	requestOtp: oc
		.route({
			method: "POST",
			path: "/email/mfa/request",
			summary: "Request email MFA OTP for this session",
			tags: ["Email MFA"],
		})
		.input(RequestEmailMfaOtpInputSchema)
		.output(RequestEmailMfaOtpResultSchema),

	verifyOtp: oc
		.route({
			method: "POST",
			path: "/email/mfa/verify",
			summary: "Verify email MFA OTP and mark session as MFA verified",
			tags: ["Email MFA"],
		})
		.input(VerifyEmailMfaOtpInputSchema)
		.output(VerifyEmailMfaOtpResultSchema),

	getPreference: oc
		.route({
			method: "GET",
			path: "/email/mfa/preference",
			summary: "Get the current user's email MFA preference",
			tags: ["Email MFA"],
		})
		.output(EmailMfaPreferenceSchema),

	setPreference: oc
		.route({
			method: "POST",
			path: "/email/mfa/preference",
			summary: "Toggle the current user's email MFA preference",
			tags: ["Email MFA"],
		})
		.input(SetEmailMfaPreferenceSchema)
		.output(EmailMfaPreferenceSchema),

	/** T-008 §4A: a code to confirm a two-step verification change on a signed-in session. */
	requestStepUpOtp: oc
		.route({
			method: "POST",
			path: "/email/mfa/step-up/request",
			summary: "Email a code to confirm a two-step verification change",
			tags: ["Email MFA"],
		})
		.input(RequestEmailMfaOtpInputSchema)
		.output(RequestEmailMfaOtpResultSchema),

	verifyStepUpOtp: oc
		.route({
			method: "POST",
			path: "/email/mfa/step-up/verify",
			summary: "Verify the confirmation code for a two-step verification change",
			tags: ["Email MFA"],
		})
		.input(VerifyEmailMfaOtpInputSchema)
		.output(VerifyEmailMfaOtpResultSchema),
}
