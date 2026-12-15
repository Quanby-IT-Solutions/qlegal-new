import { Controller, forwardRef, Inject, Logger, Req } from "@nestjs/common"
import { Implement } from "@orpc/nest"
import { implement, ORPCError } from "@orpc/server"
import { Session, type UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import { scNormalizeId } from "@/services/sc-registry/supreme-court-client"
import { runOrpcHandler } from "@/common/orpc/http-exception-to-orpc"
import { SlidingWindowRateLimitService } from "@/common/rate-limit/sliding-window-rate-limit.service"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { v1 } from "@/config/api-versions.config"
import { env } from "@/config/env.config"
import { AuditEvent } from "@/shared/decorators/audit-event.decorator"

import { EnbAccessPaymentService } from "../enb-access/enb-access-payment.service"
import { applyCommonScenario, applyDelay, getMockScenario } from "../mock-data/mock-scenario.util"
import { resolveRegistryEnpUserId } from "./lib/resolve-registry-enp-user-id"
import { buildLastSixMonthsActCounts, RegistryService } from "./registry.service"

// Lazy require breaks the circular value dependency with AppointmentsService at module load time.
const getAppointmentsService = () =>
	require("../appointments/appointments.service")
		.AppointmentsService as typeof import("../appointments/appointments.service").AppointmentsService

function actingEnpFromInput(input: unknown): string | undefined {
	if (!input || typeof input !== "object") return undefined
	const value = (input as { actingEnpUserId?: unknown }).actingEnpUserId
	return typeof value === "string" ? value : undefined
}

function assertSuperAdmin(req: Request, session: UserSession, context: unknown): void {
	if (!session.user?.id) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	if (qlegal?.role !== "super_admin") {
		throw new ORPCError("FORBIDDEN", { message: "Super admin access required" })
	}
}

/** Read-only ENP books: super_admin and accounting may inspect ledgers for reconciliation. */
function assertEnpBookReader(req: Request, session: UserSession, context: unknown): void {
	if (!session.user?.id) {
		throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
	}
	const qlegal =
		(context as { qlegal: QlegalSessionContext | null }).qlegal ?? req.qlegalSessionContext ?? null
	if (qlegal?.role !== "super_admin" && qlegal?.role !== "accounting") {
		throw new ORPCError("FORBIDDEN", { message: "Accounting or super admin access required" })
	}
}

@Controller()
export class RegistryController {
	constructor(
		private readonly service: RegistryService,
		@Inject(forwardRef(() => getAppointmentsService()))
		private readonly appointments: InstanceType<ReturnType<typeof getAppointmentsService>>,
		private readonly rateLimit: SlidingWindowRateLimitService,
		private readonly enbAccessPayments: EnbAccessPaymentService
	) {}

	private readonly log = new Logger(RegistryController.name)
	/** Per-ENP throttle for best-effort notarial book maintenance so it runs at most once per window. */
	private static readonly MAINTENANCE_THROTTLE_MS = 30_000
	private readonly maintenanceLastRunByEnp = new Map<string, number>()
	private readonly maintenanceInFlight = new Set<string>()

	/**
	 * Runs the best-effort, self-healing maintenance (IEN QuickSign repair, executed-date refresh,
	 * duplicate consolidation) in the background so it never blocks the notarial book read. Primary
	 * notarial-book population still happens on meeting/QuickSign completion and via the awaited
	 * `repopulateLatestEndedMeetingIfMissing`, so throttling this catch-up work is safe. Throttled
	 * and de-duplicated per ENP to avoid stacking expensive external syncs on rapid navigations.
	 */
	private scheduleRegistryMaintenance(enpUserId: string) {
		if (this.maintenanceInFlight.has(enpUserId)) return
		const last = this.maintenanceLastRunByEnp.get(enpUserId) ?? 0
		if (Date.now() - last < RegistryController.MAINTENANCE_THROTTLE_MS) return

		this.maintenanceInFlight.add(enpUserId)
		this.maintenanceLastRunByEnp.set(enpUserId, Date.now())

		void (async () => {
			try {
				await this.appointments.repairCompletedIenQuicksignAppointmentsForEnp(enpUserId)
			} catch (e) {
				this.log.debug(`IEN QuickSign repair skipped: ${e instanceof Error ? e.message : e}`)
			}
			try {
				await this.service.runDeferredRegistryMaintenance(enpUserId)
			} catch (e) {
				this.log.debug(`Registry maintenance skipped: ${e instanceof Error ? e.message : e}`)
			}
		})().finally(() => this.maintenanceInFlight.delete(enpUserId))
	}

	@Implement(v1.registry.list)
	async list(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.list).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			const scenario = getMockScenario(req)
			if (scenario === "empty") return []
			applyCommonScenario(scenario, "Registry Acts")
			try {
				// Cheap and self-guarding (no-op unless the most recent ended meeting lacks an act).
				await this.service.repopulateLatestEndedMeetingIfMissing(enpUserId)
			} catch {
				/* best-effort */
			}
			// Heavy IEN finalize / DocOnChain repair must not block the notarial book read.
			this.scheduleRegistryMaintenance(enpUserId)
			return this.service.findAllForEnp(enpUserId, {
				runMaintenance: false,
				revealQsignPasswords: true,
			})
		})
	}

	/** Register before `get` (`/registry/:id`) so `enb-access-requests` is not treated as an act id. */
	@Implement(v1.registry.stats)
	async stats(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.stats).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			const scenario = getMockScenario(req)
			if (scenario === "empty") {
				const now = new Date()
				return {
					totalActs: 0,
					actsThisMonth: 0,
					pendingScSync: 0,
					currentBookLabel: new Intl.DateTimeFormat("en-US", {
						month: "long",
						year: "numeric",
					}).format(now),
					actsByMonth: buildLastSixMonthsActCounts(now, []),
					scSyncBreakdown: { synced: 0, pending: 0 },
				}
			}
			applyCommonScenario(scenario, "Registry Stats")
			return this.service.getStatsForEnp(enpUserId)
		})
	}

	@Implement(v1.registry.getLedgerSignature)
	async getLedgerSignature(@Session() session: UserSession) {
		return implement(v1.registry.getLedgerSignature).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			return this.service.getLedgerSignature(enpUserId)
		})
	}

	@Implement(v1.registry.exportContext)
	async exportContext(@Session() session: UserSession) {
		return implement(v1.registry.exportContext).handler(async ({ input, context }) => {
			await resolveRegistryEnpUserId(session, context, this.service, actingEnpFromInput(input))
			return { enfAccreditationNo: scNormalizeId(env.SUPREME_COURT_NFN, "NFN-") || null }
		})
	}

	@Implement(v1.registry.listAdminEnpBooks)
	async listAdminEnpBooks(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.listAdminEnpBooks).handler(async ({ context }) => {
			assertEnpBookReader(req, session, context)
			return this.service.listAdminEnpNotarialBooks()
		})
	}

	@Implement(v1.registry.getScpEnbSubmitSchedule)
	async getScpEnbSubmitSchedule(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.getScpEnbSubmitSchedule).handler(async ({ context }) => {
			assertSuperAdmin(req, session, context)
			return this.service.getScpEnbSubmitSchedule()
		})
	}

	@Implement(v1.registry.setScpEnbSubmitSchedule)
	async setScpEnbSubmitSchedule(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.setScpEnbSubmitSchedule).handler(async ({ input, context }) => {
			assertSuperAdmin(req, session, context)
			const actorId = session.user?.id
			if (!actorId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })
			return this.service.setScpEnbSubmitSchedule(input.enabledOn, actorId)
		})
	}

	@Implement(v1.registry.listAdminMonthlyBookSubmissions)
	async listAdminMonthlyBookSubmissions(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.listAdminMonthlyBookSubmissions).handler(
			async ({ input, context }) => {
				assertEnpBookReader(req, session, context)
				return this.service.listAdminMonthlyBookSubmissions(input.bookYearKey)
			}
		)
	}

	@Implement(v1.registry.getAdminEnpBook)
	async getAdminEnpBook(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.getAdminEnpBook).handler(async ({ input, context }) => {
			assertEnpBookReader(req, session, context)
			const book = await this.service.getAdminEnpNotarialBook(input.enpUserId)
			if (!book) throw new ORPCError("NOT_FOUND", { message: "ENP not found" })
			return {
				...book,
				enfAccreditationNo: scNormalizeId(env.SUPREME_COURT_NFN, "NFN-") || null,
			}
		})
	}

	@Implement(v1.registry.saveLedgerSignature)
	@AuditEvent({
		eventType: "registry.ledger_signature_changed",
		targetTable: "enp_profiles",
		targetIdSource: "audit.actingEnpUserId",
		// Presence only (true = a signature is now on file, false = cleared). Never the image.
		payloadFields: [{ key: "signatureOnFile", source: "response.imageData", as: "present" }],
	})
	async saveLedgerSignature(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.saveLedgerSignature).handler(async ({ input, context }) => {
			// The register signature is printed as the ENP's own on every export and on the monthly
			// book sent to the Supreme Court, so only the ENP may change it (secretaries get a 403).
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ enpOnly: true, request: req }
			)
			return this.service.saveLedgerSignature(enpUserId, input.imageData)
		})
	}

	@Implement(v1.registry.listEnbAccessRequests)
	async listEnbAccessRequests(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.listEnbAccessRequests).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			applyCommonScenario(getMockScenario(req), "ENB Access Requests")
			await this.enbAccessPayments.syncPendingOnlinePaymentsForEnp(enpUserId)
			return this.service.listEnbAccessRequests(enpUserId)
		})
	}

	@Implement(v1.registry.get)
	async get(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.get).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.findOneForEnp(enpUserId, input.id)
		})
	}

	@Implement(v1.registry.create)
	@AuditEvent({ eventType: "registry.act_created", targetTable: "registry_acts" })
	async create(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.create).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.create(enpUserId, input)
		})
	}

	@Implement(v1.registry.finalizeSessionDraft)
	@AuditEvent({ eventType: "registry.finalize_session_draft", targetTable: "registry_acts" })
	async finalizeSessionDraft(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.finalizeSessionDraft).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Act")
			return this.service.finalizeSessionDraft(enpUserId, input)
		})
	}

	@Implement(v1.registry.bulkScSync)
	@AuditEvent({
		eventType: "registry.sc_bulk_sync",
		targetTable: "registry_acts",
		// Target = the ENP whose book was synced; the acts are in the payload.
		targetIdParts: [{ label: "enp", source: "audit.actingEnpUserId" }],
		payloadFields: [
			{ key: "actIds", source: "body.actIds", as: "ids" },
			{ key: "actCount", source: "body.actIds", as: "count" },
		],
	})
	async bulkScSync(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.bulkScSync).handler(async ({ input, context }) => {
			const failAll = (message: string) => ({
				submitted: 0,
				failed: input.actIds.length,
				results: input.actIds.map(actId => ({
					actId,
					success: false as const,
					error: message,
				})),
			})

			try {
				const enpUserId = await resolveRegistryEnpUserId(
					session,
					context,
					this.service,
					actingEnpFromInput(input),
					{ write: true, request: req }
				)
				try {
					await this.rateLimit.check(`registry-sc-bulk:${enpUserId}`, {
						limit: env.REGISTRY_SC_SYNC_RATE_LIMIT_MAX,
						windowMs: env.REGISTRY_SC_SYNC_RATE_LIMIT_WINDOW_MS,
						message: "SC sync rate limit exceeded for this notary. Try again later.",
					})
				} catch (e) {
					if (e instanceof ORPCError && e.code === "TOO_MANY_REQUESTS") {
						return failAll(e.message ?? "SC sync rate limit exceeded. Try again later.")
					}
					throw e
				}
				const scenario = getMockScenario(req)
				applyCommonScenario(scenario, "SC Sync")
				if (scenario === "sc_sync_fail") {
					return failAll("SC API unavailable (mock scenario)")
				}
				await applyDelay(scenario)
				return await this.service.bulkScSync(enpUserId, input.actIds)
			} catch (e) {
				if (e instanceof ORPCError) throw e
				const msg = e instanceof Error ? e.message : String(e)
				return failAll(msg.slice(0, 500))
			}
		})
	}

	@Implement(v1.registry.refreshNotarizedDocument)
	@AuditEvent({ eventType: "registry.notarized_document_refreshed", targetTable: "registry_acts" })
	async refreshNotarizedDocument(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.refreshNotarizedDocument).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			const scenario = getMockScenario(req)
			applyCommonScenario(scenario, "Registry Notarized Document")
			return this.service.refreshActNotarizedDocument(enpUserId, input.id)
		})
	}

	@Implement(v1.registry.upgradeStorage)
	@AuditEvent({ eventType: "registry.storage_upgraded", targetTable: "registry_acts" })
	async upgradeStorage(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.upgradeStorage).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Registry Storage Upgrade")
			return runOrpcHandler(() => this.service.upgradeStorage(enpUserId, input.id))
		})
	}

	@Implement(v1.registry.recordIncompleteAct)
	@AuditEvent({ eventType: "registry.incomplete_act_recorded", targetTable: "registry_acts" })
	async recordIncompleteAct(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.recordIncompleteAct).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Registry Act")
			return this.service.recordIncompleteAct(enpUserId, input)
		})
	}

	@Implement(v1.registry.voidAct)
	@AuditEvent({ eventType: "registry.act_voided", targetTable: "registry_acts" })
	async voidAct(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.voidAct).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Registry Act")
			return runOrpcHandler(() => this.service.voidAct(enpUserId, input.id, input.reason))
		})
	}

	@Implement(v1.registry.createEnbAccessRequest)
	@AuditEvent({
		eventType: "registry.enb_access_request_created",
		targetTable: "enb_access_requests",
	})
	async createEnbAccessRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.createEnbAccessRequest).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "ENB Access Request")
			return this.service.createEnbAccessRequest(enpUserId, input)
		})
	}

	@Implement(v1.registry.decideEnbAccessRequest)
	@AuditEvent({
		eventType: "registry.enb_access_request_decided",
		targetTable: "enb_access_requests",
	})
	async decideEnbAccessRequest(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.decideEnbAccessRequest).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "ENB Access Request")
			return runOrpcHandler(() => this.service.decideEnbAccessRequest(enpUserId, input))
		})
	}

	@Implement(v1.registry.sendCtcQuote)
	@AuditEvent({
		eventType: "registry.ctc_quote_sent",
		targetTable: "enb_access_requests",
	})
	async sendCtcQuote(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.sendCtcQuote).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "CTC Quote")
			return runOrpcHandler(() => this.service.sendCtcQuote(enpUserId, input))
		})
	}

	@Implement(v1.registry.getProtestProceedings)
	async getProtestProceedings(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.getProtestProceedings).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input)
			)
			applyCommonScenario(getMockScenario(req), "Protest Proceedings")
			return this.service.getProtestProceedings(enpUserId, input.id)
		})
	}

	@Implement(v1.registry.upsertProtestProceedings)
	@AuditEvent({
		eventType: "registry.protest_proceedings_saved",
		targetTable: "registry_protest_proceedings",
	})
	async upsertProtestProceedings(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.upsertProtestProceedings).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Protest Proceedings")
			return this.service.upsertProtestProceedings(enpUserId, input)
		})
	}

	@Implement(v1.registry.emailMonthlyNotarialBook)
	@AuditEvent({
		eventType: "registry.monthly_book_emailed",
		targetTable: "registry_acts",
		targetIdParts: [
			{ label: "enp", source: "audit.actingEnpUserId" },
			{ label: "book", source: "body.bookYearKey" },
		],
		payloadFields: [{ key: "bookYearKey", source: "body.bookYearKey" }],
	})
	async emailMonthlyNotarialBook(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.emailMonthlyNotarialBook).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Monthly Notarial Book Email")
			return this.service.emailMonthlyNotarialBook(enpUserId, input)
		})
	}

	@Implement(v1.registry.submitMonthlyNotarialBook)
	@AuditEvent({
		eventType: "registry.monthly_book_submit_requested",
		targetTable: "registry_acts",
		targetIdParts: [
			{ label: "enp", source: "audit.actingEnpUserId" },
			{ label: "book", source: "body.bookYearKey" },
		],
		payloadFields: [
			{ key: "bookYearKey", source: "body.bookYearKey" },
			{ key: "destination", source: "body.destination" },
		],
	})
	async submitMonthlyNotarialBook(@Req() req: Request, @Session() session: UserSession) {
		return implement(v1.registry.submitMonthlyNotarialBook).handler(async ({ input, context }) => {
			const enpUserId = await resolveRegistryEnpUserId(
				session,
				context,
				this.service,
				actingEnpFromInput(input),
				{ write: true, request: req }
			)
			applyCommonScenario(getMockScenario(req), "Monthly Notarial Book Submit")
			return this.service.submitMonthlyNotarialBook(enpUserId, input)
		})
	}
}
