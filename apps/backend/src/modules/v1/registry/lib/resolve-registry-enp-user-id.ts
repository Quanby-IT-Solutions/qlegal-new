import { ORPCError } from "@orpc/server"
import type { UserSession } from "@thallesp/nestjs-better-auth"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import {
	getSecretaryKind,
	secretaryCanViewForEnp,
} from "../../secretary/lib/secretary-can-act-for-enp"

export type RegistryEnpProfileLookup = {
	userHasEnpProfile(userId: string): Promise<boolean>
}

/**
 * Registry is ENP book data. Prefer session role, but fall back to `enp_profiles` when `qlegal`
 * is missing/stale — mirrors {@link AuthProfileService.getProfile} so `/profile/me` role "enp"
 * matches registry access (avoids 403 when OpenAPI context omits `request` → `qlegal: null`).
 *
 * Enterprise secretaries may pass `actingEnpUserId` to operate a covered ENP's book with full parity.
 */
export async function resolveRegistryEnpUserId(
	session: UserSession,
	context: unknown,
	registry: RegistryEnpProfileLookup,
	actingEnpUserId?: string | null
): Promise<string> {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

	const qlegal = (context as { qlegal: QlegalSessionContext | null }).qlegal
	const targetEnp = actingEnpUserId?.trim() || undefined

	if (
		qlegal?.role === "admin" ||
		qlegal?.role === "super_admin" ||
		qlegal?.role === "sub_org_admin"
	) {
		throw new ORPCError("FORBIDDEN", { message: "Notary (ENP) access required" })
	}
	if (qlegal?.role === "client") {
		throw new ORPCError("FORBIDDEN", { message: "Notary (ENP) access required" })
	}

	if (qlegal?.role === "secretary") {
		if (!targetEnp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Select an ENP (actingEnpUserId) to open their notarial book",
			})
		}
		const kind = await getSecretaryKind(userId)
		if (kind !== "enterprise") {
			throw new ORPCError("FORBIDDEN", {
				message: "Only enterprise secretaries can operate an ENP notarial book",
			})
		}
		const allowed = await secretaryCanViewForEnp(userId, targetEnp)
		if (!allowed) {
			throw new ORPCError("FORBIDDEN", {
				message: "You do not cover this ENP",
			})
		}
		return targetEnp
	}

	if (qlegal?.role === "enp") {
		if (targetEnp && targetEnp !== userId) {
			throw new ORPCError("FORBIDDEN", {
				message: "Notaries may only access their own notarial book",
			})
		}
		return userId
	}

	const hasEnp = await registry.userHasEnpProfile(userId)
	if (!hasEnp) {
		throw new ORPCError("FORBIDDEN", { message: "Notary (ENP) access required" })
	}
	if (targetEnp && targetEnp !== userId) {
		throw new ORPCError("FORBIDDEN", {
			message: "Notaries may only access their own notarial book",
		})
	}
	return userId
}
