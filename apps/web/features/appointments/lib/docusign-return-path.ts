const DOCUSIGN_RETURN_PATHS = ["/ien-session/docusign-return", "/quicksign/docusign-return"]

export function isDocusignEmbeddedReturnPath(pathOrUrl: string): boolean {
	const trimmed = pathOrUrl.trim()
	if (!trimmed) return false
	if (DOCUSIGN_RETURN_PATHS.some(path => trimmed.startsWith(path))) return true
	try {
		const parsed = new URL(trimmed)
		return DOCUSIGN_RETURN_PATHS.some(path => parsed.pathname === path)
	} catch {
		return false
	}
}
