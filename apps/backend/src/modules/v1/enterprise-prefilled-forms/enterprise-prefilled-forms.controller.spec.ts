import "reflect-metadata"

import { ROLES_KEY } from "@/shared/decorators/roles.decorator"

import { EnterprisePrefilledFormsController } from "./enterprise-prefilled-forms.controller"

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
	Session: () => () => undefined,
}))

jest.mock("@/config/env.config", () => ({
	env: { FILE_UPLOAD_RATE_LIMIT_MAX: 60, FILE_UPLOAD_RATE_LIMIT_WINDOW_MS: 60_000 },
}))

jest.mock("@/common/database/database.client", () => ({ db: {} }))

describe("EnterprisePrefilledFormsController", () => {
	it("permits exactly sales and super_admin management roles", () => {
		expect(Reflect.getMetadata(ROLES_KEY, EnterprisePrefilledFormsController)).toEqual([
			"sales",
			"super_admin",
		])
	})
})
