import type { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
	title: "Enterprise Account",
	description:
		"Request QLegal Enterprise firm setup. Share your firm details with sales — our team provisions your firm.",
}

/** Legacy business self-signup path — Enterprise is sales-led, not account creation. */
export default function BusinessRegisterPage() {
	redirect("/register?type=enterprise")
}
