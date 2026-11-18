import {
	can,
	roleLabel,
	type AccountRole,
	type AdminRoleEdit,
	type AdminRoleOption,
	type AdminUserRole,
	type PlatformRole,
} from "@repo/contracts"

/**
 * T-008 §3.3 / plan §9: who may change whose role, to what. One pure function feeds both the
 * Users & Roles `roleEdit` (what the UI offers) and `updateUserRole` (what the server accepts),
 * so the screen and the guard can't disagree.
 */

/** Staff roles only a super admin may grant, remove or edit (plan §9 rules 2 and 4). */
const SUPER_ADMIN_ONLY_ROLES: ReadonlySet<string> = new Set(["super_admin", "maxwell", "admin"])
/** Roles this screen can't assign; changing them needs a super admin (plan §9 rule 6). */
const LEGACY_STAFF_ROLES: ReadonlySet<string> = new Set([
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])

export type RoleChangeSubject = {
	viewerId: string
	viewerPlatformRole: PlatformRole | null | undefined
	targetId: string
	targetPlatformRole: PlatformRole
	/** The target's displayed role (`deriveAppRole`). */
	targetAppRole: AdminUserRole
	/** What "Remove staff role" would save (`resolveAccountRole`). */
	targetAccountRole: AccountRole
	/** The firm the target owns, if any (Sub-org Admin needs one, plan §9 conflict b). */
	targetSubOrgName: string | null
}

function staffOption(
	value: "super_admin" | "maxwell" | "admin" | "sub_org_admin",
	subOrgName: string | null
): AdminRoleOption {
	if (value === "sub_org_admin") {
		return {
			kind: "staff",
			value,
			label: roleLabel(value),
			hint: subOrgName ? `Manages ${subOrgName}` : undefined,
		}
	}
	return { kind: "staff", value, label: roleLabel(value) }
}

function removeStaffOption(accountRole: AccountRole): AdminRoleOption {
	const resultingRoleLabel = roleLabel(accountRole)
	const hint =
		accountRole === "enp"
			? "Saves their normal role: ENP (approved commission certificate)."
			: accountRole === "lawyer"
				? "Saves their normal role: Lawyer. ENP needs an approved commission certificate."
				: "Saves their normal role: Client."
	return {
		kind: "remove_staff",
		// Both write no staff role; the certificate decides ENP (`enp` never promotes anyone).
		value: accountRole === "enp" ? "enp" : "client",
		label: "Remove staff role",
		hint,
		resultingRole: accountRole,
		resultingRoleLabel,
	}
}

export function computeRoleEdit(s: RoleChangeSubject): AdminRoleEdit {
	if (s.viewerId === s.targetId) return { editable: false, reason: "self" }
	const viewer = s.viewerPlatformRole ?? "none"
	const target = s.targetPlatformRole
	const viewerIsSuperAdmin = viewer === "super_admin"
	// Fail closed: a viewer without the capability edits nothing.
	if (!can(viewer, "users.changeRole")) return { editable: false, reason: "staff_target" }

	if (!viewerIsSuperAdmin) {
		if (SUPER_ADMIN_ONLY_ROLES.has(target)) return { editable: false, reason: "staff_target" }
		if (LEGACY_STAFF_ROLES.has(target)) {
			return { editable: false, reason: "legacy_role_needs_super_admin" }
		}
	}

	const options: AdminRoleOption[] = []
	if (viewerIsSuperAdmin) {
		for (const value of ["super_admin", "maxwell", "admin"] as const) {
			if (value !== target) options.push(staffOption(value, null))
		}
	}
	if (s.targetSubOrgName && target !== "sub_org_admin") {
		options.push(staffOption("sub_org_admin", s.targetSubOrgName))
	}
	if (target !== "none") options.push(removeStaffOption(s.targetAccountRole))

	return {
		editable: true,
		current: { value: s.targetAppRole, label: roleLabel(s.targetAppRole) },
		options,
	}
}

export type RoleChangeDecision =
	| { ok: true; option: AdminRoleOption }
	| { ok: false; error: "FORBIDDEN" | "NEEDS_SUB_ORG" }

/** Server check for `updateUserRole`: the requested value must be one of the offered options. */
export function decideRoleChange(
	s: RoleChangeSubject,
	requested: "enp" | "client" | "admin" | "super_admin" | "maxwell" | "sub_org_admin"
): RoleChangeDecision {
	const edit = computeRoleEdit(s)
	if (!edit.editable) return { ok: false, error: "FORBIDDEN" }
	const option = edit.options.find(o => o.value === requested)
	if (option) return { ok: true, option }
	// A viewer allowed to edit asked for Sub-org Admin on a user who owns no firm.
	if (
		requested === "sub_org_admin" &&
		!s.targetSubOrgName &&
		s.targetPlatformRole !== "sub_org_admin"
	) {
		return { ok: false, error: "NEEDS_SUB_ORG" }
	}
	return { ok: false, error: "FORBIDDEN" }
}
