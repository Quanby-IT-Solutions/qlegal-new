import { GoneException } from "@nestjs/common"

import { EnterpriseApplicationsService } from "./enterprise-applications.service"

jest.mock("@/common/database/database.client", () => ({
	db: {
		insert: jest.fn(),
		select: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
		transaction: jest.fn(),
	},
}))

describe("EnterpriseApplicationsService", () => {
	const service = new EnterpriseApplicationsService()

	it("rejects legacy anonymous enterprise document uploads", async () => {
		await expect(
			service.uploadDocument({
				documentType: "sec_dti_certificate",
				file: {
					mimetype: "application/pdf",
					size: 8,
					buffer: Buffer.from("pdf"),
					originalname: "certificate.pdf",
				} as Express.Multer.File,
			})
		).rejects.toBeInstanceOf(GoneException)
	})

	it("rejects legacy anonymous enterprise application submissions", async () => {
		await expect(service.submit({} as never)).rejects.toBeInstanceOf(GoneException)
	})
})
