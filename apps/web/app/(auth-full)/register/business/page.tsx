import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
	title: "Talk to Sales",
	description:
		"Talk to QLegal sales about enterprise setup. Sales prepares and sends your secure application link.",
}

/** Legacy business self-signup path — Enterprise is sales-led, not account creation. */
export default function BusinessRegisterPage() {
	redirect("/talk-to-sales")
}
