import { Injectable, NotFoundException } from "@nestjs/common"

import { mockQuicksignProjects } from "../mock-data/quicksign.fixtures"

type QuicksignStatus = "draft" | "pending_signatures" | "partially_signed" | "completed" | "expired" | "cancelled"

interface QuicksignProject {
	id: string
	title: string
	description: string | null
	ownerId: string
	ownerName: string
	status: QuicksignStatus
	documentUrl: string
	signatories: { id: string; name: string; email: string; signedAt: string | null; order: number }[]
	expiresAt: string | null
	completedAt: string | null
	createdAt: string
	updatedAt: string
}

@Injectable()
export class QuicksignService {
	private projects: QuicksignProject[] = [...mockQuicksignProjects]

	findAll() {
		return this.projects
	}

	findOne(id: string) {
		const project = this.projects.find(p => p.id === id)
		if (!project) throw new NotFoundException(`QuickSign project ${id} not found`)
		return project
	}

	create(data: {
		title: string
		description?: string
		documentUrl: string
		signatories: { name: string; email: string; order?: number }[]
	}) {
		const now = new Date().toISOString()
		const project: QuicksignProject = {
			id: `qs_${Date.now()}`,
			title: data.title,
			description: data.description ?? null,
			ownerId: "usr_enp_001",
			ownerName: "Atty. Maria Santos",
			status: "draft",
			documentUrl: data.documentUrl,
			signatories: data.signatories.map((s, i) => ({
				id: `sig_${Date.now()}_${i}`,
				name: s.name,
				email: s.email,
				signedAt: null,
				order: s.order ?? i + 1,
			})),
			expiresAt: new Date(Date.now() + 14 * 86400000).toISOString(),
			completedAt: null,
			createdAt: now,
			updatedAt: now,
		}
		this.projects.push(project)
		return project
	}
}
