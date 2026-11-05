import {
	BadRequestException,
	Inject,
	Injectable,
	Logger,
	UnauthorizedException,
} from "@nestjs/common"
import { ORPCError } from "@orpc/server"
import { desc, eq } from "drizzle-orm"

import { notarioBillingInvoices, notarioBillingWebhookEvents, users } from "@repo/db/schema"

import { EMAIL_ADAPTER, type EmailAdapter } from "@/services/email/email-adapter"
import { db } from "@/common/database/database.client"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { EventsService } from "@/modules/v1/events/events.service"

import {
	parseNotarioBillingWebhookPayload,
	type ParsedNotarioBillingInvoice,
} from "./lib/notario-billing-payload"
import {
	NOTARIO_BILLING_SIGNATURE_HEADER,
	verifyNotarioBillingSignature,
} from "./lib/notario-billing-signature"

function requireUserId(ctx: QlegalSessionContext | null): string {
	if (!ctx?.userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	return ctx.userId
}

function headerString(headers: Record<string, unknown>, name: string): string | null {
	const raw = headers[name] ?? headers[name.toUpperCase()] ?? headers[name.toLowerCase()]
	if (typeof raw === "string" && raw.trim()) return raw.trim()
	if (Array.isArray(raw) && typeof raw[0] === "string" && raw[0].trim()) return raw[0].trim()
	return null
}

@Injectable()
export class NotarioBillingService {
	private readonly log = new Logger(NotarioBillingService.name)

	constructor(
		private readonly events: EventsService,
		@Inject(EMAIL_ADAPTER) private readonly email: EmailAdapter
	) {}

	assertConfigured() {
		if (!env.NOTARIO_BILLING_WEBHOOK_SECRET?.trim()) {
			throw new BadRequestException("NOTARIO_BILLING_WEBHOOK_SECRET is not configured")
		}
	}

	assertValidSignature(headers: Record<string, unknown>, rawBody: Buffer) {
		this.assertConfigured()
		const headerVal = headerString(headers, NOTARIO_BILLING_SIGNATURE_HEADER)
		if (!headerVal) {
			throw new UnauthorizedException("Missing Notario Billing webhook signature")
		}
		const ok = verifyNotarioBillingSignature(
			env.NOTARIO_BILLING_WEBHOOK_SECRET!.trim(),
			rawBody,
			headerVal
		)
		if (!ok) throw new UnauthorizedException("Invalid Notario Billing webhook signature")
	}

	/**
	 * Process a verified webhook. Always records `event_id` so retries are no-ops.
	 * Returns quickly after persistence; email / socket fan-out is best-effort.
	 */
	async handleVerifiedWebhook(
		json: unknown
	): Promise<{ duplicate: boolean; invoiceNumber: string }> {
		let parsed: ParsedNotarioBillingInvoice
		try {
			parsed = parseNotarioBillingWebhookPayload(json)
		} catch (error) {
			throw new BadRequestException(error instanceof Error ? error.message : String(error))
		}

		const [existingEvent] = await db
			.select({ eventId: notarioBillingWebhookEvents.eventId })
			.from(notarioBillingWebhookEvents)
			.where(eq(notarioBillingWebhookEvents.eventId, parsed.eventId))
			.limit(1)
		if (existingEvent) {
			return { duplicate: true, invoiceNumber: parsed.invoiceNumber }
		}

		const enpUserId = await this.resolveEnpUserId(parsed)
		if (!enpUserId) {
			throw new BadRequestException(
				`Unknown ENP for invoice ${parsed.invoiceNumber} (enp_id / enp_email)`
			)
		}

		const now = new Date()
		await db.transaction(async tx => {
			await tx.insert(notarioBillingWebhookEvents).values({
				eventId: parsed.eventId,
				eventType: parsed.eventType,
				invoiceNumber: parsed.invoiceNumber,
				receivedAt: now,
			})

			const values = {
				invoiceNumber: parsed.invoiceNumber,
				enpUserId,
				enpEmail: parsed.enpEmail,
				status: parsed.status,
				periodStart: parsed.periodStart,
				periodEnd: parsed.periodEnd,
				dueAt: parsed.dueAt,
				issuedAt: parsed.issuedAt ?? now,
				subtotalPhp: parsed.subtotalPhp,
				vatPhp: parsed.vatPhp,
				totalPhp: parsed.totalPhp,
				currency: parsed.currency,
				payUrl: parsed.payUrl,
				qrCodeUrl: parsed.qrCodeUrl,
				publicUrl: parsed.publicUrl,
				lines: parsed.lines,
				rawPayload: parsed.raw,
				updatedAt: now,
				...(parsed.eventType === "invoice.reminder" ? { lastReminderSentAt: now } : {}),
			}

			await tx
				.insert(notarioBillingInvoices)
				.values({ ...values, createdAt: now })
				.onConflictDoUpdate({
					target: notarioBillingInvoices.invoiceNumber,
					set: values,
				})
		})

		void this.notifyEnp(enpUserId, parsed).catch(error => {
			this.log.warn(
				`Notario billing notify failed invoice=${parsed.invoiceNumber}: ${
					error instanceof Error ? error.message : String(error)
				}`
			)
		})

		return { duplicate: false, invoiceNumber: parsed.invoiceNumber }
	}

	async listMyInvoices(ctx: QlegalSessionContext | null, input: { limit?: number }) {
		const userId = requireUserId(ctx)
		const limit = Math.min(Math.max(input.limit ?? 20, 1), 100)
		const rows = await db
			.select()
			.from(notarioBillingInvoices)
			.where(eq(notarioBillingInvoices.enpUserId, userId))
			.orderBy(desc(notarioBillingInvoices.issuedAt), desc(notarioBillingInvoices.createdAt))
			.limit(limit)

		return {
			items: rows.map(row => ({
				id: row.id,
				invoiceNumber: row.invoiceNumber,
				status: row.status,
				periodStart: row.periodStart?.toISOString() ?? null,
				periodEnd: row.periodEnd?.toISOString() ?? null,
				dueAt: row.dueAt?.toISOString() ?? null,
				issuedAt: row.issuedAt?.toISOString() ?? null,
				subtotalPhp: row.subtotalPhp,
				vatPhp: row.vatPhp,
				totalPhp: row.totalPhp,
				currency: row.currency,
				payUrl: row.payUrl,
				qrCodeUrl: row.qrCodeUrl,
				publicUrl: row.publicUrl,
				lines: row.lines ?? [],
			})),
		}
	}

	/**
	 * Tell billing.notario.ph that this invoice was paid on NotarioPH.
	 * Skip when PayMongo already notified billing, or when outbound API is unset.
	 * Another ENP's invoice reads as not found, so invoice numbers cannot be probed.
	 */
	async reportPaymentToBilling(
		ctx: QlegalSessionContext | null,
		invoiceNumber: string
	): Promise<void> {
		const userId = requireUserId(ctx)
		const [row] = await db
			.select()
			.from(notarioBillingInvoices)
			.where(eq(notarioBillingInvoices.invoiceNumber, invoiceNumber))
			.limit(1)
		if (row?.enpUserId !== userId) {
			throw new ORPCError("NOT_FOUND", { message: "Invoice not found" })
		}
		if (row.paymentReportedAt) return

		const base = env.NOTARIO_BILLING_API_BASE_URL?.trim().replace(/\/$/, "")
		const key = env.NOTARIO_BILLING_API_KEY?.trim()
		if (!base || !key) {
			this.log.warn(
				`Skipping payment report for ${invoiceNumber}: NOTARIO_BILLING_API_BASE_URL / KEY unset`
			)
			return
		}

		const res = await fetch(`${base}/payments`, {
			method: "POST",
			headers: {
				"content-type": "application/json",
				"authorization": `Bearer ${key}`,
				"x-api-key": key,
				"user-agent": "NotarioPH-BillingPayments/1.0",
			},
			body: JSON.stringify({
				invoice_number: invoiceNumber,
				amount_php: row.totalPhp,
				currency: row.currency,
				paid_at: new Date().toISOString(),
			}),
			signal: AbortSignal.timeout(15_000),
			redirect: "manual",
		})
		if (!res.ok) {
			const text = await res.text().catch(() => "")
			throw new ORPCError("BAD_GATEWAY", {
				message: `Billing payment report failed HTTP ${res.status}: ${text.slice(0, 200)}`,
			})
		}

		await db
			.update(notarioBillingInvoices)
			.set({
				status: "paid",
				paymentReportedAt: new Date(),
				updatedAt: new Date(),
			})
			.where(eq(notarioBillingInvoices.invoiceNumber, invoiceNumber))
	}

	private async resolveEnpUserId(parsed: ParsedNotarioBillingInvoice): Promise<string | null> {
		if (parsed.enpId) {
			const [byId] = await db
				.select({ id: users.id })
				.from(users)
				.where(eq(users.id, parsed.enpId))
				.limit(1)
			if (byId) return byId.id
		}
		if (parsed.enpEmail) {
			const [byEmail] = await db
				.select({ id: users.id })
				.from(users)
				.where(eq(users.email, parsed.enpEmail.toLowerCase()))
				.limit(1)
			if (byEmail) return byEmail.id
		}
		return null
	}

	private async notifyEnp(enpUserId: string, parsed: ParsedNotarioBillingInvoice): Promise<void> {
		const invoiceUrl =
			parsed.publicUrl ||
			parsed.payUrl ||
			`${publicAppUrl()}/tokens?invoice=${encodeURIComponent(parsed.invoiceNumber)}`

		try {
			this.events.emitToUser(enpUserId, "notario-billing:invoice-updated", {
				invoiceNumber: parsed.invoiceNumber,
				event: parsed.eventType,
				totalPhp: parsed.totalPhp,
				dueAt: parsed.dueAt?.toISOString() ?? null,
				payUrl: parsed.payUrl,
			})
		} catch (error) {
			this.log.warn(
				`socket notify failed: ${error instanceof Error ? error.message : String(error)}`
			)
		}

		// Day-3 / day-6 reminders are owned by Notario Billing — do not email from NotarioPH.
		if (parsed.eventType !== "invoice.issued") return

		const [user] = await db
			.select({ name: users.name, email: users.email })
			.from(users)
			.where(eq(users.id, enpUserId))
			.limit(1)
		if (!user?.email) return

		await this.email.sendTransactional(user.email, "notario_billing_invoice_issued", {
			name: user.name ?? "ENP",
			invoiceNumber: parsed.invoiceNumber,
			amountPhp: parsed.totalPhp.toLocaleString("en-PH"),
			dueDate: parsed.dueAt
				? parsed.dueAt.toLocaleDateString("en-PH", {
						timeZone: "Asia/Manila",
						year: "numeric",
						month: "long",
						day: "numeric",
					})
				: "—",
			payUrl: parsed.payUrl ?? invoiceUrl,
			invoiceUrl,
		})
	}
}
