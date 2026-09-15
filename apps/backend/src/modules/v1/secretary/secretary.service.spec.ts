import { PARAMTYPES_METADATA } from "@nestjs/common/constants"
import { Test } from "@nestjs/testing"

import {
	appointmentDocuments,
	appointmentReassignmentProposals,
	appointments,
	clientTokenLedger,
	documentReviewRequestFiles,
	documentReviewRequests,
	enbAccessRequests,
	quicksignProjects,
	registryActs,
	secretarySubOrgMemberships,
	users,
} from "@repo/db/schema"

jest.mock("@/common/database/database.client", () => ({
	db: {},
}))

jest.mock("../document-review-requests/document-review-requests.service", () => ({
	DocumentReviewRequestsService: class DocumentReviewRequestsService {},
}))

const { SecretaryService } = require("./secretary.service") as typeof import("./secretary.service")
const { EventsService } =
	require("../events/events.service") as typeof import("../events/events.service")
const { DocumentReviewRequestsService } =
	require("../document-review-requests/document-review-requests.service") as typeof import("../document-review-requests/document-review-requests.service")

describe("SecretaryService", () => {
	it("can be created by Nest without a database provider override", async () => {
		const moduleRef = await Test.createTestingModule({
			providers: [
				SecretaryService,
				{
					provide: EventsService,
					useValue: { emitToUser: jest.fn() },
				},
				{
					provide: DocumentReviewRequestsService,
					useValue: { createOnBehalfOfClient: jest.fn() },
				},
			],
		}).compile()

		expect(moduleRef.get(SecretaryService)).toBeInstanceOf(SecretaryService)
	})

	it("does not expose its database test override as a Nest constructor dependency", () => {
		expect(Reflect.getMetadata(PARAMTYPES_METADATA, SecretaryService) ?? []).toEqual([
			EventsService,
			DocumentReviewRequestsService,
		])
	})

	it("returns empty assigned ENPs and zero overview metrics when the secretary has no sub-org memberships", async () => {
		const service = createService(createMemoryDb({ assignedEnps: [], appointments: [] }))

		await expect(service.listAssignedEnps("sec-1")).resolves.toEqual([])
		await expect(service.getOverview("sec-1", {})).resolves.toEqual({
			selectedDate: expect.any(String),
			dateLabels: {
				appointments: "Scheduled on selected date",
				documentReviews: "Created on selected date",
				enbAccessRequests: "Requested on selected date",
				registryActs: "Executed on selected date",
			},
			assignedEnps: [],
			metrics: {
				appointments: 0,
				documentReviews: 0,
				quicksignProjects: 0,
				enbAccessRequests: 0,
				registryActs: 0,
				pendingScSyncs: 0,
			},
			currentAppointments: [],
			upcomingAppointments: [],
			actionQueue: {
				needsQuote: 0,
				quoteSent: 0,
				needsReassignment: 0,
				awaitingClientReassignment: 0,
				pendingEnbAccess: 0,
				pendingScSyncs: 0,
			},
			enpWorkload: [],
		})
	})

	it("lists every active ENP in the secretary's sub-org memberships", async () => {
		const service = createService(createMemoryDb())

		await expect(service.listAssignedEnps("sec-1")).resolves.toEqual([
			{
				id: "enp-1",
				name: "ENP One",
				email: "enp1@example.com",
				assignmentId: "membership-1",
				assignedAt: "2026-08-18T00:00:00.000Z",
			},
			{
				id: "enp-2",
				name: "ENP Two",
				email: "enp2@example.com",
				assignmentId: "membership-2",
				assignedAt: "2026-08-18T01:00:00.000Z",
			},
		])
	})

	it("lists secretary data for ENPs in the secretary's sub-org memberships", async () => {
		const service = createService(createMemoryDb())

		const appointments = await service.listAppointments("sec-1", { limit: 20, offset: 0 })

		expect(appointments.items).toEqual([
			{
				id: "appt-visible",
				enpUserId: "enp-1",
				enpName: "ENP One",
				clientUserId: "client-1",
				title: "Visible appointment",
				status: "confirmed",
				scheduledAt: "2026-08-20T02:00:00.000Z",
				durationMinutes: 45,
				sessionMode: "remote",
				notarizationType: "jurat",
				files: [],
				createdAt: "2026-08-18T01:00:00.000Z",
			},
		])
		expect(appointments.total).toBe(1)
	})

	it("filters requested ENP only after applying secretary sub-org scope", async () => {
		const service = createService(createMemoryDb())

		await expect(service.listAssignedEnps("sec-1", "enp-1")).resolves.toEqual([
			{
				id: "enp-1",
				name: "ENP One",
				email: "enp1@example.com",
				assignmentId: "membership-1",
				assignedAt: "2026-08-18T00:00:00.000Z",
			},
		])
	})

	it("returns an empty list when requested ENP is outside the secretary sub-org", async () => {
		const service = createService(createMemoryDb())

		await expect(service.listAssignedEnps("sec-1", "enp-outside-sub-org")).resolves.toEqual([])
	})

	it("returns empty data when an enpUserId filter is outside the secretary sub-org", async () => {
		const service = createService(createMemoryDb())

		await expect(
			service.listAppointments("sec-1", { enpUserId: "enp-outside-sub-org", limit: 20, offset: 0 })
		).resolves.toEqual({
			items: [],
			total: 0,
			limit: 20,
			offset: 0,
		})
		await expect(
			service.getOverview("sec-1", { enpUserId: "enp-outside-sub-org" })
		).resolves.toEqual({
			selectedDate: expect.any(String),
			dateLabels: {
				appointments: "Scheduled on selected date",
				documentReviews: "Created on selected date",
				enbAccessRequests: "Requested on selected date",
				registryActs: "Executed on selected date",
			},
			assignedEnps: [],
			metrics: {
				appointments: 0,
				documentReviews: 0,
				quicksignProjects: 0,
				enbAccessRequests: 0,
				registryActs: 0,
				pendingScSyncs: 0,
			},
			currentAppointments: [],
			upcomingAppointments: [],
			actionQueue: {
				needsQuote: 0,
				quoteSent: 0,
				needsReassignment: 0,
				awaitingClientReassignment: 0,
				pendingEnbAccess: 0,
				pendingScSyncs: 0,
			},
			enpWorkload: [],
		})
	})

	it("returns current and upcoming appointments for the selected date", async () => {
		const service = createService(createOverviewDb())

		const overview = await service.getOverview("sec-1", {
			from: "2026-08-20",
			to: "2026-08-20",
		})

		expect(overview.selectedDate).toBe("2026-08-20")
		expect(overview.currentAppointments.map(row => row.id)).toEqual(["appt-in-session"])
		expect(overview.upcomingAppointments.map(row => row.id)).toEqual([
			"appt-visible",
			"appt-later-visible",
		])
		expect(overview.dateLabels.appointments).toBe("Scheduled on selected date")
	})

	it("returns secretary action queue counts for the selected scope", async () => {
		const service = createService(createOverviewDb())

		const overview = await service.getOverview("sec-1", {
			from: "2026-08-20",
			to: "2026-08-20",
		})

		expect(overview.actionQueue).toMatchObject({
			needsQuote: 1,
			quoteSent: 0,
			needsReassignment: 1,
			awaitingClientReassignment: 1,
			pendingEnbAccess: 1,
			pendingScSyncs: 1,
		})
		expect(overview.enpWorkload).toEqual([
			{
				enpUserId: "enp-1",
				enpName: "ENP One",
				appointments: 2,
				inSession: 1,
				documentReviews: 1,
				needsReassignment: 1,
			},
			{
				enpUserId: "enp-2",
				enpName: "ENP Two",
				appointments: 1,
				inSession: 0,
				documentReviews: 0,
				needsReassignment: 1,
			},
		])
	})

	it("does not cap selected-date reassignment counts at the overview page size", async () => {
		const service = createService(
			createMemoryDb({
				appointments: [
					...Array.from({ length: 110 }, (_, index) => ({
						id: `appt-cancelled-needs-reassignment-${index}`,
						enpUserId: "enp-1",
						clientUserId: `client-${index}`,
						title: `Needs reassignment ${index}`,
						status: "cancelled",
						scheduledAt: new Date("2026-08-20T03:00:00.000Z"),
						durationMinutes: 45,
						sessionMode: "remote",
						notarizationType: "jurat",
						cancelledBy: "enp",
						cancelReasonCode: null,
						declineReason: "Unavailable",
						quoteSentAt: null,
						bookingPaymentMethod: "online",
						createdAt: new Date("2026-08-18T04:00:00.000Z"),
						updatedAt: new Date(`2026-08-18T04:${String(index % 60).padStart(2, "0")}:00.000Z`),
					})),
					...Array.from({ length: 105 }, (_, index) => ({
						id: `appt-cancelled-awaiting-client-${index}`,
						enpUserId: "enp-2",
						clientUserId: `awaiting-client-${index}`,
						title: `Awaiting client ${index}`,
						status: "cancelled",
						scheduledAt: new Date("2026-08-20T04:00:00.000Z"),
						durationMinutes: 45,
						sessionMode: "remote",
						notarizationType: "jurat",
						cancelledBy: "enp",
						cancelReasonCode: null,
						declineReason: "Unavailable",
						quoteSentAt: null,
						bookingPaymentMethod: "online",
						createdAt: new Date("2026-08-18T05:00:00.000Z"),
						updatedAt: new Date(`2026-08-18T05:${String(index % 60).padStart(2, "0")}:00.000Z`),
					})),
				],
				appointmentReassignmentProposals: Array.from({ length: 105 }, (_, index) => ({
					id: `proposal-${index}`,
					appointmentId: `appt-cancelled-awaiting-client-${index}`,
					originalEnpUserId: "enp-2",
					proposedEnpUserId: "enp-1",
					status: "pending",
					secretaryNote: null,
					clientDecisionReason: null,
					acceptedReplacementAppointmentId: null,
					decidedAt: null,
					expiresAt: null,
					createdAt: new Date("2026-08-18T05:00:00.000Z"),
					updatedAt: new Date("2026-08-18T05:00:00.000Z"),
				})),
			})
		)

		const overview = await service.getOverview("sec-1", {
			from: "2026-08-20",
			to: "2026-08-20",
		})

		expect(overview.actionQueue.needsReassignment).toBe(110)
		expect(overview.actionQueue.awaitingClientReassignment).toBe(105)
		expect(overview.enpWorkload).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					enpUserId: "enp-1",
					needsReassignment: 110,
				}),
				expect.objectContaining({
					enpUserId: "enp-2",
					needsReassignment: 105,
				}),
			])
		)
	})

	it("keeps the earliest selected-date agenda appointments when the day has more than one overview page", async () => {
		const laterAppointments = Array.from({ length: 100 }, (_, index) => ({
			id: `appt-later-${index}`,
			enpUserId: "enp-1",
			clientUserId: `client-later-${index}`,
			title: `Later appointment ${index}`,
			status: "confirmed",
			scheduledAt: new Date(`2026-08-20T10:${String(index % 60).padStart(2, "0")}:00.000Z`),
			durationMinutes: 30,
			sessionMode: "remote",
			notarizationType: "jurat",
			createdAt: new Date("2026-08-18T01:00:00.000Z"),
		}))
		const service = createService(
			createMemoryDb({
				appointments: [
					...laterAppointments,
					{
						id: "appt-earliest",
						enpUserId: "enp-1",
						clientUserId: "client-earliest",
						title: "Earliest appointment",
						status: "confirmed",
						scheduledAt: new Date("2026-08-20T01:00:00.000Z"),
						durationMinutes: 30,
						sessionMode: "remote",
						notarizationType: "jurat",
						createdAt: new Date("2026-08-18T01:00:00.000Z"),
					},
				],
			})
		)

		const overview = await service.getOverview("sec-1", {
			from: "2026-08-20",
			to: "2026-08-20",
		})

		expect(overview.upcomingAppointments).toHaveLength(12)
		expect(overview.upcomingAppointments[0]?.id).toBe("appt-earliest")
	})

	it("lists accepted reassignment history with its replacement appointment", async () => {
		const service = createService(
			createMemoryDb({
				appointments: [
					{
						id: "appt-source-accepted",
						enpUserId: "enp-1",
						clientUserId: "client-accepted",
						title: "Accepted reassignment",
						status: "cancelled",
						scheduledAt: new Date("2026-08-20T03:00:00.000Z"),
						durationMinutes: 60,
						sessionMode: "remote",
						notarizationType: "jurat",
						cancelledBy: "enp",
						declineReason: "Unavailable",
						createdAt: new Date("2026-08-18T01:00:00.000Z"),
					},
					{
						id: "appt-replacement",
						enpUserId: "enp-2",
						clientUserId: "client-accepted",
						title: "Accepted reassignment",
						status: "confirmed",
						scheduledAt: new Date("2026-08-20T03:00:00.000Z"),
						durationMinutes: 60,
						sessionMode: "remote",
						notarizationType: "jurat",
						createdAt: new Date("2026-08-18T02:00:00.000Z"),
					},
				],
				appointmentReassignmentProposals: [
					{
						id: "proposal-accepted",
						appointmentId: "appt-source-accepted",
						originalEnpUserId: "enp-1",
						proposedEnpUserId: "enp-2",
						status: "accepted",
						secretaryNote: "Replacement confirmed",
						clientDecisionReason: null,
						acceptedReplacementAppointmentId: "appt-replacement",
						decidedAt: new Date("2026-08-18T03:00:00.000Z"),
						createdAt: new Date("2026-08-18T02:30:00.000Z"),
						updatedAt: new Date("2026-08-18T03:00:00.000Z"),
					},
				],
			})
		)

		const history = await service.listAppointmentReassignments("sec-1", { limit: 20, offset: 0 })

		expect(history.items).toHaveLength(1)
		expect(history.items[0]?.proposal.status).toBe("accepted")
		expect(history.items[0]?.replacementAppointment).toMatchObject({
			id: "appt-replacement",
			status: "confirmed",
		})
	})
})

function createService(database: never) {
	const service = new SecretaryService(
		{
			emitToUser: jest.fn(),
		} as never,
		{
			createOnBehalfOfClient: jest.fn(),
		} as never
	)
	Object.assign(service as unknown as { database: never }, { database })
	return service
}

type Fixture = {
	assignedEnps: Array<Record<string, unknown>>
	appointments: Array<Record<string, unknown>>
	documentReviews: Array<Record<string, unknown>>
	enbAccessRequests: Array<Record<string, unknown>>
	registryActs: Array<Record<string, unknown>>
	appointmentReassignmentProposals: Array<Record<string, unknown>>
}

function createMemoryDb(
	overrides: Partial<{
		assignedEnps: Array<Record<string, unknown>>
		appointments: Array<Record<string, unknown>>
		documentReviews: Array<Record<string, unknown>>
		enbAccessRequests: Array<Record<string, unknown>>
		registryActs: Array<Record<string, unknown>>
		appointmentReassignmentProposals: Array<Record<string, unknown>>
	}> = {}
): never {
	const fixture: Fixture = {
		assignedEnps: [
			{
				id: "enp-1",
				name: "ENP One",
				email: "enp1@example.com",
				subOrgId: "firm-sub-org-1",
				membershipId: "membership-1",
				membershipCreatedAt: new Date("2026-08-18T00:00:00.000Z"),
			},
			{
				id: "enp-2",
				name: "ENP Two",
				email: "enp2@example.com",
				subOrgId: "firm-sub-org-1",
				membershipId: "membership-2",
				membershipCreatedAt: new Date("2026-08-18T01:00:00.000Z"),
			},
		],
		appointments: [
			{
				id: "appt-visible",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				title: "Visible appointment",
				status: "confirmed",
				scheduledAt: new Date("2026-08-20T02:00:00.000Z"),
				durationMinutes: 45,
				sessionMode: "remote",
				notarizationType: "jurat",
				createdAt: new Date("2026-08-18T01:00:00.000Z"),
			},
		],
		documentReviews: [],
		enbAccessRequests: [],
		registryActs: [],
		appointmentReassignmentProposals: [],
		...overrides,
	}

	return {
		select: jest.fn((selection?: Record<string, unknown>) => createQuery(selection, fixture)),
	} as never
}

function createOverviewDb(): never {
	return createMemoryDb({
		appointments: [
			{
				id: "appt-visible",
				enpUserId: "enp-1",
				clientUserId: "client-1",
				title: "Visible appointment",
				status: "confirmed",
				scheduledAt: new Date("2026-08-20T02:00:00.000Z"),
				durationMinutes: 45,
				sessionMode: "remote",
				notarizationType: "jurat",
				createdAt: new Date("2026-08-18T01:00:00.000Z"),
			},
			{
				id: "appt-later-visible",
				enpUserId: "enp-2",
				clientUserId: "client-2",
				title: "Later visible appointment",
				status: "confirmed",
				scheduledAt: new Date("2026-08-20T05:00:00.000Z"),
				durationMinutes: 30,
				sessionMode: "remote",
				notarizationType: "acknowledgement",
				createdAt: new Date("2026-08-18T02:00:00.000Z"),
			},
			{
				id: "appt-in-session",
				enpUserId: "enp-1",
				clientUserId: "client-3",
				title: "Current appointment",
				status: "in_session",
				scheduledAt: new Date("2026-08-20T01:00:00.000Z"),
				durationMinutes: 60,
				sessionMode: "remote",
				notarizationType: "jurat",
				createdAt: new Date("2026-08-18T03:00:00.000Z"),
			},
			{
				id: "appt-other-date",
				enpUserId: "enp-1",
				clientUserId: "client-6",
				title: "Other date appointment",
				status: "confirmed",
				scheduledAt: new Date("2026-08-21T01:00:00.000Z"),
				durationMinutes: 30,
				sessionMode: "remote",
				notarizationType: "jurat",
				createdAt: new Date("2026-08-18T06:00:00.000Z"),
			},
			{
				id: "appt-cancelled-needs-reassignment",
				enpUserId: "enp-1",
				clientUserId: "client-4",
				title: "Needs reassignment",
				status: "cancelled",
				scheduledAt: new Date("2026-08-20T03:00:00.000Z"),
				durationMinutes: 45,
				sessionMode: "remote",
				notarizationType: "jurat",
				cancelledBy: "enp",
				cancelReasonCode: null,
				declineReason: "Unavailable",
				quoteSentAt: null,
				bookingPaymentMethod: "online",
				createdAt: new Date("2026-08-18T04:00:00.000Z"),
				updatedAt: new Date("2026-08-18T04:30:00.000Z"),
			},
			{
				id: "appt-cancelled-awaiting-client",
				enpUserId: "enp-2",
				clientUserId: "client-5",
				title: "Awaiting client",
				status: "cancelled",
				scheduledAt: new Date("2026-08-20T04:00:00.000Z"),
				durationMinutes: 45,
				sessionMode: "remote",
				notarizationType: "jurat",
				cancelledBy: "enp",
				cancelReasonCode: null,
				declineReason: "Unavailable",
				quoteSentAt: null,
				bookingPaymentMethod: "online",
				createdAt: new Date("2026-08-18T05:00:00.000Z"),
				updatedAt: new Date("2026-08-18T05:30:00.000Z"),
			},
		],
		documentReviews: [
			{
				id: "review-needs-quote",
				enpUserId: "enp-1",
				status: "pending",
				createdAt: new Date("2026-08-20T01:00:00.000Z"),
			},
			{
				id: "review-quote-sent-outside-date",
				enpUserId: "enp-1",
				status: "quote_sent",
				createdAt: new Date("2026-08-21T01:00:00.000Z"),
			},
		],
		enbAccessRequests: [
			{
				id: "enb-pending",
				enpUserId: "enp-1",
				outcome: "pending",
				requestedAt: new Date("2026-08-20T01:00:00.000Z"),
			},
		],
		registryActs: [
			{
				id: "registry-sync-failed",
				enpUserId: "enp-1",
				scStatus: "sync_failed",
				executedAt: new Date("2026-08-20T01:00:00.000Z"),
			},
		],
		appointmentReassignmentProposals: [
			{
				id: "proposal-1",
				appointmentId: "appt-cancelled-awaiting-client",
				originalEnpUserId: "enp-2",
				proposedEnpUserId: "enp-1",
				status: "pending",
				secretaryNote: null,
				clientDecisionReason: null,
				acceptedReplacementAppointmentId: null,
				decidedAt: null,
				expiresAt: null,
				createdAt: new Date("2026-08-18T05:00:00.000Z"),
				updatedAt: new Date("2026-08-18T05:00:00.000Z"),
			},
		],
	})
}

function createQuery(selection: Record<string, unknown> | undefined, fixture: Fixture) {
	let baseTable: unknown
	let filter: QueryFilter = {}
	let limitValue: number | undefined
	let offsetValue = 0
	let orderByScheduledAt = false
	const query = {
		from(table: unknown) {
			baseTable = table
			return query
		},
		innerJoin: () => query,
		leftJoin: () => query,
		where(condition: unknown) {
			filter = extractFilter(condition)
			return query
		},
		orderBy(...columns: unknown[]) {
			orderByScheduledAt = columns.some(
				column => isColumn(column) && column.name === "scheduled_at"
			)
			return query
		},
		groupBy: () => query,
		limit(value: number) {
			limitValue = value
			return query
		},
		offset(value: number) {
			offsetValue = value
			return query
		},
		then(resolve: (value: unknown[]) => void) {
			const rows = rowsFor(baseTable, selection, fixture, filter)
			const orderedRows = orderByScheduledAt
				? [...rows].sort((a, b) => {
						const aTime = new Date(String(a.scheduledAt)).getTime()
						const bTime = new Date(String(b.scheduledAt)).getTime()
						return aTime - bTime
					})
				: rows
			resolve(orderedRows.slice(offsetValue, limitValue ?? undefined))
		},
	}
	return query
}

type QueryFilter = {
	enpUserIds?: string[]
	statuses?: string[]
	from?: Date
	to?: Date
	cancelledBy?: string
}

function rowsFor(
	table: unknown,
	selection: Record<string, unknown> | undefined,
	fixture: Fixture,
	filter: QueryFilter
): Array<Record<string, unknown>> {
	const isCount = Boolean(selection && "total" in selection)
	if (table === secretarySubOrgMemberships) {
		return fixture.assignedEnps.map(({ membershipCreatedAt, membershipId, ...enp }) => ({
			...enp,
			assignmentId: membershipId,
			assignedAt: membershipCreatedAt,
		}))
	}
	if (table === appointments) {
		const rows = filterAppointmentRows(fixture.appointments, filter, selection)
		return isCount ? [{ total: rows.length }] : rows
	}
	if (table === documentReviewRequests) {
		const rows = filterRows(fixture.documentReviews, filter, "createdAt")
		return isCount ? [{ total: rows.length }] : rows
	}
	if (table === quicksignProjects) return isCount ? [{ total: 0 }] : []
	if (table === enbAccessRequests) {
		const rows = filterRows(fixture.enbAccessRequests, filter, "requestedAt")
		return isCount ? [{ total: rows.length }] : rows
	}
	if (table === registryActs) {
		const rows = filterRows(fixture.registryActs, filter, "executedAt")
		return isCount ? [{ total: rows.length }] : rows
	}
	if (table === appointmentReassignmentProposals) {
		return filterRows(fixture.appointmentReassignmentProposals, filter)
	}
	if (table === users) return fixture.assignedEnps
	if (
		table === appointmentDocuments ||
		table === clientTokenLedger ||
		table === documentReviewRequestFiles
	)
		return isCount ? [{ total: 0 }] : []
	return []
}

function filterAppointmentRows(
	rows: Array<Record<string, unknown>>,
	filter: QueryFilter,
	selection: Record<string, unknown> | undefined
) {
	const wantsCancelledRows = Boolean(selection && "cancelledBy" in selection)
	return filterRows(rows, filter, "scheduledAt").filter(row => {
		if (wantsCancelledRows) return row.status === "cancelled"
		if (filter.statuses?.length) return true
		return row.status !== "cancelled"
	})
}

function filterRows(rows: Array<Record<string, unknown>>, filter: QueryFilter, dateField?: string) {
	return rows.filter(row => {
		if (filter.enpUserIds?.length && !filter.enpUserIds.includes(String(row.enpUserId))) {
			return false
		}
		if (filter.statuses?.length) {
			const rowStatus = String(row.status ?? row.outcome ?? row.scStatus)
			if (!filter.statuses.includes(rowStatus)) return false
		}
		if (filter.cancelledBy && row.cancelledBy !== filter.cancelledBy) return false
		if (dateField) {
			const value = row[dateField]
			const date = value instanceof Date ? value : new Date(String(value))
			if (filter.from && date < filter.from) return false
			if (filter.to && date > filter.to) return false
		}
		return true
	})
}

function extractFilter(condition: unknown): QueryFilter {
	const parts = flattenSqlChunks(condition)
	const filter: QueryFilter = {}
	for (let index = 0; index < parts.length - 2; index++) {
		const column = parts[index]
		if (!isColumn(column)) continue
		const operator = chunkText(parts[index + 1])
		const values = paramValues(parts[index + 2])
		if (values.length === 0) continue
		if (column.name === "enp_user_id" && operator.includes(" in ")) {
			filter.enpUserIds = values.map(String)
		}
		if (
			["status", "outcome", "sc_status"].includes(column.name) &&
			(operator.includes(" in ") || operator.includes(" = "))
		) {
			const statuses = values.map(String).filter(isFixtureStatus)
			if (statuses.length) filter.statuses = statuses
		}
		if (column.name === "cancelled_by" && operator.includes(" = ")) {
			filter.cancelledBy = String(values[0])
		}
		if (["scheduled_at", "created_at", "requested_at", "executed_at"].includes(column.name)) {
			if (operator.includes(" >= ")) filter.from = values[0] as Date
			if (operator.includes(" <= ")) filter.to = values[0] as Date
		}
	}
	return filter
}

function isFixtureStatus(value: string): boolean {
	return [
		"confirmed",
		"in_session",
		"cancelled",
		"pending",
		"accepted",
		"quote_sent",
		"sync_failed",
	].includes(value)
}

function flattenSqlChunks(value: unknown): unknown[] {
	if (!value || typeof value !== "object") return []
	if (Array.isArray(value)) return value.flatMap(item => flattenSqlChunks(item))
	const chunks = (value as { queryChunks?: unknown[] }).queryChunks
	if (!chunks) return [value]
	return chunks.flatMap(chunk => {
		if (Array.isArray(chunk)) return [chunk]
		if (chunk && typeof chunk === "object" && "queryChunks" in chunk) return flattenSqlChunks(chunk)
		return [chunk]
	})
}

function isColumn(value: unknown): value is { name: string } {
	return Boolean(
		value && typeof value === "object" && typeof (value as { name?: unknown }).name === "string"
	)
}

function chunkText(value: unknown): string {
	const stringValue = value as { value?: unknown }
	return Array.isArray(stringValue.value) ? stringValue.value.join("") : ""
}

function paramValues(value: unknown): unknown[] {
	const values = Array.isArray(value) ? value : [value]
	return values
		.map(item =>
			item && typeof item === "object" && "value" in item
				? (item as { value: unknown }).value
				: undefined
		)
		.filter(item => item !== undefined)
}
