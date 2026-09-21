"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/ui/Icon";
import { imageUploader } from "@/lib/images/uploader";
import { toast } from "@/lib/toast";
import type { ListingImage } from "@/lib/types";

export function EvidencePicker({
  images,
  onChange,
  max = 8,
  label = "Condition photos",
}: {
  images: ListingImage[];
  onChange: (images: ListingImage[]) => void;
  max?: number;
  label?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const add = async (files: FileList | null) => {
    if (!files?.length || busy) return;
    const accepted = Array.from(files).slice(0, Math.max(0, max - images.length));
    if (!accepted.length) return toast(`You can add up to ${max} photos.`);
    setBusy(true);
    const results = await Promise.allSettled(accepted.map((file) => imageUploader.upload(file)));
    setBusy(false);
    const added = results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
    if (added.length) onChange([...images, ...added]);
    if (results.some((result) => result.status === "rejected")) toast("One or more photos could not be uploaded.");
  };

  const remove = (index: number) => {
    const image = images[index];
    onChange(images.filter((_, current) => current !== index));
    void imageUploader.remove(image).catch(() => undefined);
  };

  return (
    <div className="field">
      <span className="field-label">
        {label} <span className="hint">up to {max}</span>
      </span>
      <input
        ref={input}
        hidden
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        onChange={(event) => {
          void add(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="evidence-grid mt8">
        {images.map((image, index) => (
          <div className="evidence-thumb" key={image.publicId ?? image.src}>
            <img src={image.src} alt={`Evidence ${index + 1}`} />
            <button
              type="button"
              className="remove"
              aria-label={`Remove evidence ${index + 1}`}
              onClick={() => remove(index)}
            >
              <Icon name="x" size={13} color="#fff" />
            </button>
          </div>
        ))}
        {images.length < max ? (
          <button type="button" className="evidence-add" disabled={busy} onClick={() => input.current?.click()}>
            <Icon name="cam" size={18} /> {busy ? "Adding…" : "Add photo"}
          </button>
        ) : null}
      </div>
    </div>
  );
}
