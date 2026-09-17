import { toast } from "./toast";

/** Native share sheet where available (WhatsApp etc.), otherwise copy the link. */
export async function shareLink(title: string, path: string) {
  const url = new URL(path, window.location.origin).toString();
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
      return;
    }
    await navigator.clipboard.writeText(url);
    toast("Link copied. Share it on WhatsApp.");
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return;
    toast("Couldn't share right now. Copy the link from your browser instead.");
  }
}
