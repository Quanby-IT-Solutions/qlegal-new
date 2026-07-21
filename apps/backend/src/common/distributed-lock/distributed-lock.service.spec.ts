import { DistributedLockService } from "./distributed-lock.service"

describe("DistributedLockService", () => {
	it("serializes local locks for the same name", async () => {
		const service = new DistributedLockService({ getClient: () => null } as never)
		const first = await service.tryAcquire("job", 5_000)
		const second = await service.tryAcquire("job", 5_000)
		expect(first).toEqual(expect.any(String))
		expect(second).toBeNull()
		await service.release("job", first!)
		const third = await service.tryAcquire("job", 5_000)
		expect(third).toEqual(expect.any(String))
		await service.release("job", third!)
	})

	it("runs withLock only when acquired", async () => {
		const service = new DistributedLockService({ getClient: () => null } as never)
		const ran: string[] = []
		await service.withLock("once", 5_000, async () => {
			ran.push("a")
		})
		const token = await service.tryAcquire("once", 5_000)
		expect(token).toEqual(expect.any(String))
		await service.withLock("once", 5_000, async () => {
			ran.push("b")
		})
		expect(ran).toEqual(["a"])
		await service.release("once", token!)
	})

	it("uses Redis SET NX when a client is present", async () => {
		const set = jest.fn().mockResolvedValueOnce("OK").mockResolvedValueOnce(null)
		const evalFn = jest.fn().mockResolvedValue(1)
		const service = new DistributedLockService({
			getClient: () => ({ set, eval: evalFn }),
		} as never)

		const token = await service.tryAcquire("redis-job", 1_000)
		expect(token).toEqual(expect.any(String))
		expect(await service.tryAcquire("redis-job", 1_000)).toBeNull()
		await service.release("redis-job", token!)
		expect(set).toHaveBeenCalledTimes(2)
		expect(evalFn).toHaveBeenCalled()
	})
})
