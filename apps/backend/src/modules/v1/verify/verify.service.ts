import { Injectable } from "@nestjs/common"

import { mockRegistryActs } from "../mock-data/registry.fixtures"
import { mockUsers } from "../mock-data/users.fixtures"

@Injectable()
export class VerifyService {
	verifyDocument(data: { qrCode?: string; documentId?: string; actNumber?: string }) {
		const now = new Date().toISOString()

		let act = null
		if (data.actNumber) {
			act = mockRegistryActs.find(a => a.actNumber === data.actNumber)
		} else if (data.documentId) {
			act = mockRegistryActs.find(a => a.id === data.documentId)
		} else if (data.qrCode) {
			act = mockRegistryActs.find(a => a.id === data.qrCode || a.actNumber === data.qrCode)
		}

		if (!act || act.scStatus !== "synced") {
			return {
				isValid: false,
				documentId: data.documentId ?? null,
				actNumber: data.actNumber ?? null,
				title: null,
				enpName: null,
				executedAt: null,
				verifiedAt: now,
				reason: act
					? "Document has not been synced with the Supreme Court"
					: "Document not found in registry",
				createdAt: now,
				updatedAt: now,
			}
		}

		const enp = mockUsers.find(u => u.id === act.enpId)

		return {
			isValid: true,
			documentId: act.id,
			actNumber: act.actNumber,
			title: act.title,
			enpName: enp?.name ?? "Unknown ENP",
			executedAt: act.executedAt,
			verifiedAt: now,
			reason: null,
			createdAt: now,
			updatedAt: now,
		}
	}
}
