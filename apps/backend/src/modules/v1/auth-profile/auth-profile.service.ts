import { Injectable, NotFoundException } from "@nestjs/common"

import { mockHypervergeTransactions, mockUsers } from "../mock-data/users.fixtures"

@Injectable()
export class AuthProfileService {
	private users = [...mockUsers]

	getProfile(userId: string) {
		const user = this.users.find(u => u.id === userId)
		if (!user) throw new NotFoundException("User profile not found")
		return user
	}

	updateProfile(userId: string, data: { name?: string; phone?: string; avatarUrl?: string }) {
		const user = this.users.find(u => u.id === userId)
		if (!user) throw new NotFoundException("User profile not found")
		Object.assign(user, data, { updatedAt: new Date().toISOString() })
		return user
	}

	getIdentityHistory(userId: string) {
		return mockHypervergeTransactions.filter(t => t.userId === userId)
	}

	getDefaultUserId() {
		return "usr_enp_001"
	}
}
