import { redirect } from "next/navigation"

/** Tokens buy/manage UI lives on Profile; keep this path as a stable redirect. */
export default function TokensPageRedirect() {
	redirect("/profile?focus=tokens")
}
