import { Injectable, Logger } from "@nestjs/common"
import { Cron } from "@nestjs/schedule"
import { createHash, randomBytes } from "node:crypto"
import { ORPCError } from "@orpc/server"
import { and, eq, gt, inArray, isNull, sql } from "drizzle-orm"
import { google, type calendar_v3 } from "googleapis"

import type { GoogleCalendarAvailabilityInput } from "@repo/contracts"
import {
	appointments,
	enpProfiles,
	googleCalendarConnections,
	googleCalendarEventLinks,
	googleCalendarJobs,
	googleCalendarOAuthStates,
	subOrgs,
	users,
} from "@repo/db/schema"

import { db } from "@/common/database/database.client"
import { decryptEnvelopeString, encryptEnvelopeString } from "@/common/security/envelope-encryption"
import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { env, publicAppUrl } from "@/config/env.config"
import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import { buildGoogleCalendarEvent, googleCalendarEventId } from "./google-calendar-event"
import {
	isEnpCalendarSyncCandidate,
	mapClaimedGoogleCalendarJob,
	shouldSyncAppointmentCalendarEvent,
} from "./google-calendar-queue"
import {
	isLoopbackRedirectUri,
	resolveGoogleCalendarRedirectUri,
} from "./google-calendar-redirect-uri"
import { classifyGoogleCalendarError, retryDelayMs } from "./google-calendar-retry"

const CALENDAR_SCOPES = [
	"openid",
	"email",
	"profile",
	"https://www.googleapis.com/auth/calendar.events.owned",
	"https://www.googleapis.com/auth/calendar.freebusy",
] as const
const OAUTH_STATE_TTL_MS = 10 * 60_000
const MAX_JOB_ATTEMPTS = 6
const MAX_JOBS_PER_TICK = 20
const PRIMARY_CALENDAR_ID = "primary"

type CalendarConnection = typeof googleCalendarConnections.$inferSelect
type SyncJob = ReturnType<typeof mapClaimedGoogleCalendarJob>

function errorMessage(error: unknown): string {
	return (error instanceof Error ? error.message : String(error)).slice(0, 1_000)
}

function asDate(value: Date | string): Date {
	return value instanceof Date ? value : new Date(value)
}

function redirectUri(): string {
	return resolveGoogleCalendarRedirectUri({
		override: env.GOOGLE_CALENDAR_REDIRECT_URI,
		publicAppUrl: publicAppUrl(),
	})
}

function safeReturnPath(value: string | undefined): string {
	if (!value || !value.startsWith("/") || value.startsWith("//")) return "/settings"
	return value.slice(0, 500)
}

function connectionResponse(connection: CalendarConnection | null) {
	if (!connection) {
		return {
			status: "not_connected" as const,
			googleEmail: null,
			selectedCalendarId: null,
			selectedCalendarName: null,
			selectedCalendarTimeZone: null,
			lastValidatedAt: null,
			lastError: null,
		}
	}
	return {
		status: connection.status,
		googleEmail: connection.googleEmail,
		selectedCalendarId: PRIMARY_CALENDAR_ID,
		selectedCalendarName: "Primary calendar",
		selectedCalendarTimeZone: connection.selectedCalendarTimeZone,
		lastValidatedAt: connection.lastValidatedAt?.toISOString() ?? null,
		lastError: connection.lastError,
	}
}

@Injectable()
export class GoogleCalendarService {
	private readonly logger = new Logger(GoogleCalendarService.name)

	private oauthClient(): calendar_v3.Options["auth"] {
		if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
			throw new ORPCError("PRECONDITION_FAILED", {
				message: "Google Calendar integration is not configured",
			})
		}
		return new google.auth.OAuth2(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET, redirectUri())
	}

	/**
	 * Log the redirect URI we are about to hand Google.
	 *
	 * Google refuses a mismatch at the consent screen, so no callback and no server-side error
	 * ever fires — this line is the only record of the exact string that needs registering.
	 */
	private logRedirectUri(): void {
		const uri = redirectUri()
		const source = env.GOOGLE_CALENDAR_REDIRECT_URI?.trim()
			? "GOOGLE_CALENDAR_REDIRECT_URI"
			: "derived from publicAppUrl()"
		this.logger.log(`Google Calendar OAuth redirect_uri=${uri} (${source})`)
		if (env.NODE_ENV === "production" && isLoopbackRedirectUri(uri)) {
			this.logger.error(
				`Google Calendar OAuth redirect_uri resolved to ${uri} in production — PUBLIC_APP_URL / ` +
					"BETTER_AUTH_URL are unset in this container. Every connect attempt will fail with " +
					"redirect_uri_mismatch until GOOGLE_CALENDAR_REDIRECT_URI is set."
			)
		}
	}

	private calendarClient(connection: CalendarConnection) {
		const auth = this.oauthClient() as InstanceType<typeof google.auth.OAuth2>
		auth.setCredentials({
			refresh_token: decryptEnvelopeString(
				connection.refreshTokenEncrypted,
				env.DATA_ENCRYPTION_KEY
			),
		})
		return { auth, calendar: google.calendar({ version: "v3", auth }) }
	}

	private async connectionForUser(userId: string): Promise<CalendarConnection | null> {
		const [connection] = await db
			.select()
			.from(googleCalendarConnections)
			.where(eq(googleCalendarConnections.userId, userId))
			.limit(1)
		return connection ?? null
	}

	private async targetUserId(ctx: QlegalSessionContext, requested?: string): Promise<string> {
		const target = requested?.trim() || ctx.userId
		if (target === ctx.userId) return target
		if (ctx.role !== "secretary" || !(await secretaryCanActForEnp(ctx.userId, target))) {
			throw new ORPCError("FORBIDDEN", { message: "You cannot access this user's calendar" })
		}
		return target
	}

	async getStatus(userId: string) {
		return connectionResponse(await this.connectionForUser(userId))
	}

	async beginAuthorization(userId: string, returnPath?: string): Promise<string> {
		const rawState = randomBytes(32).toString("base64url")
		await db.insert(googleCalendarOAuthStates).values({
			stateHash: createHash("sha256").update(rawState).digest("hex"),
			userId,
			returnPath: safeReturnPath(returnPath),
			expiresAt: new Date(Date.now() + OAUTH_STATE_TTL_MS),
		})
		const auth = this.oauthClient() as InstanceType<typeof google.auth.OAuth2>
		this.logRedirectUri()
		return auth.generateAuthUrl({
			access_type: "offline",
			include_granted_scopes: true,
			prompt: "consent",
			scope: [...CALENDAR_SCOPES],
			state: rawState,
		})
	}

	async completeAuthorization(state: string, code: string): Promise<string> {
		const stateHash = createHash("sha256").update(state).digest("hex")
		const now = new Date()
		const stateRows = await db
			.update(googleCalendarOAuthStates)
			.set({ consumedAt: now })
			.where(
				and(
					eq(googleCalendarOAuthStates.stateHash, stateHash),
					isNull(googleCalendarOAuthStates.consumedAt),
					gt(googleCalendarOAuthStates.expiresAt, now)
				)
			)
			.returning()
		const oauthState = stateRows[0]
		if (!oauthState)
			throw new ORPCError("BAD_REQUEST", { message: "Invalid or expired Google OAuth state" })

		try {
			const auth = this.oauthClient() as InstanceType<typeof google.auth.OAuth2>
			const { tokens } = await auth.getToken(code)
			if (!tokens.refresh_token) {
				throw new ORPCError("BAD_REQUEST", {
					message: "Google did not return a refresh token; please grant access again",
				})
			}
			auth.setCredentials(tokens)
			const profile = await google.oauth2({ version: "v2", auth }).userinfo.get()
			await db
				.insert(googleCalendarConnections)
				.values({
					userId: oauthState.userId,
					googleAccountId: profile.data.id ?? null,
					googleEmail: profile.data.email ?? null,
					refreshTokenEncrypted: encryptEnvelopeString(
						tokens.refresh_token,
						env.DATA_ENCRYPTION_KEY
					),
					scopes: tokens.scope?.split(" ").filter(Boolean) ?? [...CALENDAR_SCOPES],
					selectedCalendarId: PRIMARY_CALENDAR_ID,
					selectedCalendarName: "Primary calendar",
					status: "connected",
					lastValidatedAt: now,
					lastError: null,
					updatedAt: now,
				})
				.onConflictDoUpdate({
					target: googleCalendarConnections.userId,
					set: {
						googleAccountId: profile.data.id ?? null,
						googleEmail: profile.data.email ?? null,
						refreshTokenEncrypted: encryptEnvelopeString(
							tokens.refresh_token,
							env.DATA_ENCRYPTION_KEY
						),
						scopes: tokens.scope?.split(" ").filter(Boolean) ?? [...CALENDAR_SCOPES],
						selectedCalendarId: PRIMARY_CALENDAR_ID,
						selectedCalendarName: "Primary calendar",
						status: "connected",
						lastValidatedAt: now,
						lastError: null,
						updatedAt: now,
					},
				})
			return `${publicAppUrl()}${oauthState.returnPath}?googleCalendar=connected`
		} catch (error) {
			this.logger.warn(`Google Calendar OAuth failed: ${errorMessage(error)}`)
			return `${publicAppUrl()}${oauthState.returnPath}?googleCalendar=error`
		}
	}

	async listCalendars(userId: string) {
		const connection = await this.connectionForUser(userId)
		if (!connection)
			throw new ORPCError("PRECONDITION_FAILED", { message: "Connect Google Calendar first" })
		return [
			{
				id: PRIMARY_CALENDAR_ID,
				name: "Primary calendar",
				description: null,
				timeZone: connection.selectedCalendarTimeZone ?? null,
				primary: true,
			},
		]
	}

	async selectCalendar(userId: string, _calendarId: string) {
		const connection = await this.connectionForUser(userId)
		if (!connection)
			throw new ORPCError("PRECONDITION_FAILED", { message: "Connect Google Calendar first" })
		const [updated] = await db
			.update(googleCalendarConnections)
			.set({
				selectedCalendarId: PRIMARY_CALENDAR_ID,
				selectedCalendarName: "Primary calendar",
				status: "connected",
				lastValidatedAt: new Date(),
				lastError: null,
				updatedAt: new Date(),
			})
			.where(eq(googleCalendarConnections.id, connection.id))
			.returning()
		return connectionResponse(updated ?? connection)
	}

	async disconnect(userId: string) {
		const connection = await this.connectionForUser(userId)
		if (connection) {
			await db
				.delete(googleCalendarConnections)
				.where(eq(googleCalendarConnections.id, connection.id))
		}
		return connectionResponse(null)
	}

	async availability(ctx: QlegalSessionContext, input: GoogleCalendarAvailabilityInput) {
		const targetUserId = await this.targetUserId(ctx, input.targetUserId)
		const connection = await this.connectionForUser(targetUserId)
		if (!connection) {
			throw new ORPCError("PRECONDITION_FAILED", { message: "Connect Google Calendar first" })
		}
		const calendarId = PRIMARY_CALENDAR_ID
		try {
			const { calendar } = this.calendarClient(connection)
			const response = await calendar.freebusy.query({
				requestBody: {
					timeMin: input.start,
					timeMax: input.end,
					items: [{ id: calendarId }],
				},
			})
			const busy = response.data.calendars?.[calendarId]?.busy ?? []
			return {
				calendarId,
				busy: busy
					.filter((period): period is { start: string; end: string } =>
						Boolean(period.start && period.end)
					)
					.map(period => ({ start: period.start, end: period.end })),
			}
		} catch (error) {
			await this.recordConnectionError(connection.id, error)
			throw new ORPCError("BAD_REQUEST", {
				message: "Unable to check Google Calendar availability",
			})
		}
	}

	/**
	 * Free/busy for an ENP without secretary/session context.
	 * Callers must enforce firm-scope / auth before invoking.
	 * Returns empty busy when calendar is not connected.
	 */
	async getBusyPeriodsForUser(
		userId: string,
		startIso: string,
		endIso: string
	): Promise<{ timeZone: string; busy: { start: string; end: string }[] }> {
		const connection = await this.connectionForUser(userId)
		const timeZone = this.resolveBusyTimeZone(connection?.selectedCalendarTimeZone)
		if (!connection || connection.status !== "connected") {
			return { timeZone, busy: [] }
		}
		const calendarId = PRIMARY_CALENDAR_ID
		try {
			const { calendar } = this.calendarClient(connection)
			const response = await calendar.freebusy.query({
				requestBody: {
					timeMin: startIso,
					timeMax: endIso,
					items: [{ id: calendarId }],
				},
			})
			const busy = response.data.calendars?.[calendarId]?.busy ?? []
			return {
				timeZone,
				busy: busy
					.filter((period): period is { start: string; end: string } =>
						Boolean(period.start && period.end)
					)
					.map(period => ({ start: period.start, end: period.end })),
			}
		} catch (error) {
			try {
				await this.recordConnectionError(connection.id, error)
			} catch (recordError) {
				this.logger.warn(
					`Failed to record Google Calendar error for ${connection.id}: ${errorMessage(recordError)}`
				)
			}
			return { timeZone, busy: [] }
		}
	}

	/**
	 * Validate ENP-proposed appointment slots against the connected account's primary calendar.
	 * Calendar sync is optional, so unconnected or reauthorization-required accounts
	 * do not block the QLegal scheduling flow.
	 */
	async assertSlotsAvailable(
		userId: string,
		slots: string[],
		durationMinutes: number
	): Promise<void> {
		if (slots.length === 0) return

		const connection = await this.connectionForUser(userId)
		if (!connection || connection.status !== "connected") return
		const calendarId = PRIMARY_CALENDAR_ID

		const starts = slots.map(slot => new Date(slot))
		if (starts.some(start => Number.isNaN(start.getTime()))) return

		const durationMs = Math.max(1, durationMinutes) * 60_000
		const timeMin = new Date(Math.min(...starts.map(start => start.getTime())))
		const timeMax = new Date(Math.max(...starts.map(start => start.getTime())) + durationMs)

		try {
			const { calendar } = this.calendarClient(connection)
			const response = await calendar.freebusy.query({
				requestBody: {
					timeMin: timeMin.toISOString(),
					timeMax: timeMax.toISOString(),
					items: [{ id: calendarId }],
				},
			})
			const busy = response.data.calendars?.[calendarId]?.busy ?? []
			const conflict = starts.some(start => {
				const end = new Date(start.getTime() + durationMs)
				return busy.some(period => {
					if (!period.start || !period.end) return false
					return start < new Date(period.end) && end > new Date(period.start)
				})
			})

			if (conflict) {
				throw new ORPCError("CONFLICT", {
					message: "One or more offered times conflict with the ENP's Google Calendar",
				})
			}
		} catch (error) {
			if (error instanceof ORPCError) throw error
			await this.recordConnectionError(connection.id, error)
			throw new ORPCError("BAD_REQUEST", {
				message: "Unable to verify Google Calendar availability",
			})
		}
	}

	async enqueueAppointmentSync(appointmentId: string, operation: "upsert" | "delete") {
		const [appointment] = await db
			.select({ id: appointments.id, updatedAt: appointments.updatedAt })
			.from(appointments)
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!appointment) return
		await db
			.insert(googleCalendarJobs)
			.values({
				appointmentId,
				operation,
				idempotencyKey: `${operation}:${appointmentId}:${asDate(appointment.updatedAt).getTime()}`,
			})
			.onConflictDoNothing({ target: googleCalendarJobs.idempotencyKey })
	}

	/** Queue appointments owned by an ENP with either a personal or firm workspace. */
	async enqueueEnpAppointmentSync(
		appointmentId: string,
		operation: "upsert" | "delete" = "upsert"
	): Promise<void> {
		const [appointment] = await db
			.select({ id: appointments.id, subOrgKind: subOrgs.kind })
			.from(appointments)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.where(eq(appointments.id, appointmentId))
			.limit(1)
		if (!appointment || !["personal", "firm"].includes(appointment.subOrgKind)) return
		await this.enqueueAppointmentSync(appointmentId, operation)
	}

	/** @deprecated Use enqueueEnpAppointmentSync. */
	async enqueueIndependentEnpAppointmentSync(
		appointmentId: string,
		operation: "upsert" | "delete" = "upsert"
	): Promise<void> {
		return this.enqueueEnpAppointmentSync(appointmentId, operation)
	}

	/** Reconciles appointment changes even when a lifecycle path is added elsewhere later. */
	@Cron("*/30 * * * * *")
	async reconcileAppointments(): Promise<void> {
		const rows = await db
			.select({
				id: appointments.id,
				status: appointments.status,
				updatedAt: appointments.updatedAt,
				lastSyncedAt: googleCalendarEventLinks.lastSyncedAt,
				subOrgKind: subOrgs.kind,
				connectionStatus: googleCalendarConnections.status,
			})
			.from(appointments)
			.innerJoin(enpProfiles, eq(enpProfiles.userId, appointments.enpUserId))
			.innerJoin(subOrgs, eq(subOrgs.id, enpProfiles.subOrgId))
			.leftJoin(
				googleCalendarConnections,
				eq(googleCalendarConnections.userId, appointments.enpUserId)
			)
			.leftJoin(
				googleCalendarEventLinks,
				eq(googleCalendarEventLinks.appointmentId, appointments.id)
			)
			.where(inArray(appointments.status, ["confirmed", "in_session", "cancelled"]))
			.limit(500)
		for (const row of rows) {
			if (
				!isEnpCalendarSyncCandidate({
					subOrgKind: row.subOrgKind,
					connectionStatus: row.connectionStatus,
				})
			) {
				continue
			}
			if (!row.lastSyncedAt || asDate(row.lastSyncedAt) < asDate(row.updatedAt)) {
				await this.enqueueAppointmentSync(row.id, row.status === "cancelled" ? "delete" : "upsert")
			}
		}
		await this.processNextJobs()
	}

	private async claimNextJob(): Promise<SyncJob | null> {
		const result = await db.execute(sql`
			WITH candidate AS (
				SELECT job.id FROM google_calendar_jobs AS job
				INNER JOIN appointments AS appointment ON appointment.id = job.appointment_id
				INNER JOIN enp_profiles AS enp ON enp.user_id = appointment.enp_user_id
				INNER JOIN sub_orgs AS workspace ON workspace.id = enp.sub_org_id
				INNER JOIN google_calendar_connections AS connection
					ON connection.user_id = appointment.enp_user_id
				WHERE workspace.kind IN ('personal', 'firm')
					AND connection.status = 'connected'
					AND ((job.status IN ('queued', 'retry') AND job.available_at <= NOW())
						OR (job.status = 'processing' AND job.locked_at < NOW() - INTERVAL '15 minutes'))
				ORDER BY job.available_at ASC, job.id ASC
				FOR UPDATE SKIP LOCKED LIMIT 1
			)
			UPDATE google_calendar_jobs AS job
			SET status = 'processing', attempts = job.attempts + 1, locked_at = NOW(), updated_at = NOW()
			FROM candidate WHERE job.id = candidate.id
			RETURNING job.*
		`)
		const row = (result as unknown as { rows: Parameters<typeof mapClaimedGoogleCalendarJob>[0][] })
			.rows[0]
		return row ? mapClaimedGoogleCalendarJob(row) : null
	}

	private async processNextJobs(): Promise<void> {
		for (let index = 0; index < MAX_JOBS_PER_TICK; index += 1) {
			const job = await this.claimNextJob()
			if (!job) return
			try {
				await this.processJob(job)
				await db
					.update(googleCalendarJobs)
					.set({ status: "complete", completedAt: new Date(), updatedAt: new Date() })
					.where(eq(googleCalendarJobs.id, job.id))
			} catch (error) {
				const classification = classifyGoogleCalendarError(error)
				const message = errorMessage(error)
				if (classification === "reauthorize") {
					const [appointment] = await db
						.select({ enpUserId: appointments.enpUserId })
						.from(appointments)
						.where(eq(appointments.id, job.appointmentId))
						.limit(1)
					if (appointment) {
						await db
							.update(googleCalendarConnections)
							.set({ status: "reauthorize_required", lastError: message, updatedAt: new Date() })
							.where(eq(googleCalendarConnections.userId, appointment.enpUserId))
					}
				}
				const retry = classification === "retry" && job.attempts < MAX_JOB_ATTEMPTS
				await db
					.update(googleCalendarJobs)
					.set({
						status: retry ? "retry" : "failed",
						availableAt: new Date(Date.now() + retryDelayMs(job.attempts)),
						lastError: message,
						updatedAt: new Date(),
					})
					.where(eq(googleCalendarJobs.id, job.id))
				this.logger.warn(
					`Google Calendar job ${job.id} ${retry ? "will retry" : "failed"}: ${message}`
				)
			}
		}
	}

	private async processJob(job: SyncJob): Promise<void> {
		const [appointment] = await db
			.select()
			.from(appointments)
			.where(eq(appointments.id, job.appointmentId))
			.limit(1)
		if (!appointment) return
		const link = (
			await db
				.select()
				.from(googleCalendarEventLinks)
				.where(eq(googleCalendarEventLinks.appointmentId, appointment.id))
				.limit(1)
		)[0]
		const childMeetings =
			job.operation === "upsert"
				? await db
						.select({ id: appointments.id })
						.from(appointments)
						.where(eq(appointments.parentAppointmentId, appointment.id))
						.limit(1)
				: []
		if (
			job.operation === "delete" ||
			!shouldSyncAppointmentCalendarEvent({ hasChildMeetings: childMeetings.length > 0 })
		) {
			await this.deleteLinkedCalendarEvent(link)
			return
		}

		const [client] = await db
			.select({ email: users.email })
			.from(users)
			.where(eq(users.id, appointment.clientUserId))
			.limit(1)

		const connection = await this.connectionForUser(appointment.enpUserId)
		if (!connection || connection.status !== "connected") return
		const calendarId = PRIMARY_CALENDAR_ID
		const event = buildGoogleCalendarEvent({
			appointmentId: appointment.id,
			appointmentPurpose: appointment.appointmentPurpose,
			sessionMode: appointment.sessionMode,
			title: appointment.title,
			description: appointment.description,
			appointmentUrl: `${publicAppUrl()}/appointments/${encodeURIComponent(appointment.id)}`,
			location: appointment.location,
			meetingUrl: appointment.meetingUrl,
			scheduledAt: asDate(appointment.scheduledAt),
			durationMinutes: appointment.durationMinutes,
			calendarTimeZone: connection.selectedCalendarTimeZone || "UTC",
			clientEmail: client?.email,
		})
		const eventId = googleCalendarEventId(appointment.id)
		const api = this.calendarClient(connection).calendar
		if (link && (link.connectionId !== connection.id || link.calendarId !== calendarId)) {
			const oldConnection = await this.connectionForId(link.connectionId)
			if (oldConnection) {
				try {
					await this.calendarClient(oldConnection).calendar.events.delete({
						calendarId: link.calendarId,
						eventId: link.eventId,
						sendUpdates: "all",
					})
				} catch (error) {
					if (this.statusCode(error) !== 404) throw error
				}
			}
		}
		let saved: calendar_v3.Schema$Event
		try {
			const response = await api.events.update({
				calendarId,
				eventId,
				sendUpdates: "all",
				requestBody: event,
			})
			saved = response.data
		} catch (error) {
			if (this.statusCode(error) !== 404) throw error
			const response = await api.events.insert({
				calendarId,
				sendUpdates: "all",
				requestBody: { ...event, id: eventId },
			})
			saved = response.data
		}
		await db
			.insert(googleCalendarEventLinks)
			.values({
				appointmentId: appointment.id,
				connectionId: connection.id,
				calendarId,
				eventId: saved.id ?? eventId,
				eventEtag: saved.etag ?? null,
				status: "active",
				lastSyncedAt: new Date(),
				lastError: null,
			})
			.onConflictDoUpdate({
				target: googleCalendarEventLinks.appointmentId,
				set: {
					connectionId: connection.id,
					calendarId,
					eventId: saved.id ?? eventId,
					eventEtag: saved.etag ?? null,
					status: "active",
					lastSyncedAt: new Date(),
					lastError: null,
					updatedAt: new Date(),
				},
			})
	}

	private statusCode(error: unknown): number | undefined {
		const candidate = error as { code?: number; response?: { status?: number } }
		return candidate.code ?? candidate.response?.status
	}

	private resolveBusyTimeZone(timeZone?: string | null): string {
		const candidate = timeZone?.trim() || "Asia/Manila"
		try {
			new Intl.DateTimeFormat("en-US", { timeZone: candidate }).format(0)
			return candidate
		} catch {
			return "Asia/Manila"
		}
	}

	private async recordConnectionError(connectionId: string, error: unknown): Promise<void> {
		const message = errorMessage(error)
		await db
			.update(googleCalendarConnections)
			.set({
				status: this.statusCode(error) === 401 ? "reauthorize_required" : "connected",
				lastError: message,
				updatedAt: new Date(),
			})
			.where(eq(googleCalendarConnections.id, connectionId))
	}

	private async connectionForId(connectionId: string): Promise<CalendarConnection | null> {
		const [connection] = await db
			.select()
			.from(googleCalendarConnections)
			.where(eq(googleCalendarConnections.id, connectionId))
			.limit(1)
		return connection ?? null
	}

	private async deleteLinkedCalendarEvent(
		link: typeof googleCalendarEventLinks.$inferSelect | undefined
	): Promise<void> {
		if (!link) return
		const connection = await this.connectionForId(link.connectionId)
		if (connection) {
			try {
				await this.calendarClient(connection).calendar.events.delete({
					calendarId: link.calendarId,
					eventId: link.eventId,
					sendUpdates: "all",
				})
			} catch (error) {
				if (this.statusCode(error) !== 404) throw error
			}
		}
		await db
			.update(googleCalendarEventLinks)
			.set({
				status: "deleted",
				lastSyncedAt: new Date(),
				lastError: null,
				updatedAt: new Date(),
			})
			.where(eq(googleCalendarEventLinks.id, link.id))
	}
}
