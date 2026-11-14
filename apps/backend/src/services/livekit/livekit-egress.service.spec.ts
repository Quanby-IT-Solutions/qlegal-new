import { LiveKitEgressService } from "./livekit-egress.service"

jest.mock("@/config/env.config", () => ({
	env: {
		LIVEKIT_URL: "https://livekit.example.com",
		LIVEKIT_API_KEY: "test-key",
		LIVEKIT_API_SECRET: "test-secret",
		S3_ACCESS_KEY_ID: "test-access-key",
		S3_SECRET_ACCESS_KEY: "test-secret-key",
	},
}))

describe("LiveKitEgressService", () => {
	it("loads the current egress state by id", async () => {
		const listEgress = jest
			.fn()
			.mockResolvedValue([{ egressId: "EG-1", status: 1, fileResults: [] }])
		const service = new LiveKitEgressService()
		;(service as unknown as { client: jest.Mock }).client = jest
			.fn()
			.mockReturnValue({ listEgress })

		await expect(service.getRoomRecording("EG-1")).resolves.toMatchObject({
			egressId: "EG-1",
			status: 1,
		})
		expect(listEgress).toHaveBeenCalledWith({ egressId: "EG-1" })
	})

	it("waits for the completed egress file result after stop", async () => {
		const stopEgress = jest.fn().mockResolvedValue({
			egressId: "EG-1",
			roomName: "qlegal-apt-1",
			status: 2,
			fileResults: [],
		})
		const listEgress = jest
			.fn()
			.mockResolvedValueOnce([
				{
					egressId: "EG-1",
					roomName: "qlegal-apt-1",
					status: 2,
					fileResults: [],
				},
			])
			.mockResolvedValueOnce([
				{
					egressId: "EG-1",
					roomName: "qlegal-apt-1",
					status: 3,
					fileResults: [
						{
							filename: "qlegal-sessions/commission-hearings/qlegal-apt-1/123.mp4",
							size: 21657819n,
						},
					],
				},
			])

		const service = new LiveKitEgressService()
		;(service as unknown as { client: jest.Mock }).client = jest.fn().mockReturnValue({
			stopEgress,
			listEgress,
		})

		const resultPromise = service.stopRoomRecording("EG-1")
		const result = await resultPromise

		expect(stopEgress).toHaveBeenCalledWith("EG-1")
		expect(listEgress).toHaveBeenCalledWith({ egressId: "EG-1" })
		expect(result.s3Key).toBe("commission-hearings/qlegal-apt-1/123.mp4")
		expect(result.info.fileResults[0]?.size).toBe(21657819n)
	})

	it("recovers a completed egress when LiveKit already stopped it", async () => {
		const stopEgress = jest.fn().mockRejectedValue(new Error("egress already ended"))
		const listEgress = jest.fn().mockResolvedValue([
			{
				egressId: "EG-1",
				roomName: "qlegal-apt-1",
				status: 3,
				fileResults: [
					{
						filename: "qlegal-sessions/commission-hearings/qlegal-apt-1/123.mp4",
						size: 21657819n,
					},
				],
			},
		])

		const service = new LiveKitEgressService()
		;(service as unknown as { client: jest.Mock }).client = jest.fn().mockReturnValue({
			stopEgress,
			listEgress,
		})

		const resultPromise = service.stopRoomRecording("EG-1")
		await expect(resultPromise).resolves.toMatchObject({
			s3Key: "commission-hearings/qlegal-apt-1/123.mp4",
		})
		expect(listEgress).toHaveBeenCalledWith({ egressId: "EG-1" })
	})
})
