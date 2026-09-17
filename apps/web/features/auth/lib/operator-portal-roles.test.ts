import { describe, expect, it } from "vitest"

import { isAccountingOperator, isSalesOperator } from "./operator-portal-roles"

describe("isSalesOperator", () => {
	it.each(["sales", "super_admin"])("allows %s", role => {
		expect(isSalesOperator(role)).toBe(true)
	})

	it.each(["accounting", "admin", "client", "enp", null, undefined])("denies %s", role => {
		expect(isSalesOperator(role)).toBe(false)
	})
})

describe("isAccountingOperator", () => {
	it.each(["accounting", "super_admin", "admin", "sub_org_admin"])("allows %s", role => {
		expect(isAccountingOperator(role)).toBe(true)
	})

	it.each(["sales", "client", "enp", null, undefined])("denies %s", role => {
		expect(isAccountingOperator(role)).toBe(false)
	})
})
