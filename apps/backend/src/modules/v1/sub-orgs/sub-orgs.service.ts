import { Injectable, NotFoundException } from "@nestjs/common"

import { mockSubOrgMembers, mockSubOrgs } from "../mock-data/sub-orgs.fixtures"

@Injectable()
export class SubOrgsService {
	private orgs = [...mockSubOrgs]

	findAll() {
		return this.orgs
	}

	findOne(id: string) {
		const org = this.orgs.find(o => o.id === id)
		if (!org) throw new NotFoundException(`Sub-org ${id} not found`)
		return org
	}

	create(data: { name: string; description?: string }) {
		const now = new Date().toISOString()
		const org = {
			id: `org_${Date.now()}`,
			name: data.name,
			slug: data.name.toLowerCase().replace(/\s+/g, "-"),
			description: data.description ?? null,
			logoUrl: null,
			memberCount: 0,
			isActive: true,
			createdAt: now,
			updatedAt: now,
		}
		this.orgs.push(org as (typeof this.orgs)[number])
		return org as (typeof this.orgs)[number]
	}

	getMembers(orgId: string) {
		return mockSubOrgMembers.filter(m => m.subOrgId === orgId)
	}
}
