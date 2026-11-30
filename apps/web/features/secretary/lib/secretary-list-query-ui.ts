/**
 * Maps a TanStack Query result into list UI flags so failed cold loads are not
 * painted as an empty queue (missing badge + empty copy).
 */
export function secretaryListQueryUi(query: {
	isPending: boolean
	isFetching: boolean
	isError: boolean
	data: unknown
	refetch: () => unknown
}): {
	loading: boolean
	error: boolean
	onRetry: () => void
} {
	const hasData = query.data !== null && query.data !== undefined
	return {
		loading: query.isPending || (query.isFetching && !hasData),
		error: query.isError && !hasData,
		onRetry: () => {
			void query.refetch()
		},
	}
}
