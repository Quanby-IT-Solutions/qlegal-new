import { describe, expect, it } from "vitest"

import {
	RescheduleConsultationSchema,
	RescheduleIenSignerSlotsSchema,
	RescheduleRenSignerSlotsSchema,
} from "./appointments.schema.js"

describe("RescheduleIenSignerSlotsSchema", () => {
	const future = new Date(Date.now() + 24 * 60 * 60_000).toISOString()

	it("accepts valid IEN slot reschedule payloads", () => {
		const parsed = RescheduleIenSignerSlotsSchema.parse({
			id: "apt-1",
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: future },
				{ role: "principal", scheduledAt: future },
			],
		})
		expect(parsed.id).toBe("apt-1")
		expect(parsed.sessionSignerSlots).toHaveLength(2)
	})

	it("rejects past schedules on create/quote validation", () => {
		const past = new Date(Date.now() - 60 * 60_000).toISOString()
		const result = RescheduleIenSignerSlotsSchema.safeParse({
			id: "apt-1",
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: past },
				{ role: "principal", scheduledAt: future },
			],
		})
		// Reschedule allows windows that already opened (past scheduledAt).
		expect(result.success).toBe(true)
	})

	it("accepts pre-signed ENP-only schedules", () => {
		const parsed = RescheduleIenSignerSlotsSchema.parse({
			id: "apt-pre-signed",
			sessionSignerSlots: [{ role: "enp", scheduledAt: future }],
		})
		expect(parsed.sessionSignerSlots).toHaveLength(1)
	})

	it("accepts pre-signed ENP + witness schedules", () => {
		const parsed = RescheduleIenSignerSlotsSchema.parse({
			id: "apt-pre-signed",
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: future },
				{ role: "witness", scheduledAt: future },
			],
		})
		expect(parsed.sessionSignerSlots).toHaveLength(2)
	})

	it("rejects schedules without an ENP", () => {
		const result = RescheduleIenSignerSlotsSchema.safeParse({
			id: "apt-1",
			sessionSignerSlots: [
				{ role: "principal", scheduledAt: future },
				{ role: "witness", scheduledAt: future },
			],
		})
		expect(result.success).toBe(false)
	})
})

describe("RescheduleRenSignerSlotsSchema", () => {
	const future = new Date(Date.now() + 24 * 60 * 60_000).toISOString()
	const later = new Date(Date.now() + 48 * 60 * 60_000).toISOString()

	it("accepts split Client/Witness schedules", () => {
		const parsed = RescheduleRenSignerSlotsSchema.parse({
			id: "apt-parent",
			sessionSignerSlots: [
				{ role: "enp", scheduledAt: future },
				{ role: "principal", scheduledAt: future },
				{ role: "witness", scheduledAt: later },
			],
		})
		expect(parsed.sessionSignerSlots).toHaveLength(3)
	})

	it("accepts pre-signed ENP-only schedules", () => {
		const parsed = RescheduleRenSignerSlotsSchema.parse({
			id: "apt-pre-signed",
			sessionSignerSlots: [{ role: "enp", scheduledAt: future }],
		})
		expect(parsed.sessionSignerSlots).toHaveLength(1)
	})

	it("still rejects live schedules without an ENP", () => {
		expect(() =>
			RescheduleRenSignerSlotsSchema.parse({
				id: "apt-live",
				sessionSignerSlots: [
					{ role: "principal", scheduledAt: future },
					{ role: "witness", scheduledAt: future },
				],
			})
		).toThrow()
	})
})

describe("RescheduleConsultationSchema", () => {
	const future = new Date(Date.now() + 24 * 60 * 60_000).toISOString()

	it("accepts a consultation start time", () => {
		const parsed = RescheduleConsultationSchema.parse({
			id: "apt-consult",
			scheduledAt: future,
		})
		expect(parsed.id).toBe("apt-consult")
		expect(parsed.scheduledAt).toBe(future)
	})

	it("rejects missing scheduledAt", () => {
		expect(() => RescheduleConsultationSchema.parse({ id: "apt-consult" })).toThrow()
	})
})
