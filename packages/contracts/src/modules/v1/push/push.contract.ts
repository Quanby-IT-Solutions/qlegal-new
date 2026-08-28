import { oc } from "@orpc/contract"

import {
	DeregisterPushDeviceSchema,
	PushDeviceAckSchema,
	RegisterPushDeviceSchema,
} from "./push.schema.js"

export const pushContract = {
	register: oc
		.route({
			method: "POST",
			path: "/push/devices",
			summary: "Register or refresh this device's push token (one row per device)",
			tags: ["Push"],
		})
		.input(RegisterPushDeviceSchema)
		.output(PushDeviceAckSchema),

	deregister: oc
		.route({
			method: "POST",
			path: "/push/devices/retire",
			summary: "Retire this device's push token on sign-out (idempotent)",
			tags: ["Push"],
		})
		.input(DeregisterPushDeviceSchema)
		.output(PushDeviceAckSchema),
}
