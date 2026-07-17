import { Alert, AlertDescription, AlertTitle } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"

export function FallbackAlert({ message, onRetry }: { message?: string; onRetry: () => void }) {
	return (
		<Alert variant="destructive">
			<AlertTitle>We could not produce a reliable result</AlertTitle>
			<AlertDescription className="space-y-3">
				<p>{message ?? "Check your input and try again."} AI assist only, not legal advice.</p>
				<Button type="button" size="sm" variant="outline" onClick={onRetry}>
					Try again
				</Button>
			</AlertDescription>
		</Alert>
	)
}
