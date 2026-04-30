"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { SSOModal } from "@/features/auth/components/sso-modal"
import { TermsPrivacyNote } from "@/features/auth/components/terms-privacy-note"

import { GoogleIcon } from "./social-icons"

interface GoogleSignInCardProps {
	mode?: "login" | "register"
}

export function GoogleSignInCard({ mode = "login" }: GoogleSignInCardProps) {
	const [ssoOpen, setSsoOpen] = React.useState(false)

	return (
		<div className="flex w-full max-w-sm flex-col gap-6">
			<Card>
				<CardContent className="flex flex-col items-center gap-6 p-8">
					<div className="flex flex-col items-center gap-2 text-center">
						<h1 className="text-2xl font-bold">
							{mode === "register" ? "Create your account" : "Welcome back"}
						</h1>
						<p className="text-muted-foreground text-balance text-sm">
							{mode === "register"
								? "Choose your role and sign up with Google."
								: "Sign in with Google to continue to qLegal."}
						</p>
					</div>

					<Button
						size="lg"
						className="w-full gap-2"
						onClick={() => setSsoOpen(true)}
					>
						<GoogleIcon />
						Continue with Google
					</Button>
				</CardContent>
			</Card>
			<TermsPrivacyNote />
			<SSOModal open={ssoOpen} onOpenChange={setSsoOpen} />
		</div>
	)
}
