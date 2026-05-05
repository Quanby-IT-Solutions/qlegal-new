"use client"

import * as React from "react"

import { Logo } from "@/core/components/logo"
import { Button } from "@/core/components/ui/button"
import { SSOModal } from "@/features/auth/components/sso-modal"

export function PublicNav() {
	const [ssoOpen, setSsoOpen] = React.useState(false)

	return (
		<>
			<header className="bg-background/95 supports-backdrop-filter:bg-background/60 sticky top-0 z-40 border-b backdrop-blur">
				<div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
					<Logo href="/" size="default" />
					<div className="ml-auto flex items-center gap-2">
						<Button variant="ghost" size="sm" onClick={() => setSsoOpen(true)}>
							Sign In
						</Button>
						<Button size="sm" onClick={() => setSsoOpen(true)}>
							Get Started
						</Button>
					</div>
				</div>
			</header>
			<SSOModal open={ssoOpen} onOpenChange={setSsoOpen} />
		</>
	)
}
