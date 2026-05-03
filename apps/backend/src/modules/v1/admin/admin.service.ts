import { Injectable, NotFoundException } from "@nestjs/common"

import { auditEvents } from "@repo/db/schema"

import { db } from "@/common/database/database.client"

import { mockPaymentIntents } from "../mock-data/payments.fixtures"
import { mockRegistryActs } from "../mock-data/registry.fixtures"
import { mockSubOrgs } from "../mock-data/sub-orgs.fixtures"
import { mockHypervergeTransactions, mockUsers } from "../mock-data/users.fixtures"

import { PaymentsService } from "../payments/payments.service"

@Injectable()
export class AdminService {
	constructor(private readonly payments: PaymentsService) {}
	getDashboardStats() {
		const users = mockUsers
		return {
			totalUsers: users.length,
			totalEnps: users.filter(u => u.role === "enp").length,
			totalClients: users.filter(u => u.role === "client").length,
			pendingVerifications: mockHypervergeTransactions.filter(t => ["pending", "needs_review"].includes(t.status)).length,
			activeSubOrgs: mockSubOrgs.filter(o => o.isActive).length,
			totalPayments: mockPaymentIntents.length,
			revenueThisMonth: mockPaymentIntents
				.filter(p => p.status === "succeeded")
				.reduce((sum, p) => sum + p.amount, 0),
		}
	}

	listUsers() {
		return mockUsers.map(u => ({
			id: u.id,
			email: u.email,
			name: u.name,
			role: u.role,
			identityStatus: u.identityStatus,
			certificateStatus: u.certificateStatus,
			isActive: true,
			createdAt: u.createdAt,
		}))
	}

	updateUserRole(userId: string, role: string) {
		const user = mockUsers.find(u => u.id === userId)
		if (!user) throw new NotFoundException(`User ${userId} not found`)
		return {
			id: user.id,
			email: user.email,
			name: user.name,
			role: role as any,
			identityStatus: user.identityStatus,
			certificateStatus: user.certificateStatus,
			isActive: true,
			createdAt: user.createdAt,
		}
	}

	listIdentityAudits() {
		return mockHypervergeTransactions.map(t => {
			const user = mockUsers.find(u => u.id === t.userId)
			return {
				id: t.id,
				userId: t.userId,
				userName: user?.name ?? "Unknown",
				userEmail: user?.email ?? "unknown@example.com",
				status: t.status,
				documentType: t.documentType,
				submittedAt: t.createdAt,
				reviewedAt: t.status === "approved" || t.status === "rejected" ? t.updatedAt : null,
				reviewerNotes: t.reason,
			}
		})
	}

	reviewIdentity(auditId: string, decision: string, notes?: string) {
		const audit = mockHypervergeTransactions.find(t => t.id === auditId)
		if (!audit) throw new NotFoundException(`Audit ${auditId} not found`)
		const user = mockUsers.find(u => u.id === audit.userId)
		return {
			id: audit.id,
			userId: audit.userId,
			userName: user?.name ?? "Unknown",
			userEmail: user?.email ?? "unknown@example.com",
			status: decision === "approve" ? ("approved" as const) : ("rejected" as const),
			documentType: audit.documentType,
			submittedAt: audit.createdAt,
			reviewedAt: new Date().toISOString(),
			reviewerNotes: notes ?? null,
		}
	}

	async grantExamRetake(targetUserId: string, adminActorId: string) {
		const { id } = await this.payments.createAdminRetakeGrant(targetUserId, adminActorId)
		await db.insert(auditEvents).values({
			actorUserId: adminActorId,
			subOrgId: null,
			eventType: "admin_exam_retake_granted",
			targetTable: "payment_intents",
			targetId: id,
			payload: { targetUserId },
		})
		return { paymentIntentId: id }
	}

	getScSyncStatuses() {
		return mockRegistryActs.map(act => ({
			id: act.id,
			actNumber: act.actNumber,
			enpName: mockUsers.find(u => u.id === act.enpId)?.name ?? "Unknown",
			scStatus: act.scStatus,
			lastAttemptAt: act.scSubmittedAt,
			errorMessage: act.scRejectionReason,
		}))
	}
}
