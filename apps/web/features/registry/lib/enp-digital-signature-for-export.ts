export function enpDigitalSignatureForExport(
	signature:
		| {
				resolvedImageData?: string | null
				imageData?: string | null
		  }
		| null
		| undefined
): string | null {
	return signature?.resolvedImageData ?? signature?.imageData ?? null
}
