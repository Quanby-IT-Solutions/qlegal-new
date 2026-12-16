import * as webpush from "web-push"

import {
	isAllowedPushEndpoint,
	pushConfigured,
	PushSubscriptionsService,
	truncatePushPreview,
} from "./push-subscriptions.service"

const mockEnv: Record<string, string | undefined> = {
	VAPID_PUBLIC_KEY: "public-key",
	VAPID_PRIVATE_KEY: "private-key",
	VAPID_SUBJECT: "mailto:support@notario.test",
}

jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
}))

jest.mock("web-push", () => ({
	setVapidDetails: jest.fn(),
	sendNotification: jest.fn(),
}))

type Row = { id: string; userId: string; endpoint: string; p256dh: string; auth: string }
const state: { rows: Row[]; deletedIds: string[][]; updatedIds: string[][]; selectedUserIds: string[][] } =
	{ rows: [], deletedIds: [], updatedIds: [], selectedUserIds: [] }

/** Conditions become plain objects so the fake database can read them. */
jest.mock("drizzle-orm", () => ({
	...jest.requireActual("drizzle-orm"),
	inArray: (_column: unknown, values: string[]) => ({ values }),
	eq: (_column: unknown, value: string) => ({ values: [value] }),
	and: (...conditions: { values: string[] }[]) => ({ values: conditions.flatMap(c => c.values) }),
}))

function inArrayValues(condition: unknown): string[] {
	return (condition as { values?: string[] } | undefined)?.values ?? []
}

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: () => ({
			from: () => ({
				where: (condition: unknown) => {
					const userIds = inArrayValues(condition)
					state.selectedUserIds.push(userIds)
					return Promise.resolve(state.rows.filter(row => userIds.includes(row.userId)))
				},
			}),
		}),
		delete: () => ({
			where: (condition: unknown) => {
				state.deletedIds.push(inArrayValues(condition))
				return Promise.resolve()
			},
		}),
		update: () => ({
			set: () => ({
				where: (condition: unknown) => {
					state.updatedIds.push(inArrayValues(condition))
					return Promise.resolve()
				},
			}),
		}),
	},
}))

const sendNotification = webpush.sendNotification as unknown as jest.Mock
const setVapidDetails = webpush.setVapidDetails as unknown as jest.Mock

const payload = {
	title: "Atty. Cruz",
	body: "Hello there",
	url: "/qchat?conversation=c1",
	tag: "qchat-c1",
	conversationId: "c1",
}

describe("PushSubscriptionsService.sendChatMessagePush", () => {
	beforeEach(() => {
		mockEnv.VAPID_PUBLIC_KEY = "public-key"
		mockEnv.VAPID_PRIVATE_KEY = "private-key"
		mockEnv.VAPID_SUBJECT = "mailto:support@notario.test"
		state.rows = [
			{ id: "s1", userId: "peer", endpoint: "https://fcm.googleapis.com/fcm/send/a", p256dh: "p", auth: "a" },
			{ id: "s2", userId: "peer", endpoint: "https://fcm.googleapis.com/fcm/send/b", p256dh: "p", auth: "a" },
			{ id: "s3", userId: "sender", endpoint: "https://fcm.googleapis.com/fcm/send/c", p256dh: "p", auth: "a" },
		]
		state.deletedIds = []
		state.updatedIds = []
		state.selectedUserIds = []
		sendNotification.mockReset()
		setVapidDetails.mockReset()
	})

	it("sends to the recipient's subscriptions and never to the sender's", async () => {
		sendNotification.mockResolvedValue({ statusCode: 201 })
		const service = new PushSubscriptionsService()
		const result = await service.sendChatMessagePush({
			recipientUserIds: ["peer", "sender"],
			senderUserId: "sender",
			payload,
		})
		expect(result).toEqual({ sent: 2, removed: 0 })
		expect(state.selectedUserIds).toEqual([["peer"]])
		const endpoints = sendNotification.mock.calls.map(call => (call[0] as { endpoint: string }).endpoint)
		expect(endpoints).toEqual([
			"https://fcm.googleapis.com/fcm/send/a",
			"https://fcm.googleapis.com/fcm/send/b",
		])
		const body = JSON.parse(sendNotification.mock.calls[0][1] as string) as Record<string, string>
		expect(body).toMatchObject({ title: "Atty. Cruz", body: "Hello there", url: "/qchat?conversation=c1", tag: "qchat-c1" })
		expect(setVapidDetails).toHaveBeenCalledWith("mailto:support@notario.test", "public-key", "private-key")
		expect(state.updatedIds).toEqual([["s1", "s2"]])
	})

	it("deletes subscriptions that return 410 or 404 and keeps going", async () => {
		sendNotification
			.mockRejectedValueOnce(Object.assign(new Error("Gone"), { statusCode: 410 }))
			.mockRejectedValueOnce(Object.assign(new Error("Not found"), { statusCode: 404 }))
		const service = new PushSubscriptionsService()
		const result = await service.sendChatMessagePush({
			recipientUserIds: ["peer"],
			senderUserId: "sender",
			payload,
		})
		expect(result).toEqual({ sent: 0, removed: 2 })
		expect(state.deletedIds).toEqual([["s1", "s2"]])
	})

	it("keeps subscriptions on other errors and never throws", async () => {
		sendNotification.mockRejectedValue(Object.assign(new Error("Server error"), { statusCode: 500 }))
		const service = new PushSubscriptionsService()
		await expect(
			service.sendChatMessagePush({ recipientUserIds: ["peer"], senderUserId: "sender", payload })
		).resolves.toEqual({ sent: 0, removed: 0 })
		expect(state.deletedIds).toEqual([])
	})

	it("is a no-op when the VAPID variables are missing", async () => {
		mockEnv.VAPID_PRIVATE_KEY = undefined
		expect(pushConfigured()).toBe(false)
		const service = new PushSubscriptionsService()
		const result = await service.sendChatMessagePush({
			recipientUserIds: ["peer"],
			senderUserId: "sender",
			payload,
		})
		expect(result).toEqual({ sent: 0, removed: 0 })
		expect(sendNotification).not.toHaveBeenCalled()
		expect(state.selectedUserIds).toEqual([])
	})

	it("skips the database when the only recipient is the sender", async () => {
		const service = new PushSubscriptionsService()
		await service.sendChatMessagePush({ recipientUserIds: ["sender"], senderUserId: "sender", payload })
		expect(state.selectedUserIds).toEqual([])
		expect(sendNotification).not.toHaveBeenCalled()
	})
})

describe("push helpers", () => {
	it("accepts only https endpoints of known push services", () => {
		expect(isAllowedPushEndpoint("https://fcm.googleapis.com/fcm/send/x")).toBe(true)
		expect(isAllowedPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/x")).toBe(true)
		expect(isAllowedPushEndpoint("https://wns2-par02p.notify.windows.com/w/?token=x")).toBe(true)
		expect(isAllowedPushEndpoint("https://web.push.apple.com/x")).toBe(true)
		expect(isAllowedPushEndpoint("http://fcm.googleapis.com/fcm/send/x")).toBe(false)
		expect(isAllowedPushEndpoint("https://evil.example.com/fcm.googleapis.com")).toBe(false)
		expect(isAllowedPushEndpoint("https://fcm.googleapis.com.evil.com/x")).toBe(false)
		expect(isAllowedPushEndpoint("not a url")).toBe(false)
	})

	it("shortens long previews", () => {
		expect(truncatePushPreview("  hi \n there ")).toBe("hi there")
		const long = "a".repeat(200)
		const short = truncatePushPreview(long)
		expect(short.length).toBe(120)
		expect(short.endsWith("…")).toBe(true)
	})
})
