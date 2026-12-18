import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ChevronRight,
  Image as ImageIcon,
  Images,
  Inbox,
  Layout,
  Mail,
  MailX,
  Newspaper,
  PenLine,
  Quote,
  Send,
} from "lucide-react";
import { CalmPageHeader, CalmStat } from "@/components/admin/calm-house/CalmHouse";

type Counts = {
  posts: number;
  galleryImages: number;
  mediaFiles: number;
  unreadMessages: number | null;
  testimonialsToReview: number;
};

type Card = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  meta?: string;
  mailOnly?: boolean;
  superOnly?: boolean;
};

function plural(n: number, one: string, many: string) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

export function ContentHubClient({
  counts,
  canMail,
  canFounderNote,
}: {
  counts: Counts;
  canMail: boolean;
  canFounderNote: boolean;
}) {
  const cards: Card[] = [
    {
      href: "/admin/content/blog",
      title: "Journal",
      description: "Stories, bridal diaries and studio news.",
      icon: Newspaper,
      meta: plural(counts.posts, "post", "posts"),
    },
    {
      href: "/admin/content/pages",
      title: "Pages",
      description: "Copy, images and sections for every public page.",
      icon: Layout,
    },
    {
      href: "/admin/content/email-templates/founder-note",
      title: "Founder’s note",
      description: "The letter from Prudent.",
      icon: PenLine,
      superOnly: true,
    },
    {
      href: "/admin/gallery",
      title: "Gallery",
      description: "Stills and film for Atelier, Bridal and Kids. Drag to reorder.",
      icon: Images,
      meta: plural(counts.galleryImages, "picture", "pictures"),
    },
    {
      href: "/admin/content/media",
      title: "Media",
      description: "All uploaded pictures and videos.",
      icon: ImageIcon,
      meta: plural(counts.mediaFiles, "file", "files"),
    },
    {
      href: "/admin/content/email-templates",
      title: "Email templates",
      description: "Receipts, reminders and welcomes.",
      icon: Mail,
      mailOnly: true,
    },
    {
      href: "/admin/content/send-email",
      title: "Send email",
      description: "Write once, send to a list.",
      icon: Send,
      mailOnly: true,
    },
    {
      href: "/admin/content/messages",
      title: "Messages",
      description: "Contact form and website messages.",
      icon: Inbox,
      meta: counts.unreadMessages != null ? `${counts.unreadMessages} unread` : undefined,
      mailOnly: true,
    },
    {
      href: "/admin/reviews?tab=testimonials",
      title: "Testimonials",
      description: "What clients say, shown on the site.",
      icon: Quote,
      meta: counts.testimonialsToReview > 0 ? `${counts.testimonialsToReview} to review` : undefined,
    },
    {
      href: "/admin/content/unsubscribes",
      title: "Unsubscribes",
      description: "Who asked not to get emails.",
      icon: MailX,
      mailOnly: true,
    },
  ];

  const visible = cards.filter((c) => (!c.mailOnly || canMail) && (!c.superOnly || canFounderNote));

  return (
    <div className="space-y-6">
      <CalmPageHeader
        title="Content"
        subtitle="Everything clients read on the website and in their inbox."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <CalmStat label="Journal posts" value={counts.posts.toLocaleString()} />
        <CalmStat label="Gallery pictures" value={counts.galleryImages.toLocaleString()} />
        <CalmStat label="Media files" value={counts.mediaFiles.toLocaleString()} />
        {counts.unreadMessages != null ? (
          <CalmStat label="Unread messages" value={counts.unreadMessages.toLocaleString()} />
        ) : (
          <CalmStat label="Testimonials to review" value={counts.testimonialsToReview.toLocaleString()} />
        )}
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" role="list">
        {visible.map((card) => {
          const Icon = card.icon;
          return (
            <li
              key={card.href}
              className="calm-card card-surface relative flex min-h-[132px] flex-col rounded-2xl p-5"
            >
              <div className="flex items-start gap-3">
                <span
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sand/30 text-choc"
                  aria-hidden
                >
                  <Icon className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={card.href}
                    className="font-display text-2xl font-semibold leading-tight text-choc after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none"
                  >
                    {card.title}
                  </Link>
                  {card.meta ? (
                    <p className="mt-0.5 font-sans text-xs font-medium text-nut">{card.meta}</p>
                  ) : null}
                </div>
              </div>
              <p className="mt-3 flex-1 font-sans text-sm leading-snug text-text-mid">{card.description}</p>
              <span className="mt-3 inline-flex items-center gap-1 self-end font-sans text-13px text-text-mid">
                Open
                <span className="pill-chevron h-7 w-7" aria-hidden>
                  <ChevronRight className="h-4 w-4" />
                </span>
              </span>
            </li>
          );
        })}
      </ul>

      <p className="font-sans text-13px text-text-mid">
        Global logos and brand pictures are in{" "}
        <Link href="/admin/settings/appearance" className="text-choc underline underline-offset-2 hover:text-ink">
          Settings, Appearance
        </Link>
        .
      </p>
    </div>
  );
}
