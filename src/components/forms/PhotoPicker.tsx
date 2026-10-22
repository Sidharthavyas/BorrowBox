"use client";

import { useRef, useState, type DragEvent } from "react";
import { Icon } from "@/components/ui/Icon";
import { ItemArt } from "@/components/ui/ItemArt";
import { ART_CHOICES } from "@/lib/data/listings";
import { ImageUploadError } from "@/lib/images/errors";
import { imageUploader } from "@/lib/images/uploader";
import { toast } from "@/lib/toast";
import type { ArtKey, ListingImage } from "@/lib/types";
import { LIMITS } from "@/lib/validation";

interface PhotoPickerProps {
  images: ListingImage[];
  art: ArtKey;
  artChosen: boolean;
  onImagesChange: (images: ListingImage[]) => void;
  onArtChange: (art: ArtKey) => void;
  /** Existing persisted assets that must only be deleted by the listing PATCH endpoint after save. */
  preservePublicIds?: ReadonlySet<string>;
}

export function PhotoPicker({
  images,
  art,
  artChosen,
  onImagesChange,
  onArtChange,
  preservePublicIds,
}: PhotoPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(0);
  const [dragging, setDragging] = useState(false);
  const remaining = LIMITS.maxPhotos - images.length;

  const addFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    if (remaining <= 0) {
      toast(`You can add up to ${LIMITS.maxPhotos} photos.`);
      return;
    }
    const accepted = files.slice(0, remaining);
    if (files.length > remaining)
      toast(`Only the first ${remaining} photo${remaining === 1 ? "" : "s"} were added (max ${LIMITS.maxPhotos}).`);
    setBusy(accepted.length);
    const results = await Promise.allSettled(accepted.map((f) => imageUploader.upload(f)));
    setBusy(0);
    const added = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failed)
      toast(
        failed.reason instanceof ImageUploadError
          ? failed.reason.message
          : "A photo couldn't be added. Try another one.",
      );
    if (added.length) {
      onImagesChange([...images, ...added]);
      if (!failed) toast(added.length === 1 ? "Photo added" : `${added.length} photos added`);
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    void addFiles(e.dataTransfer.files);
  };

  const remove = (index: number) => {
    const image = images[index];
    onImagesChange(images.filter((_, i) => i !== index));
    if (!image.publicId || !preservePublicIds?.has(image.publicId)) {
      void imageUploader.remove(image).catch(() => toast("Photo removed locally, but cleanup will be retried later."));
    }
    toast("Photo removed");
  };

  const makeCover = (index: number) => {
    const next = [...images];
    const [picked] = next.splice(index, 1);
    onImagesChange([picked, ...next]);
  };

  return (
    <div className="field">
      <span className="field-label" id="photo-label">
        Photos <span className="hint">up to {LIMITS.maxPhotos}, or pick an illustration</span>
      </span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          if (e.target.files) void addFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {images.length === 0 && busy === 0 ? (
        <button
          type="button"
          className={`photo-drop${dragging ? " dragging" : ""}`}
          aria-describedby="photo-label"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          {artChosen ? (
            <>
              <span className="preview-art">
                <ItemArt art={art} strokeWidth={3.4} />
              </span>
              <span className="tiny strong">Tap to use a real photo instead</span>
            </>
          ) : (
            <>
              <Icon name="cam" size={26} color="var(--olive)" />
              <span className="tiny strong">Add photos of your item</span>
            </>
          )}
        </button>
      ) : (
        <div className="photo-strip" aria-label="Your photos" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          {images.map((img, i) => (
            <div className="photo-tile" key={`${i}-${img.src.slice(-16)}`}>
              {/* Local previews are data URLs; next/image adds nothing here. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.src} alt={`Photo ${i + 1}`} width={img.width} height={img.height} />
              {i === 0 ? (
                <span className="cover-tag">Cover</span>
              ) : (
                <button
                  type="button"
                  className="cover-tag"
                  style={{ border: 0 }}
                  onClick={() => makeCover(i)}
                  aria-label={`Make photo ${i + 1} the cover`}
                >
                  Set cover
                </button>
              )}
              <button type="button" className="remove" onClick={() => remove(i)} aria-label={`Remove photo ${i + 1}`}>
                <Icon name="x" size={14} color="#fff" />
              </button>
            </div>
          ))}
          {Array.from({ length: busy }, (_, i) => (
            <div className="photo-tile busy" key={`busy-${i}`} role="status" aria-label="Adding photo">
              <div className="sk" style={{ position: "absolute", inset: 0, borderRadius: 0 }} />
            </div>
          ))}
          {remaining > 0 && busy === 0 ? (
            <button type="button" className="photo-tile add" onClick={() => inputRef.current?.click()}>
              <Icon name="plus" size={20} color="var(--olive)" />
              Add photo
            </button>
          ) : null}
        </div>
      )}

      {images.length === 0 ? (
        <div className="picker mt12" role="radiogroup" aria-label="Illustration">
          {ART_CHOICES.map((a) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={artChosen && art === a}
              aria-label={`${a} illustration`}
              className={`pick${art === a ? " on" : ""}`}
              onClick={() => onArtChange(a)}
            >
              <ItemArt art={a} strokeWidth={4} className="" />
            </button>
          ))}
        </div>
      ) : (
        <p className="field-note">
          The cover photo shows in search results. Photos are validated by BorrowHere and delivered through the image
          CDN.
        </p>
      )}
    </div>
  );
}
