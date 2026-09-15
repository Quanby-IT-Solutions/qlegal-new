import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"

const DISCLAIMER = "AI assist only, not legal advice."

export function DisclaimerBanner({ result = false }: { result?: boolean }) {
	return (
		<Alert className="bg-muted/40">
			<AlertTitle>{result ? "Review before using" : "Important"}</AlertTitle>
			<AlertDescription>{DISCLAIMER}</AlertDescription>
		</Alert>
	)
}
