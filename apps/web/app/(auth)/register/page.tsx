import { GoogleSignInCard } from "@/features/auth/components/google-sign-in-card"

export default function RegisterPage() {
	return (
		<section className="flex flex-1 flex-col items-center justify-center">
			<GoogleSignInCard mode="register" />
		</section>
	)
}
