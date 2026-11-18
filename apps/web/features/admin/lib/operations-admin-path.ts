import { isOperationsAdminPathAllowed } from "@repo/contracts"

/** Where the Operations Admin lands: the shared QChat inbox (design §4). */
export const OPERATIONS_ADMIN_HOME = "/admin/messages"

/**
 * T-008 review M4 (plan RB3): the server-side twin of the sidebar's allow-list check, using the
 * same shared list (`isOperationsAdminPathAllowed`). Returns where to redirect the Operations
 * Admin, or null when the path is allowed. An unknown path (no header) fails closed.
 */
export function operationsAdminRedirectFor(pathname: string | null | undefined): string | null {
	if (!pathname) return OPERATIONS_ADMIN_HOME
	return isOperationsAdminPathAllowed(pathname) ? null : OPERATIONS_ADMIN_HOME
}
