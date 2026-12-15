import { ORPCError } from "@orpc/server"
import type { UserSession } from "@thallesp/nestjs-better-auth"
import type { Request } from "express"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"
import { attachAuditActingEnp } from "@/shared/audit/audit-acting-enp"

import { secretaryCanViewForEnp } from "../../secretary/lib/secretary-can-act-for-enp"

export const ENP_ONLY_MESSAGE =
	"Only the Electronic Notary Public can add, replace or remove the register signature. Secretaries cannot change it."

export const SECRETARY_READ_ONLY_MESSAGE = "Secretaries have read-only access to the notarial book."

export type RegistryEnpResolveOptions = {
	/** Only the ENP themself may do this (secretaries get a 403). */
	enpOnly?: boolean
	/**
	 * The route changes the notarial book (create, void, sync, submit, email, CTC, storage…).
	 * Secretaries have read-only access to a covered ENP's book, so they get a 403.
	 */
	write?: boolean
	/**
	 * The real Express request (from @Req()). Used to record the resolved ENP on the audit row and
	 * for the enpOnly role check, because the oRPC context has no request on a live server.
	 */
	request?: Request
}

export type RegistryEnpProfileLookup = {
	userHasEnpProfile(userId: string): Promise<boolean>
}

/**
 * Registry is ENP book data. Prefer session role, but fall back to `enp_profiles` when `qlegal`
 * is missing/stale — mirrors {@link AuthProfileService.getProfile} so `/profile/me` role "enp"
 * matches registry access (avoids 403 when OpenAPI context omits `request` → `qlegal: null`).
 *
 * Secretaries (ENP or enterprise) may pass `actingEnpUserId` to VIEW a covered ENP's book
 * (list, stats, entries, exports). They are read-only: `write` routes and `enpOnly` actions (the
 * ENP's own register signature) return a 403.
 *
 * The id that is returned (and so authorised) is recorded on the request for the audit row, so
 * `audit_events.payload.actingEnpUserId` is never taken from the caller-supplied body.
 */
export async function resolveRegistryEnpUserId(
	session: UserSession,
	context: unknown,
	registry: RegistryEnpProfileLookup,
	actingEnpUserId?: string | null,
	opts?: RegistryEnpResolveOptions
): Promise<string> {
	const enpUserId = await resolveRegistryEnpUserIdInner(
		session,
		context,
		registry,
		actingEnpUserId,
		opts
	)
	attachAuditActingEnp(
		opts?.request ?? (context as { request?: Request } | null)?.request,
		enpUserId
	)
	return enpUserId
}

async function resolveRegistryEnpUserIdInner(
	session: UserSession,
	context: unknown,
	registry: RegistryEnpProfileLookup,
	actingEnpUserId?: string | null,
	opts?: RegistryEnpResolveOptions
): Promise<string> {
	const userId = session.user?.id
	if (!userId) throw new ORPCError("UNAUTHORIZED", { message: "Authentication required" })

	// The oRPC handler context does not carry the HTTP request on a live server (qlegal is null
	// there), so ENP-only actions also check the role the session guard put on the real request.
	if (opts?.enpOnly && opts.request?.qlegalSessionContext?.role === "secretary") {
		throw new ORPCError("FORBIDDEN", { message: ENP_ONLY_MESSAGE })
	}

	const qlegal = (context as { qlegal?: QlegalSessionContext | null } | null)?.qlegal ?? null
	const isSecretaryCaller =
		qlegal?.role === "secretary" || opts?.request?.qlegalSessionContext?.role === "secretary"
	if (opts?.write && isSecretaryCaller && !opts.enpOnly) {
		throw new ORPCError("FORBIDDEN", { message: SECRETARY_READ_ONLY_MESSAGE })
	}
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
		if (opts?.enpOnly) {
			throw new ORPCError("FORBIDDEN", { message: ENP_ONLY_MESSAGE })
		}
		if (!targetEnp) {
			throw new ORPCError("FORBIDDEN", {
				message: "Select an ENP (actingEnpUserId) to open their notarial book",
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
