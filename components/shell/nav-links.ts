import { BookOpen, LayoutDashboard, ListOrdered, Settings, Shuffle, Swords, UserRound, UsersRound, type LucideIcon } from "lucide-react";

export interface NavLink {
  href: string;
  label: string;
  icon: LucideIcon;
}

export const MAIN_LINKS: NavLink[] = [
  { href: "/", label: "Özet", icon: LayoutDashboard },
  { href: "/matches", label: "Maçlar", icon: ListOrdered },
  { href: "/players", label: "Oyuncular", icon: UserRound },
  { href: "/lineup", label: "Dizilim", icon: Shuffle },
  { href: "/opponents", label: "Rakipler", icon: Swords },
];

export const SIDE_LINKS: NavLink[] = [
  { href: "/team", label: "Takım", icon: UsersRound },
  { href: "/settings", label: "Ayarlar", icon: Settings },
  { href: "/guide", label: "Rehber", icon: BookOpen },
];

export const isActive = (pathname: string, href: string): boolean =>
  href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
