import { Injectable, NotFoundException } from "@nestjs/common"

import { mockRegistryActs } from "../mock-data/registry.fixtures"

@Injectable()
export class RegistryService {
	private acts = [...mockRegistryActs]

	findAll() {
		return this.acts
	}

	findOne(id: string) {
		const act = this.acts.find(a => a.id === id)
		if (!act) throw new NotFoundException(`Registry act ${id} not found`)
		return act
	}

	create(data: {
		actType: string
		title: string
		parties: { name: string; role: string }[]
		executedAt: string
		documentUrl?: string
	}) {
		const now = new Date().toISOString()
		const act = {
			id: `reg_${Date.now()}`,
			enpId: "usr_enp_001",
			actNumber: `ACT-${new Date().getFullYear()}-${String(this.acts.length + 1).padStart(3, "0")}`,
			actType: data.actType as any,
			title: data.title,
			parties: data.parties,
			executedAt: data.executedAt,
			documentUrl: data.documentUrl ?? null,
			scStatus: "draft" as const,
			scSubmittedAt: null,
			scSyncedAt: null,
			scRejectionReason: null,
			createdAt: now,
			updatedAt: now,
		}
		this.acts.push(act as (typeof this.acts)[number])
		return act as (typeof this.acts)[number]
	}

	bulkScSync(actIds: string[]) {
		const results = actIds.map(actId => {
			const act = this.acts.find(a => a.id === actId)
			if (!act) return { actId, success: false, error: `Act ${actId} not found` }

			const shouldFail = act.scStatus === "sync_failed"
			if (shouldFail) {
				return { actId, success: false, error: "SC API connection timeout" }
			}

			act.scStatus = "pending_review" as any
			act.scSubmittedAt = new Date().toISOString()
			act.updatedAt = new Date().toISOString()
			return { actId, success: true, error: null }
		})

		return {
			submitted: results.filter(r => r.success).length,
			failed: results.filter(r => !r.success).length,
			results,
		}
	}
}
