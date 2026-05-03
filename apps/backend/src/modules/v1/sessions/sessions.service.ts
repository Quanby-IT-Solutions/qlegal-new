import { Injectable, NotFoundException } from "@nestjs/common"

import { mockSessions } from "../mock-data/appointments.fixtures"

@Injectable()
export class SessionsService {
	private sessions = [...mockSessions]

	findAll() {
		return this.sessions
	}

	findOne(id: string) {
		const session = this.sessions.find(s => s.id === id)
		if (!session) throw new NotFoundException(`Session ${id} not found`)
		return session
	}

	updateStatus(id: string, status: string, notes?: string) {
		const session = this.sessions.find(s => s.id === id)
		if (!session) throw new NotFoundException(`Session ${id} not found`)
		;(session as any).status = status
		if (notes) session.notes = notes
		if (status === "active") session.startedAt = new Date().toISOString()
		if (status === "completed") session.endedAt = new Date().toISOString()
		session.updatedAt = new Date().toISOString()
		return session
	}
}
