"use client";

import { useLocale, useTranslations } from "next-intl";
import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";

import { ScreenshotLightbox } from "@/components/scores/screenshot-lightbox";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { DeletePhotoButton } from "./delete-photo-button";
import { PhotoUploadForm } from "./photo-upload-form";
import { PHOTO_KINDS, type PhotoKind, type PlayerPhoto } from "./types";

export function PhotosView({
  photos, failed, kind, counts, page, pages,
}: {
  photos: PlayerPhoto[];
  failed: boolean;
  /** Active type filter; null for every type. */
  kind: PhotoKind | null;
  counts: Record<PhotoKind, number>;
  page: number;
  pages: number;
}) {
  const t = useTranslations("photos");
  const tc = useTranslations("common");
  const locale = useLocale();
  const [zoomed, setZoomed] = useState<{ id: number; src: string } | null>(null);
  const zoomTrigger = useRef<HTMLButtonElement>(null);
  const total = PHOTO_KINDS.reduce((sum, option) => sum + counts[option], 0);

  function href(nextKind: PhotoKind | null, nextPage = 1) {
    const params = new URLSearchParams();
    if (nextKind) params.set("kind", nextKind);
    if (nextPage > 1) params.set("page", String(nextPage));
    const search = params.toString();
    return search ? `/photos?${search}` : "/photos";
  }

  const filters: { value: PhotoKind | null; label: string; count: number }[] = [
    { value: null, label: t("list.all"), count: total },
    ...PHOTO_KINDS.map((option) => ({ value: option, label: t(`kinds.${option}`), count: counts[option] })),
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-8 px-4 py-10 sm:py-12">
      <h1 className="font-display text-3xl font-bold">{t("title")}</h1>
      <PhotoUploadForm />

      <section aria-labelledby="photos-heading" className="space-y-5">
        <h2 id="photos-heading" className="font-display text-2xl font-bold">{t("list.heading")}</h2>
        <nav aria-label={t("list.filterLabel")} className="flex flex-wrap gap-2">
          {filters.map((filter) => {
            const active = filter.value === kind;
            return (
              <Link key={filter.value ?? "all"} href={href(filter.value)} aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm transition-colors",
                  "focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                  active ? "border-primary bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}>
                {filter.label}
                <span className="font-numeric tabular-nums opacity-80">{filter.count.toLocaleString(locale)}</span>
              </Link>
            );
          })}
        </nav>

        {failed ? (
          <p role="alert" className="text-sm text-destructive">{tc("errors.generic")}</p>
        ) : photos.length === 0 && kind ? (
          <p className="text-muted-foreground">{t("list.noMatches")}</p>
        ) : photos.length === 0 ? (
          <Card>
            <CardHeader><CardTitle className="font-display text-xl">{t("list.empty")}</CardTitle></CardHeader>
          </Card>
        ) : (
          <ul className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            {photos.map((photo) => {
              const date = photo.taken_on
                ? new Date(`${photo.taken_on}T00:00:00Z`).toLocaleDateString(locale, {
                  timeZone: "UTC", year: "numeric", month: "short", day: "numeric",
                })
                : t("list.noDate");
              return (
                <li key={photo.id}>
                  <Card className="flex h-full flex-col gap-0 overflow-hidden p-0">
                    <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden bg-muted/60">
                      {photo.imageUrl ? (
                        <button type="button" aria-label={t("list.preview")} aria-haspopup="dialog"
                          onClick={(event) => {
                            zoomTrigger.current = event.currentTarget;
                            setZoomed({ id: photo.id, src: photo.imageUrl! });
                          }}
                          className="absolute inset-0 h-full w-full cursor-zoom-in focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-ring/70">
                          <Image src={photo.imageUrl} alt="" fill unoptimized
                            sizes="(min-width: 1280px) 20vw, (min-width: 768px) 33vw, 50vw" className="object-cover" />
                        </button>
                      ) : null}
                      <span className="pointer-events-none absolute left-2 top-2 rounded-full bg-background/90 px-2.5 py-0.5 text-xs font-semibold">
                        {t(`kinds.${photo.kind}`)}
                      </span>
                    </div>
                    <CardContent className="flex flex-1 flex-col gap-2 px-3 pb-3 pt-3">
                      {photo.description ? (
                        <p title={photo.description} className="line-clamp-3 whitespace-pre-line break-words text-sm">{photo.description}</p>
                      ) : null}
                      <div className="mt-auto flex items-center justify-between gap-2">
                        <p className="text-sm text-muted-foreground">{date}</p>
                        <DeletePhotoButton photoId={photo.id} imagePath={photo.image_path} />
                      </div>
                    </CardContent>
                  </Card>
                  {zoomed?.id === photo.id ? (
                    <ScreenshotLightbox open src={zoomed.src} alt={t("list.preview")} closeLabel={t("list.closePreview")}
                      onClose={() => setZoomed(null)} triggerRef={zoomTrigger} />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}

        {!failed && pages > 1 ? (
          <nav aria-label={t("pagination.label")} className="flex items-center justify-center gap-2">
            {page > 1 ? (
              <Button variant="outline" size="sm" asChild><Link href={href(kind, page - 1)}>{t("pagination.previous")}</Link></Button>
            ) : <Button variant="outline" size="sm" disabled>{t("pagination.previous")}</Button>}
            <span className="font-numeric text-sm text-muted-foreground">{t("pagination.page", { page, total: pages })}</span>
            {page < pages ? (
              <Button variant="outline" size="sm" asChild><Link href={href(kind, page + 1)}>{t("pagination.next")}</Link></Button>
            ) : <Button variant="outline" size="sm" disabled>{t("pagination.next")}</Button>}
          </nav>
        ) : null}
      </section>
    </div>
  );
}
