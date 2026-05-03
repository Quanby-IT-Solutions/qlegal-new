import { Injectable, NotFoundException } from "@nestjs/common"

import type { Appointment } from "@repo/contracts"

import { mockAppointments } from "../mock-data/appointments.fixtures"

function withParsedDates<T extends { createdAt: string; updatedAt: string }>(row: T): T & { createdAt: Date; updatedAt: Date } {
	return {
		...row,
		createdAt: new Date(row.createdAt),
		updatedAt: new Date(row.updatedAt),
	}
}

@Injectable()
export class AppointmentsService {
	private appointments: Appointment[] = mockAppointments.map(a => withParsedDates(a) as Appointment)

	findAll() {
		return this.appointments
	}

	findOne(id: string) {
		const apt = this.appointments.find(a => a.id === id)
		if (!apt) throw new NotFoundException(`Appointment ${id} not found`)
		return apt
	}

	create(data: {
		clientId: string
		title: string
		description?: string
		scheduledAt: string
		durationMinutes?: number
		location?: string
		isVirtual?: boolean
		meetingUrl?: string
	}) {
		const now = new Date()
		const isVirtual = data.isVirtual ?? false
		const apt: Appointment = {
			id: `apt_${Date.now()}`,
			clientId: data.clientId,
			clientName: "New Client",
			enpId: "usr_enp_001",
			enpName: "Atty. Maria Santos",
			title: data.title,
			description: data.description ?? null,
			status: "pending",
			scheduledAt: data.scheduledAt,
			durationMinutes: data.durationMinutes ?? 60,
			location: data.location ?? null,
			isVirtual,
			meetingUrl: data.meetingUrl ?? null,
			notes: null,
			notarizationType: "acknowledgment",
			sessionMode: isVirtual ? "remote" : "in_person",
			declineReason: null,
			documentsCount: 0,
			canStart: false,
			canRejoin: false,
			createdAt: now,
			updatedAt: now,
		}
		this.appointments.push(apt)
		return apt
	}

	updateStatus(id: string, status: Appointment["status"], declineReason?: string) {
		const apt = this.appointments.find(a => a.id === id)
		if (!apt) throw new NotFoundException(`Appointment ${id} not found`)
		apt.status = status
		if (status === "confirmed") {
			apt.canStart = true
			apt.canRejoin = false
		} else if (status === "in_session") {
			apt.canStart = false
			apt.canRejoin = true
		} else if (status === "declined") {
			apt.declineReason = declineReason ?? apt.declineReason ?? "Declined"
		}
		apt.updatedAt = new Date()
		return apt
	}
}
