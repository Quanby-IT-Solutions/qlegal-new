"use client"

import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

export function EnpBionoteCard() {
	return (
		<Card>
			<CardHeader>
				<CardTitle>Bionote</CardTitle>
				<CardDescription>Introduce yourself to clients seeking an e-consultation.</CardDescription>
			</CardHeader>
			<CardContent>
				<form onSubmit={event => event.preventDefault()} className="space-y-2">
					<Label htmlFor="enp-bionote">Short professional biography</Label>
					<Textarea
						id="enp-bionote"
						name="bionote"
						rows={6}
						className="min-h-40 resize-y"
						aria-describedby="enp-bionote-hint"
						placeholder="Graduated from [law school] in [year] and was admitted to the Philippine Bar in [year]. Practice areas include [areas of law]."
					/>
					<p id="enp-bionote-hint" className="text-muted-foreground text-xs leading-relaxed">
						Include your law school, graduation year, year of Bar admission, and practice areas.
						Keep it brief and write in the third person.
					</p>
				</form>
			</CardContent>
		</Card>
	)
}
