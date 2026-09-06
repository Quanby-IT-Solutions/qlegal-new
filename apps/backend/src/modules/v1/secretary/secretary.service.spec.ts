import { PARAMTYPES_METADATA } from "@nestjs/common/constants"
import { Test } from "@nestjs/testing"

import {
	appointments,
	documentReviewRequests,
	enbAccessRequests,
	quicksignProjects,
	registryActs,
	secretarySubOrgMemberships,
} from "@repo/db/schema"

jest.mock("@/common/database/database.client", () => ({
	db: {},
}))

const { SecretaryService } = require("./secretary.service") as typeof import("./secretary.service")
const { EventsService } =
	require("../events/events.service") as typeof import("../events/events.service")

describe("SecretaryService", () => {
	it("can be created by Nest without a database provider override", async () => {
		const moduleRef = await Test.createTestingModule({
			providers: [
				SecretaryService,
				{
					provide: EventsService,
					useValue: { emitToUser: jest.fn() },
				},
			],
		}).compile()

		expect(moduleRef.get(SecretaryService)).toBeInstanceOf(SecretaryService)
	})

	it("does not expose its database test override as a Nest constructor dependency", () => {
		expect(Reflect.getMetadata(PARAMTYPES_METADATA, SecretaryService) ?? []).toEqual([
			EventsService,
		])
	})

	it("returns empty assigned ENPs and zero overview metrics when the secretary has no sub-org memberships", async () => {
		const service = createService(createMemoryDb({ assignedEnps: [], appointments: [] }))

		await expect(service.listAssignedEnps("sec-1")).resolves.toEqual([])
		await expect(service.getOverview("sec-1", {})).resolves.toEqual({
			assignedEnps: [],
			metrics: {
				appointments: 0,
				documentReviews: 0,
				quicksignProjects: 0,
				enbAccessRequests: 0,
				registryActs: 0,
				pendingScSyncs: 0,
			},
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
			assignedEnps: [],
			metrics: {
				appointments: 0,
				documentReviews: 0,
				quicksignProjects: 0,
				enbAccessRequests: 0,
				registryActs: 0,
				pendingScSyncs: 0,
			},
		})
	})
})

function createService(database: never) {
	const service = new SecretaryService({
		emitToUser: jest.fn(),
	} as never)
	Object.assign(service as unknown as { database: never }, { database })
	return service
}

function createMemoryDb(
	overrides: Partial<{
		assignedEnps: Array<Record<string, unknown>>
		appointments: Array<Record<string, unknown>>
	}> = {}
): never {
	const fixture = {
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
		...overrides,
	}

	return {
		select: jest.fn((selection?: Record<string, unknown>) => createQuery(selection, fixture)),
	} as never
}

function createQuery(
	selection: Record<string, unknown> | undefined,
	fixture: {
		assignedEnps: Array<Record<string, unknown>>
		appointments: Array<Record<string, unknown>>
	}
) {
	let baseTable: unknown
	let limitValue: number | undefined
	let offsetValue = 0
	const query = {
		from(table: unknown) {
			baseTable = table
			return query
		},
		innerJoin: () => query,
		leftJoin: () => query,
		where: () => query,
		orderBy: () => query,
		limit(value: number) {
			limitValue = value
			return query
		},
		offset(value: number) {
			offsetValue = value
			return query
		},
		then(resolve: (value: unknown[]) => void) {
			resolve(rowsFor(baseTable, selection, fixture).slice(offsetValue, limitValue ?? undefined))
		},
	}
	return query
}

function rowsFor(
	table: unknown,
	selection: Record<string, unknown> | undefined,
	fixture: {
		assignedEnps: Array<Record<string, unknown>>
		appointments: Array<Record<string, unknown>>
	}
) {
	const isCount = Boolean(selection && "total" in selection)
	if (table === secretarySubOrgMemberships) {
		return fixture.assignedEnps.map(({ membershipCreatedAt, membershipId, ...enp }) => ({
			...enp,
			assignmentId: membershipId,
			assignedAt: membershipCreatedAt,
		}))
	}
	if (table === appointments)
		return isCount ? [{ total: fixture.appointments.length }] : fixture.appointments
	if (
		table === documentReviewRequests ||
		table === quicksignProjects ||
		table === enbAccessRequests ||
		table === registryActs
	) {
		return isCount ? [{ total: 0 }] : []
	}
	return []
}
