import { auth } from "@/lib/auth";
import { isGeneralAdminRole, resolveSessionAccess } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { ContentHubClient } from "@/components/admin/content/ContentHubClient";

export default async function AdminContentHubPage() {
  const session = await auth();
  const access = session?.user ? await resolveSessionAccess(session) : null;
  // Mail pages (templates, send, messages, unsubscribes) are for general admins only.
  const canMail = Boolean(access && isGeneralAdminRole(access.role));
  // The founder's note is the Super Admin's own letter; never while she views as someone else.
  const canFounderNote = access?.role === "SUPER_ADMIN";

  const [posts, galleryImages, mediaFiles, unreadMessages, testimonialsToReview] = await Promise.all([
    prisma.blogPost.count(),
    prisma.galleryImage.count(),
    prisma.mediaItem.count(),
    canMail ? prisma.contactMessage.count({ where: { isRead: false } }) : Promise.resolve(null),
    prisma.testimonial.count({ where: { isApproved: false } }),
  ]);

  return (
    <ContentHubClient
      canMail={canMail}
      canFounderNote={canFounderNote}
      counts={{ posts, galleryImages, mediaFiles, unreadMessages, testimonialsToReview }}
    />
  );
}
