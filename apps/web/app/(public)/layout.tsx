import { PublicNav } from "@/features/navigation/components/public-nav"

export default function PublicLayout({
	children,
}: Readonly<{
	children: React.ReactNode
}>) {
	return (
		<div className="flex min-h-screen flex-col">
			<PublicNav />
			<main className="flex flex-1 flex-col">{children}</main>
		</div>
	)
}
