"use client";

import { ImageIcon, Loader2, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IMAGE_INPUT_ACCEPT, isAcceptedImage, prepareImage, todayLocalDate, validCalendarDate } from "@/lib/images/prepare-image";
import { readCaptureDate } from "@/lib/scores/capture-date";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { PHOTO_KINDS, type PhotoKind } from "./types";

const MAX_DESCRIPTION = 500;
/** General photos keep more detail than score screenshots. */
const MAX_PHOTO_SIDE = 2400;
const FIELD_CLASS = "w-full rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function PhotoUploadForm() {
  const t = useTranslations("photos");
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const pickRequest = useRef(0);
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [kind, setKind] = useState<PhotoKind>("other");
  const [description, setDescription] = useState("");
  const [takenOn, setTakenOn] = useState("");
  /** Whether the date came from the photo; null before a photo is picked. */
  const [dateFound, setDateFound] = useState<boolean | null>(null);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fileError, setFileError] = useState("");
  const [formError, setFormError] = useState("");

  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  function clearImage() {
    pickRequest.current += 1;
    setImage(null);
    setPreviewUrl("");
    setTakenOn("");
    setDateFound(null);
    setIsPreparing(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFileError("");
    setFormError("");
    if (!file) return;
    if (!isAcceptedImage(file)) {
      clearImage();
      setFileError(t("validation.imageType"));
      return;
    }
    const request = ++pickRequest.current;
    setImage(null);
    setPreviewUrl("");
    setIsPreparing(true);
    try {
      // The date is read from the original file; the WebP copy has no EXIF.
      const [captureDate, prepared] = await Promise.all([readCaptureDate(file), prepareImage(file, MAX_PHOTO_SIDE)]);
      if (request !== pickRequest.current) return;
      const usable = captureDate && captureDate <= todayLocalDate() ? captureDate : "";
      setTakenOn(usable);
      setDateFound(Boolean(usable));
      setImage(prepared);
      setPreviewUrl(URL.createObjectURL(prepared));
    } catch {
      if (request !== pickRequest.current) return;
      clearImage();
      setFileError(t("validation.imageProcessing"));
    } finally {
      if (request === pickRequest.current) setIsPreparing(false);
    }
  }

  const dateError = !takenOn ? ""
    : !validCalendarDate(takenOn) ? t("validation.dateInvalid")
      : takenOn > todayLocalDate() ? t("validation.dateFuture") : "";
  const descriptionError = description.trim().length > MAX_DESCRIPTION ? t("validation.descriptionLength") : "";

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError("");
    if (!image) {
      setFileError(t("validation.fileRequired"));
      fileInput.current?.focus();
      return;
    }
    if (dateError || descriptionError) return;

    setIsSubmitting(true);
    const supabase = createClient();
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        setFormError(t("errors.sessionExpired"));
        return;
      }
      const path = `${authData.user.id}/${crypto.randomUUID()}.webp`;
      const { error: uploadError } = await supabase.storage
        .from("player-photos")
        .upload(path, image, { contentType: "image/webp", upsert: false });
      if (uploadError) {
        setFormError(t("errors.upload"));
        return;
      }
      const { error: insertError } = await supabase.from("player_photos").insert({
        user_id: authData.user.id,
        kind,
        description: description.trim() || null,
        taken_on: takenOn || null,
        image_path: path,
      });
      if (insertError) {
        // Don't leave a file behind that no row points at.
        await supabase.storage.from("player-photos").remove([path]);
        setFormError(t("errors.upload"));
        return;
      }
      toast.success(t("upload.uploaded"));
      clearImage();
      setDescription("");
      setKind("other");
      router.refresh();
    } catch {
      setFormError(t("errors.upload"));
    } finally {
      setIsSubmitting(false);
    }
  }

  const busy = isPreparing || isSubmitting;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="font-display text-xl">{t("upload.heading")}</CardTitle>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} noValidate className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <Label htmlFor="photo-file">{t("upload.file")}</Label>
            <Input ref={fileInput} id="photo-file" type="file" accept={IMAGE_INPUT_ACCEPT}
              disabled={busy} onChange={onFileChange}
              aria-describedby={fileError ? "photo-file-error" : "photo-file-help"}
              aria-invalid={!!fileError} />
            <p id="photo-file-help" className="text-sm text-muted-foreground">{t("upload.fileHelp")}</p>
            {fileError ? <p id="photo-file-error" role="alert" className="text-sm text-destructive">{fileError}</p> : null}
            {isPreparing ? (
              <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 aria-hidden="true" className="size-4 animate-spin" />{t("upload.resizing")}
              </p>
            ) : null}
            {previewUrl ? (
              <div className="relative w-fit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={previewUrl} alt="" className="max-h-64 max-w-full rounded-md border object-contain" />
                <Button type="button" variant="secondary" size="icon" onClick={clearImage} disabled={isSubmitting}
                  aria-label={t("upload.remove")} title={t("upload.remove")} className="absolute right-2 top-2 size-7">
                  <X aria-hidden="true" />
                </Button>
              </div>
            ) : !isPreparing ? (
              <div className="grid h-40 place-items-center rounded-md border border-dashed text-muted-foreground">
                <ImageIcon aria-hidden="true" className="size-8" />
              </div>
            ) : null}
          </div>

          <div className="space-y-5">
            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">{t("upload.kind")}</legend>
              <div className="flex flex-wrap gap-2">
                {PHOTO_KINDS.map((option) => (
                  <label key={option} className={cn(
                    "cursor-pointer rounded-full border px-4 py-1.5 text-sm transition-colors has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/50",
                    kind === option ? "border-primary bg-primary font-semibold text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}>
                    <input type="radio" name="kind" value={option} checked={kind === option}
                      onChange={() => setKind(option)} disabled={isSubmitting} className="sr-only" />
                    {t(`kinds.${option}`)}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="space-y-2">
              <Label htmlFor="photo-taken-on">{t("upload.takenOn")}</Label>
              <Input id="photo-taken-on" type="date" value={takenOn} max={todayLocalDate()}
                onChange={(event) => setTakenOn(event.target.value)} disabled={isSubmitting}
                aria-describedby="photo-taken-on-help" aria-invalid={!!dateError} className="w-fit" />
              <p id="photo-taken-on-help" className={cn("text-sm", dateError ? "text-destructive" : "text-muted-foreground")}>
                {dateError || (dateFound === true ? t("upload.takenOnFound") : dateFound === false ? t("upload.takenOnMissing") : "")}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="photo-description">{t("upload.description")}</Label>
              <textarea id="photo-description" rows={3} value={description} maxLength={MAX_DESCRIPTION + 50}
                onChange={(event) => setDescription(event.target.value)} disabled={isSubmitting}
                aria-invalid={!!descriptionError}
                className={cn(FIELD_CLASS, "min-h-20 py-2")} />
              <div className="flex justify-between gap-2 text-xs">
                <span className="text-destructive">{descriptionError}</span>
                <span className="tabular-nums text-muted-foreground">{description.trim().length}/{MAX_DESCRIPTION}</span>
              </div>
            </div>

            {formError ? <p role="alert" className="text-sm text-destructive">{formError}</p> : null}
            <Button type="submit" disabled={busy} className="w-full sm:w-auto">
              {isSubmitting ? <><Loader2 aria-hidden="true" className="animate-spin" />{t("upload.submitting")}</> : t("upload.submit")}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
