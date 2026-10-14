import type { Metadata } from "next"
import { redirect } from "next/navigation"

import { brand } from "@/core/brand/brand"

export const metadata: Metadata = {
	title: "Talk to Sales",
	description: `Talk to ${brand.shortName} sales about enterprise setup. Sales prepares and sends your secure application link.`,
}

/** Legacy business self-signup path — Enterprise is sales-led, not account creation. */
export default function BusinessRegisterPage() {
	redirect("/talk-to-sales")
}
