import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	GetMyEnpReviewInputSchema,
	GetMyEnpReviewResultSchema,
	ListEnpReviewsInputSchema,
	ListEnpReviewsResultSchema,
	ListMyPendingEnpReviewsResultSchema,
	MyEnpReviewSchema,
	SubmitEnpReviewInputSchema,
} from "./enp-reviews.schema.js"

export const enpReviewsContract = {
	submit: oc
		.route({
			method: "POST",
			path: "/enp-reviews",
			summary: "Rate the ENP after an ended appointment (client, one review per appointment)",
			tags: ["ENP Reviews"],
		})
		.input(SubmitEnpReviewInputSchema)
		.output(MyEnpReviewSchema),

	getMine: oc
		.route({
			method: "GET",
			path: "/enp-reviews/mine",
			summary: "The caller's review for an appointment, if any",
			tags: ["ENP Reviews"],
		})
		.input(GetMyEnpReviewInputSchema)
		.output(GetMyEnpReviewResultSchema),

	listMyPending: oc
		.route({
			method: "GET",
			path: "/enp-reviews/pending",
			summary: "Ended appointments the caller can still rate, plus ones already rated",
			tags: ["ENP Reviews"],
		})
		.input(z.object({}).optional())
		.output(ListMyPendingEnpReviewsResultSchema),

	listForEnp: oc
		.route({
			method: "GET",
			path: "/enp-reviews/enp",
			summary: "Rating summary and recent client reviews for an ENP",
			tags: ["ENP Reviews"],
		})
		.input(ListEnpReviewsInputSchema)
		.output(ListEnpReviewsResultSchema),
}
