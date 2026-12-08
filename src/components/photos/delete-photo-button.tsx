"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

export function DeletePhotoButton({ photoId, imagePath }: { photoId: number; imagePath: string }) {
  const t = useTranslations("photos.delete");
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    else if (!open && element.open) element.close();
  }, [open]);

  async function confirm() {
    setBusy(true);
    setError("");
    const supabase = createClient();
    try {
      const { error: deleteError } = await supabase.from("player_photos").delete().eq("id", photoId);
      if (deleteError) {
        setError(t("error"));
        return;
      }
      // The row is gone either way; a leftover file is only storage, never shown.
      await supabase.storage.from("player-photos").remove([imagePath]);
      setOpen(false);
      toast.success(t("deleted"));
      router.refresh();
    } catch {
      setError(t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="icon" onClick={() => setOpen(true)}
        aria-label={t("button")} title={t("button")}
        className="size-7 border-destructive/60 text-destructive hover:bg-destructive/10 hover:text-destructive">
        <Trash2 aria-hidden="true" />
      </Button>
      <dialog
        ref={dialog}
        aria-labelledby={`delete-photo-${photoId}`}
        onCancel={(event) => {
          if (busy) event.preventDefault();
        }}
        onClose={() => setOpen(false)}
        className="fixed inset-0 m-auto w-[min(26rem,calc(100%-2rem))] rounded-lg border bg-background p-6 text-foreground shadow-lg backdrop:bg-black/60"
      >
        <div className="space-y-4">
          <h2 id={`delete-photo-${photoId}`} className="text-lg font-semibold">{t("title")}</h2>
          <p className="text-sm text-muted-foreground">{t("body")}</p>
          {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>{t("cancel")}</Button>
            <Button type="button" variant="destructive" onClick={confirm} disabled={busy}>
              {busy ? <><Loader2 aria-hidden="true" className="animate-spin" />{t("deleting")}</> : t("confirm")}
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}
