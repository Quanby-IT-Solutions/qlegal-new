import Link from "next/link"

import { Button } from "@/core/components/ui/button"

export function SecretaryForbidden() {
	return (
		<main className="flex min-h-screen items-center justify-center p-6">
			<div className="max-w-md space-y-3 text-center">
				<h1 className="text-2xl font-semibold">Secretary access required</h1>
				<p className="text-muted-foreground text-sm">
					This console is available only to active secretary accounts.
				</p>
				<Button render={<Link href="/dashboard" />}>Go to dashboard</Button>
			</div>
		</main>
	)
}
