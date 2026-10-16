import { Injectable, Logger } from "@nestjs/common"

import { env } from "@/config/env.config"

import type { EmailAdapter, TransactionalEmailTemplate } from "./email-adapter"
import { renderTransactionalEmail } from "./transactional-templates"

const SUBJECTS: Record<TransactionalEmailTemplate, string> = {
	welcome: "Welcome to Quanby Legal",
	password_reset: "Reset your QLegal password",
	login_mfa_otp: "Your QLegal Login Code",
	email_verification_otp: "Verify your email — QLegal Code",
	exam_pass: "Congratulations — you passed the certification exam",
	exam_fail: "Certification exam results",
	certificate_issued: "Your ENP certificate is ready",
	exam_retake_instructions: "Exam retake payment confirmed",
	appointment_confirmed: "Your appointment was confirmed",
	appointment_declined: "Your appointment request was declined",
	quicksign_session_invite: "QuickSign — your notarization session is scheduled",
	sub_org_admin_invite: "Create your Quanby Legal sub-organization admin account",
	secretary_invite: "Create your Quanby Legal secretary account",
	firm_client_invite: "Join your law firm on Quanby Legal",
	sub_org_token_allocation_approved: "Tokens were added to your sub-organization inventory",
	enp_token_grant_approved: "Your token request was approved",
	enp_token_grant_rejected: "Your token request was not approved",
	ticket_status_updated: "Your support ticket status was updated",
	postpaid_statement_issued: "Your QLegal Qredit statement",
	postpaid_statement_reminder: "Your Qredit statement is due soon",
	postpaid_statement_overdue: "Your Qredit statement is overdue",
	postpaid_statement_settled: "Payment received for your Qredit statement",
	postpaid_limit_warning: "You're close to your postpaid Qredit limit",
	postpaid_reload_decided: "Update on your postpaid reload request",
	client_billing_account_granted: "You have a billing account on QLegal",
	client_billing_statement_issued: "Your QLegal statement of account",
	client_billing_statement_reminder: "Your statement of account is due soon",
	client_billing_statement_overdue: "Your statement of account is overdue",
	client_billing_payment_submitted: "A client submitted a statement payment",
	client_billing_payment_confirmed: "Your statement payment was confirmed",
	client_billing_payment_rejected: "Your statement payment was not confirmed",
	enp_document_ready_to_pay: "Your notary prepared a document for notarization",
}

@Injectable()
export class ResendEmailAdapter implements EmailAdapter {
	private readonly log = new Logger(ResendEmailAdapter.name)

	async sendTransactional(
		to: string,
		template: TransactionalEmailTemplate,
		vars: Record<string, string>
	) {
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn("RESEND_API_KEY missing; skipping transactional email")
			return
		}
		const from = env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev"
		const rendered = renderTransactionalEmail(template, vars, {
			subjectFallback: SUBJECTS[template],
		})
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: rendered.subject,
				text: rendered.text,
				...(rendered.html ? { html: rendered.html } : {}),
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend error ${res.status}: ${t}`)
			throw new Error(`Resend transactional email failed with status ${res.status}`)
		}
	}

	async sendQuicksignSessionInvite(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "QuickSign invite")
	}

	async sendEnbSigningInvite(to: string, payload: { subject: string; html: string; text: string }) {
		await this.deliverHtmlInvite(to, payload, "ENB signing invite")
	}

	private async deliverHtmlInvite(
		to: string,
		payload: { subject: string; html: string; text: string },
		label: string
	) {
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn(`RESEND_API_KEY missing; skipping ${label} email`)
			return
		}
		const from = env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev"
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: payload.subject,
				html: payload.html,
				text: payload.text,
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend ${label} error ${res.status}: ${t}`)
			throw new Error(`Resend ${label} failed with status ${res.status}`)
		}
	}

	async sendNotarizedPdfDelivery(
		to: string,
		payload: {
			subject: string
			html: string
			text: string
			filename: string
			pdf: Buffer
		}
	) {
		const key = env.RESEND_API_KEY
		if (!key) {
			this.log.warn("RESEND_API_KEY missing; skipping notarized PDF email")
			return
		}
		const from = env.RESEND_FROM_EMAIL ?? "onboarding@resend.dev"
		const res = await fetch("https://api.resend.com/emails", {
			method: "POST",
			headers: { "Authorization": `Bearer ${key}`, "Content-Type": "application/json" },
			body: JSON.stringify({
				from,
				to: [to],
				subject: payload.subject,
				html: payload.html,
				text: payload.text,
				attachments: [
					{
						filename: payload.filename,
						content: payload.pdf.toString("base64"),
					},
				],
			}),
		})
		if (!res.ok) {
			const t = await res.text()
			this.log.error(`Resend notarized PDF email error ${res.status}: ${t}`)
			throw new Error(`Resend notarized PDF email failed with status ${res.status}`)
		}
	}

	async sendDocumentPasswordNotice(
		to: string,
		payload: { subject: string; html: string; text: string }
	) {
		await this.deliverHtmlInvite(to, payload, "Document password notice")
	}

	async sendSecurityAlert(to: string, payload: { subject: string; text: string }) {
		await this.deliverHtmlInvite(
			to,
			{ ...payload, html: `<p>${payload.text}</p>` },
			"security alert"
		)
	}
}
