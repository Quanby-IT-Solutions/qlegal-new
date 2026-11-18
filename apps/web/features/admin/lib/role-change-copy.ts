import { capabilitiesFor, roleLabel, type AdminRoleOption, type Capability } from "@repo/contracts"

/**
 * T-008 design §5.2: the confirm dialog's copy, built from the before/after capability diff so
 * the consequences match what the server will actually allow. Area names are the nav labels.
 */
const AREA_BY_CAPABILITY: ReadonlyArray<readonly [Capability, string]> = [
	["qchat.staff", "QChat"],
	["certificates.review", "Commission Certificates"],
	["users.view", "Users & Roles"],
	["postpaid.view", "Waive Requests"],
	["professionals.view", "Professionals"],
	["admin.overview", "the admin dashboard"],
]

const STAFF_ROLES: ReadonlySet<string> = new Set([
	"super_admin",
	"maxwell",
	"admin",
	"sub_org_admin",
	"secretary",
	"warehouse",
	"accounting",
	"sales",
])
const LEGACY_ROLES: ReadonlySet<string> = new Set(["secretary", "warehouse", "accounting", "sales"])

function areas(role: string): string[] {
	const caps = new Set(capabilitiesFor(role))
	return AREA_BY_CAPABILITY.filter(([cap]) => caps.has(cap)).map(([, area]) => area)
}

/** "A, B and C" */
export function joinAreas(list: string[]): string {
	if (list.length <= 1) return list.join("")
	return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`
}

/** What the dialog calls the new role: the staff label, or the normal role for Remove staff role. */
export function newRoleLabel(option: AdminRoleOption): string {
	return option.kind === "remove_staff" ? option.resultingRoleLabel : option.label
}

/** Context-box "New role" value. */
export function newRoleDetail(option: AdminRoleOption): string {
	return option.kind === "remove_staff"
		? `${option.resultingRoleLabel} (no staff role)`
		: option.label
}

export function roleChangeConsequences(input: {
	currentRole: string
	option: AdminRoleOption
}): string[] {
	const { currentRole, option } = input
	const nextRole = option.kind === "remove_staff" ? "none" : option.value
	const before = areas(currentRole)
	const after = areas(nextRole)
	const lost = before.filter(area => !after.includes(area))
	const gained = after.filter(area => !before.includes(area))
	const lines: string[] = []
	if (lost.length > 0) lines.push(`Loses access to ${joinAreas(lost)}.`)
	if (STAFF_ROLES.has(currentRole) && (option.kind === "remove_staff" || lost.length > 0)) {
		lines.push("Signed out of staff areas immediately; open staff tabs stop updating.")
	}
	if (option.kind === "remove_staff") {
		lines.push(
			option.resultingRole === "enp"
				? "Saved as ENP, their normal role (approved commission certificate)."
				: `Saved as ${option.resultingRoleLabel}, their normal role. They become ENP only once a commission certificate is approved.`
		)
	}
	if (gained.length > 0) lines.push(`Gets access to ${joinAreas(gained)}.`)
	if (option.kind === "staff" && option.value === "sub_org_admin" && option.hint) {
		lines.push(`Can ${option.hint.replace(/^Manages /, "manage ")}.`)
	}
	if (LEGACY_ROLES.has(currentRole)) {
		lines.push(`Their ${roleLabel(currentRole)} role will be removed.`)
	}
	return lines
}

export function roleChangedToast(name: string, option: AdminRoleOption): string {
	return option.kind === "remove_staff"
		? `${name} is now ${option.resultingRoleLabel} (no staff role).`
		: `${name} is now ${option.label}.`
}
