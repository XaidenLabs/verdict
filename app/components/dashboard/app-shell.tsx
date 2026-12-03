import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar"
import { VerdictSidebar } from "@/components/dashboard/verdict-sidebar"
import { WalletButton } from "@/components/wallet-button"

export function AppShell({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: React.ReactNode
}) {
  return (
    <SidebarProvider>
      <VerdictSidebar />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-16 items-center gap-3 border-b bg-background px-4 sm:px-6">
          <SidebarTrigger aria-label="Toggle navigation" />
          <h1 className="truncate text-lg font-semibold">{title}</h1>
          <div className="ml-auto flex items-center gap-2">
            <WalletButton />
          </div>
        </header>

        <main className="flex flex-1 flex-col gap-6 p-4 sm:p-6">
          {description && (
            <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
          )}
          {children}
        </main>
      </SidebarInset>
    </SidebarProvider>
  )
}
