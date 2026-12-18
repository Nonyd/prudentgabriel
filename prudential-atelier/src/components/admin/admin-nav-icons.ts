import type { LucideIcon } from "lucide-react";
import {
  Activity,
  AreaChart,
  AlertTriangle,
  BarChart3,
  Briefcase,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Images,
  Inbox,
  Percent,
  Image as ImageIcon,
  Layout,
  LayoutDashboard,
  MessageSquare,
  Mail,
  Newspaper,
  Lock,
  Package,
  Palette,
  Receipt,
  Scissors,
  Search,
  Settings,
  Share2,
  ShoppingBag,
  TrendingUp,
  Truck,
  Ticket,
  UserCircle,
  UserRoundCog,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";
import type { AdminNavItemDef, AdminNavSectionDef } from "@/lib/admin-route-access";

/** One icon per menu entry, shared by the desktop sidebar and the phone tab bar. */
export const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: LayoutDashboard,
  orders: ShoppingBag,
  quote: Truck,
  refund: AlertTriangle,
  consultations: CalendarDays,
  enquiries: Inbox,
  consultants: UserCircle,
  atelier: Scissors,
  alterations: Scissors,
  quotations: FileText,
  invoices: Receipt,
  payments: Wallet,
  transfers: Wallet,
  bank: Wallet,
  reports: BarChart3,
  traffic: AreaChart,
  clients: UserCircle,
  referrals: Users,
  staff: Users,
  attendance: ClipboardCheck,
  performance: TrendingUp,
  products: Package,
  collections: Layout,
  media: ImageIcon,
  guide: FileText,
  coupons: Ticket,
  sales: Percent,
  shipping: Truck,
  sizing: Package,
  content: Layout,
  journal: Newspaper,
  reviews: MessageSquare,
  gallery: Images,
  careers: Briefcase,
  applications: FileText,
  messages: MessageSquare,
  templates: Mail,
  "send-email": Mail,
  unsubscribes: Mail,
  appearance: Palette,
  seo: Search,
  pages: FileText,
  social: Share2,
  jobs: Activity,
  "sys-emails": Mail,
  checkouts: ShoppingBag,
  logs: Activity,
  errors: AlertTriangle,
  settings: Settings,
  email: Mail,
  notifications: Mail,
  developer: Lock,
  users: UserRoundCog,
  roles: UserRoundCog,
  store: Warehouse,
  "store-items": Package,
  "store-book": FileText,
  "store-opening": ClipboardCheck,
};

export function iconFor(item: AdminNavItemDef): LucideIcon {
  return NAV_ICONS[item.icon] ?? Layout;
}

/** Shorter names where the menu label won't fit under a tab icon. */
const SHORT_LABELS: Record<string, string> = {
  "/admin": "Home",
  "/admin/orders": "Orders",
  "/admin/bespoke": "Pipeline",
  "/admin/consultations": "Bookings",
  "/admin/payments": "Payments",
  "/admin/store": "Store",
};

export function tabLabel(item: AdminNavItemDef): string {
  return SHORT_LABELS[item.href] ?? item.label;
}

/**
 * The phone tab bar. With something this account may create, a gold "+" sits in the middle with
 * Home and one tab before it and one tab and More after it; otherwise Home plus three sections.
 * Everything else is under More.
 */
const TAB_PRIORITY = [
  "/admin/orders",
  "/admin/bespoke",
  "/admin/clients",
  "/admin/consultations",
  "/admin/payments",
  "/admin/store",
  "/admin/products",
];

const TAB_PRIORITY_WITH_CREATE = ["/admin/bespoke", "/admin/clients", ...TAB_PRIORITY];

/** What "+" offers: each shows only when the account can open the section it belongs to. */
const CREATE_ACTIONS = [
  { section: "/admin/bespoke", href: "/admin/bespoke?new=1", label: "New commission" },
  { section: "/admin/clients", href: "/admin/clients/new", label: "New client" },
  { section: "/admin/quotations", href: "/admin/quotations/new", label: "Quotation" },
  { section: "/admin/invoices", href: "/admin/invoices/new", label: "Invoice" },
];

export function splitTabs(sections: AdminNavSectionDef[]) {
  const all = sections.flatMap((s) => s.items);
  const available = new Map(all.map((i) => [i.href, i]));
  const create = CREATE_ACTIONS.filter((a) => available.has(a.section)).map((a) => ({
    ...a,
    item: available.get(a.section)!,
  }));
  const picked = create.length
    ? [...new Set(TAB_PRIORITY_WITH_CREATE)].filter((h) => available.has(h)).slice(0, 2)
    : TAB_PRIORITY.filter((h) => available.has(h)).slice(0, 3);
  const tabs = [available.get("/admin"), ...picked.map((h) => available.get(h))].filter(
    (i): i is AdminNavItemDef => Boolean(i),
  );
  const inTabs = new Set(tabs.map((t) => t.href));
  const more = sections
    .map((s) => ({ ...s, items: s.items.filter((i) => !inTabs.has(i.href)) }))
    .filter((s) => s.items.length > 0);
  return { tabs, more, create };
}
