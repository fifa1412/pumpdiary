export const PHOTO_KINDS = ["title", "session_score", "other"] as const;
export type PhotoKind = (typeof PHOTO_KINDS)[number];

export function isPhotoKind(value: unknown): value is PhotoKind {
  return typeof value === "string" && PHOTO_KINDS.some((kind) => kind === value);
}

export type PlayerPhoto = {
  id: number;
  kind: PhotoKind;
  description: string | null;
  /** YYYY-MM-DD, or null when the date is unknown. */
  taken_on: string | null;
  image_path: string;
  imageUrl: string | null;
};
