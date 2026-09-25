import { GoneException } from "@nestjs/common"

import { EnterpriseApplicationsUploadController } from "./enterprise-applications.controller"

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(),
	},
}))

jest.mock("@thallesp/nestjs-better-auth", () => ({
	AllowAnonymous: () => () => undefined,
}))

describe("EnterpriseApplicationsUploadController", () => {
	it("rejects the legacy anonymous upload route before accepting a document", async () => {
		const controller = new EnterpriseApplicationsUploadController()

		await expect(controller.uploadDocument()).rejects.toBeInstanceOf(GoneException)
	})
})
