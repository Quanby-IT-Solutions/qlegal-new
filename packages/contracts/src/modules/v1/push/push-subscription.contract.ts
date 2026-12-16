import { oc } from "@orpc/contract"

import {
	PushSubscriptionInputSchema,
	PushSubscriptionResultSchema,
	PushUnsubscribeInputSchema,
} from "./push-subscription.schema.js"

const TAGS = ["Push notifications"]

export const pushSubscriptionContract = {
	subscribe: oc
		.route({
			method: "POST",
			path: "/push-subscriptions",
			summary: "Save this browser's Web Push subscription for the signed-in user",
			tags: TAGS,
		})
		.input(PushSubscriptionInputSchema)
		.output(PushSubscriptionResultSchema),

	unsubscribe: oc
		.route({
			method: "POST",
			path: "/push-subscriptions/unsubscribe",
			summary: "Remove this browser's Web Push subscription for the signed-in user",
			tags: TAGS,
		})
		.input(PushUnsubscribeInputSchema)
		.output(PushSubscriptionResultSchema),
}
