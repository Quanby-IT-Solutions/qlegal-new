import { computeRoleEdit, decideRoleChange, type RoleChangeSubject } from "./role-change-rules"

type Viewer = "super_admin" | "maxwell" | "admin"
type Target = RoleChangeSubject["targetPlatformRole"]
type Requested = Parameters<typeof decideRoleChange>[1]

function subject(
	viewer: Viewer,
	target: Target,
	overrides: Partial<RoleChangeSubject> = {}
): RoleChangeSubject {
	return {
		viewerId: "viewer",
		viewerPlatformRole: viewer,
		targetId: "target",
		targetPlatformRole: target,
		targetAppRole: target === "none" ? "client" : target,
		targetAccountRole: "client",
		targetSubOrgName: "Cruz Law",
		...overrides,
	}
}

const REQUESTS: Requested[] = ["super_admin", "maxwell", "admin", "sub_org_admin", "enp", "client"]

/**
 * Plan §9 / design §3.3 expected outcome for (viewer, target, requested). `true` = allowed.
 * The target owns a firm, so Sub-org Admin is grantable when the viewer may edit the row.
 */
function expected(viewer: Viewer, target: Target, requested: Requested): boolean {
	if (target === requested) return false
	if (viewer === "super_admin") {
		if (requested === "enp" || requested === "client") return target !== "none"
		return true
	}
	// Rules 2-4 and 6: non-super viewers never touch staff or legacy targets...
	if (target !== "none" && target !== "sub_org_admin") return false
	// ...and may only set Sub-org Admin or remove a staff role.
	if (requested === "sub_org_admin") return true
	if (requested === "enp" || requested === "client") return target === "sub_org_admin"
	return false
}

describe("role-change rules (plan §9 matrix)", () => {
	const viewers: Viewer[] = ["super_admin", "maxwell", "admin"]
	const targets: Target[] = [
		"none",
		"sub_org_admin",
		"admin",
		"maxwell",
		"super_admin",
		"secretary",
		"accounting",
		"sales",
		"warehouse",
	]

	for (const viewer of viewers) {
		for (const target of targets) {
			for (const requested of REQUESTS) {
				const allowed = expected(viewer, target, requested)
				it(`${viewer} ${allowed ? "may" : "may not"} change ${target} to ${requested}`, () => {
					// "Remove staff role" writes the account role; the client option value is "client".
					const decision = decideRoleChange(subject(viewer, target), requested)
					if (requested === "enp") {
						// The option's value follows the target's account role (client here), so `enp` is
						// never a valid request for this subject.
						expect(decision.ok).toBe(false)
						return
					}
					expect(decision.ok).toBe(allowed)
				})
			}
		}
	}

	it("nobody changes their own role, super admin included", () => {
		for (const viewer of viewers) {
			const s = subject(viewer, viewer, { targetId: "viewer" })
			expect(computeRoleEdit(s)).toEqual({ editable: false, reason: "self" })
			for (const requested of REQUESTS) expect(decideRoleChange(s, requested).ok).toBe(false)
		}
	})

	it("locks staff targets for Operations Admin and admin viewers", () => {
		for (const viewer of ["maxwell", "admin"] as const) {
			for (const target of ["super_admin", "maxwell", "admin"] as const) {
				expect(computeRoleEdit(subject(viewer, target))).toEqual({
					editable: false,
					reason: "staff_target",
				})
			}
		}
	})

	it("legacy staff roles need a super admin", () => {
		for (const target of ["secretary", "accounting", "sales", "warehouse"] as const) {
			expect(computeRoleEdit(subject("maxwell", target))).toEqual({
				editable: false,
				reason: "legacy_role_needs_super_admin",
			})
			expect(computeRoleEdit(subject("super_admin", target)).editable).toBe(true)
		}
	})

	it("fails closed for viewers without users.changeRole", () => {
		for (const viewer of ["accounting", "sub_org_admin", "none", undefined, null] as const) {
			const s = { ...subject("admin", "none"), viewerPlatformRole: viewer }
			expect(computeRoleEdit(s)).toEqual({ editable: false, reason: "staff_target" })
			expect(decideRoleChange(s, "sub_org_admin").ok).toBe(false)
		}
	})

	it("Sub-org Admin needs an owned firm", () => {
		const s = subject("maxwell", "none", { targetSubOrgName: null })
		const edit = computeRoleEdit(s)
		expect(edit.editable && edit.options.map(o => o.value)).toEqual([])
		expect(decideRoleChange(s, "sub_org_admin")).toEqual({ ok: false, error: "NEEDS_SUB_ORG" })
		const firm = computeRoleEdit(subject("maxwell", "none"))
		expect(firm.editable && firm.options).toEqual([
			{ kind: "staff", value: "sub_org_admin", label: "Sub-org Admin", hint: "Manages Cruz Law" },
		])
	})

	it("super admin options use the label map and never show the internal value", () => {
		const edit = computeRoleEdit(subject("super_admin", "sub_org_admin"))
		expect(edit.editable).toBe(true)
		if (!edit.editable) return
		expect(edit.current).toEqual({ value: "sub_org_admin", label: "Sub-org Admin" })
		expect(edit.options.map(o => o.label)).toEqual([
			"Super Admin",
			"Operations Admin",
			"Admin",
			"Remove staff role",
		])
		expect(JSON.stringify(edit.options.map(o => [o.label, o.hint]))).not.toMatch(/maxwell/i)
	})

	it("Remove staff role says what the user becomes", () => {
		const enp = computeRoleEdit(subject("super_admin", "admin", { targetAccountRole: "enp" }))
		const lawyer = computeRoleEdit(subject("super_admin", "admin", { targetAccountRole: "lawyer" }))
		const pick = (e: ReturnType<typeof computeRoleEdit>) =>
			e.editable ? e.options.find(o => o.kind === "remove_staff") : undefined
		expect(pick(enp)).toMatchObject({
			value: "enp",
			label: "Remove staff role",
			resultingRole: "enp",
			resultingRoleLabel: "ENP",
		})
		expect(pick(lawyer)).toMatchObject({
			value: "client",
			resultingRole: "lawyer",
			resultingRoleLabel: "Lawyer",
			hint: "Saves their normal role: Lawyer. ENP needs an approved commission certificate.",
		})
	})
})
