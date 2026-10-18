import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	MarkNotificationReadInputSchema,
	NotificationReadStateSchema,
} from "./notification-read-state.schema.js"

export const notificationReadStateContract = {
	getMine: oc
		.route({
			method: "GET",
			path: "/notification-read-state/me",
			summary: "What I have already seen in the notification bell",
			tags: ["Notifications"],
		})
		.input(z.object({}).optional())
		.output(NotificationReadStateSchema),

	markAllRead: oc
		.route({
			method: "POST",
			path: "/notification-read-state/me/read-all",
			summary: "Mark everything in my notification bell as read",
			tags: ["Notifications"],
		})
		.input(z.object({}).optional())
		.output(NotificationReadStateSchema),

	markRead: oc
		.route({
			method: "POST",
			path: "/notification-read-state/me/read",
			summary: "Mark one notification as read",
			tags: ["Notifications"],
		})
		.input(MarkNotificationReadInputSchema)
		.output(NotificationReadStateSchema),
}
