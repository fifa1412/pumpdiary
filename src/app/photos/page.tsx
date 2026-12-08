import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { PhotosView } from "@/components/photos/photos-view";
import { isPhotoKind, PHOTO_KINDS, type PhotoKind, type PlayerPhoto } from "@/components/photos/types";
import { createClient, getCurrentUser } from "@/lib/supabase/server";

const PHOTOS_PER_PAGE = 20;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("photos");
  return { title: t("title") };
}

export default async function PhotosPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string | string[]; page?: string | string[] }>;
}) {
  const [user, params] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) redirect("/login");

  const rawKind = Array.isArray(params.kind) ? params.kind[0] : params.kind;
  const kind = isPhotoKind(rawKind) ? rawKind : null;
  const rawPage = Array.isArray(params.page) ? params.page[0] : params.page;
  const parsedPage = rawPage && /^\d+$/.test(rawPage) ? Number(rawPage) : 1;

  const supabase = await createClient();
  // Every photo's type, for the counts on the filter.
  const { data: kindRows, error: kindError } = await supabase
    .from("player_photos")
    .select("kind")
    .eq("user_id", user.id);
  const counts = Object.fromEntries(PHOTO_KINDS.map((option) => [option, 0])) as Record<PhotoKind, number>;
  for (const row of (kindRows ?? []) as { kind: PhotoKind }[]) counts[row.kind] += 1;

  const matching = kind ? counts[kind] : (kindRows ?? []).length;
  const pages = Math.max(1, Math.ceil(matching / PHOTOS_PER_PAGE));
  const page = Math.min(Math.max(1, parsedPage), pages);

  let request = supabase
    .from("player_photos")
    .select("id, kind, description, taken_on, image_path")
    .eq("user_id", user.id);
  if (kind) request = request.eq("kind", kind);
  const { data, error } = await request
    .order("taken_on", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false })
    .range((page - 1) * PHOTOS_PER_PAGE, page * PHOTOS_PER_PAGE - 1);

  // One request signs every photo on the page.
  const rows = (data ?? []) as Omit<PlayerPhoto, "imageUrl">[];
  const { data: signed } = rows.length
    ? await supabase.storage.from("player-photos").createSignedUrls(rows.map((row) => row.image_path), 3600)
    : { data: [] };
  const urlByPath = new Map((signed ?? []).flatMap((item) => (item.path && item.signedUrl ? [[item.path, item.signedUrl] as const] : [])));
  const photos: PlayerPhoto[] = rows.map((row) => ({ ...row, imageUrl: urlByPath.get(row.image_path) ?? null }));

  return (
    <PhotosView
      photos={photos}
      failed={Boolean(kindError || error)}
      kind={kind}
      counts={counts}
      page={page}
      pages={pages}
    />
  );
}
