import type { ReactNode } from "react"

import type { SessionBootstrap } from "@repo/contracts"

import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { BootstrapUnavailable } from "@/features/auth/components/bootstrap-unavailable"

type BootstrapRole = SessionBootstrap["role"]

/**
 * When bootstrap is null (timeout / Nest unreachable), show recovery — never 403.
 * Returns a ReactNode to render, or null when the role is allowed.
 */
export function denyUnlessBootstrapRole(
	profile: SessionBootstrap | null | undefined,
	allowed: BootstrapRole | readonly BootstrapRole[] | ((role: string) => boolean),
	forbidden: ReactNode = <AdminForbidden />
): ReactNode | null {
	if ((profile === null || profile === undefined)) {
		return <BootstrapUnavailable />
	}
	const ok =
		typeof allowed === "function"
			? allowed(profile.role)
			: (typeof allowed === "string" ? [allowed] : allowed).includes(profile.role)
	if (!ok) {
		return forbidden
	}
	return null
}
