"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { LayoutGrid, FlaskConical, Gavel, BookOpen, History, Link2 } from "lucide-react"

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"

const NAV = [
  { href: "/markets", label: "Markets", icon: LayoutGrid },
  { href: "/studio", label: "Studio", icon: FlaskConical },
  { href: "/jury", label: "Jury", icon: Gavel },
]

const FOOTER_LINKS = [
  { href: "/docs", label: "Docs", icon: BookOpen },
  { href: "/changelog", label: "Changelog", icon: History },
  { href: "https://github.com/XaidenLabs/verdict", label: "GitHub", icon: Link2, external: true },
]

export function VerdictSidebar() {
  const pathname = usePathname()

  return (
    <Sidebar>
      <SidebarHeader>
        <Link href="/" className="flex items-center gap-2 px-2 py-1 font-mono text-sm font-bold tracking-tight">
          VERDICT
        </Link>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>App</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <Link href={item.href}>
                    <SidebarMenuButton isActive={pathname?.startsWith(item.href)}>
                      <item.icon />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </Link>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter>
        <SidebarMenu>
          {FOOTER_LINKS.map((item) =>
            item.external ? (
              <SidebarMenuItem key={item.href}>
                <a href={item.href} target="_blank" rel="noopener noreferrer">
                  <SidebarMenuButton>
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </a>
              </SidebarMenuItem>
            ) : (
              <SidebarMenuItem key={item.href}>
                <Link href={item.href}>
                  <SidebarMenuButton isActive={pathname === item.href}>
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </Link>
              </SidebarMenuItem>
            )
          )}
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  )
}
