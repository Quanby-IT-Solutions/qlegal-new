/** Mobile-first live session shell. Desktop (lg:) keeps the locked full-viewport split. */
export const meetingLiveShellClassName =
	"mx-[calc(50%-50vw)] flex min-h-dvh w-screen max-w-[100vw] min-w-0 flex-col overflow-x-hidden overflow-y-auto px-4 pt-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5 lg:h-dvh lg:max-h-dvh lg:overflow-hidden lg:px-8 lg:pt-6"

export const meetingLiveStageCardClassName =
	"ring-border bg-background min-h-0 min-w-0 flex-1 overflow-x-hidden rounded-xl border shadow-md lg:overflow-hidden"

export const meetingVideoSidebarGridClassName =
	"grid min-h-0 min-w-0 flex-1 grid-rows-[auto_minmax(min(50vh,28rem),1fr)] gap-0 overflow-x-hidden lg:grid-cols-[minmax(0,1fr)_minmax(19rem,22rem)] lg:grid-rows-1 lg:overflow-hidden xl:grid-cols-[minmax(0,1fr)_minmax(20rem,23rem)]"

/** Video object-fit is set per tile (cameras cover, shares contain) — do not force cover here. */
export const meetingVideoColumnClassName =
	"[&_.lk-control-bar]:bg-background/95 [&_.lk-track-toggle]:border-border [&_.lk-track-toggle]:bg-background relative flex min-h-[min(50vh,24rem)] min-w-0 flex-col overflow-hidden bg-black pt-11 lg:min-h-0 lg:pt-0 [&_.lk-chat-toggle]:rounded-md [&_.lk-chat-toggle]:text-xs [&_.lk-control-bar]:shrink-0 [&_.lk-control-bar]:gap-1 [&_.lk-control-bar]:border-t [&_.lk-control-bar]:border-white/10 [&_.lk-control-bar]:px-2 [&_.lk-control-bar]:py-2 [&_.lk-focus-layout]:h-full [&_.lk-focus-layout]:max-h-full [&_.lk-focus-layout]:min-h-0 [&_.lk-grid-layout]:h-full [&_.lk-grid-layout]:min-h-0 [&_.lk-grid-layout]:flex-1 [&_.lk-grid-layout_.lk-participant-tile]:h-full [&_.lk-grid-layout_.lk-participant-tile]:min-h-0 [&_.lk-participant-tile_video]:h-full [&_.lk-participant-tile_video]:w-full [&_.lk-track-toggle]:rounded-md [&_.lk-video-conference]:h-full [&_.lk-video-conference-inner]:h-full"

export const meetingSidebarColumnClassName =
	"bg-background border-border flex h-full min-h-[min(50vh,28rem)] min-w-0 flex-col overflow-hidden border-t px-3 py-3 lg:min-h-0 lg:border-t-0 lg:border-l"

/**
 * Compact (below lg) Meet-style shell: fixed to the visible viewport (`--live-vvh` from
 * `useLiveSessionViewportLock`, falling back to `100dvh`), no page scroll, safe-area insets.
 * Fixed rather than in-flow so ancestor `min-h-screen` (100vh = iOS large viewport) can't
 * add a scrollable gap. Desktop keeps the classes above untouched.
 */
export const meetingCompactShellClassName =
	"fixed inset-x-0 top-0 z-0 flex h-[var(--live-vvh,100dvh)] w-full min-w-0 translate-y-[var(--live-vvt,0px)] flex-col overflow-hidden overscroll-none bg-background pt-[max(0.5rem,env(safe-area-inset-top))] pr-[max(0.5rem,env(safe-area-inset-right))] pb-0 pl-[max(0.5rem,env(safe-area-inset-left))]"

export const meetingCompactStageCardClassName =
	"min-h-0 min-w-0 flex-1 overflow-hidden rounded-xl bg-black shadow-md"

export const meetingCompactVideoColumnClassName =
	"relative flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-black"

export const meetingCompactSheetClassName =
	"gap-2 rounded-t-2xl px-3 pt-12 pb-[max(0.75rem,env(safe-area-inset-bottom))] data-[side=bottom]:h-[min(85dvh,46rem)]"
