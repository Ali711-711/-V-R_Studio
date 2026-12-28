export async function upload(file: File) {
  if (file.size > 256 * 1024 * 1024) throw Error("Select a file up to 256 MiB.");
  const ext =
    file.name
      .split(".")
      .pop()
      ?.toLowerCase()
      .replace(/^jpeg$/, "jpg") || "";
  const response = await fetch("/api/media", {
    method: "POST",
    headers: { "x-media-format": ext },
    body: file,
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error);
  return data.id as string;
}
export function probe(file: File, isVideo: boolean) {
  const element = document.createElement(isVideo ? "video" : "audio");
  const src = URL.createObjectURL(file);
  element.preload = "metadata";
  return new Promise<number>((resolve, reject) => {
    const timeout = setTimeout(() => finish(false), 12000);
    function finish(ok: boolean) {
      clearTimeout(timeout);
      element.onloadedmetadata = element.onerror = null;
      const d = element.duration;
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(src);
      if (ok && Number.isFinite(d) && d >= 0.1) resolve(Math.floor(d * 10) / 10);
      else reject(Error("Cannot preview this codec. Try H.264 MP4 or WAV audio."));
    }
    element.onloadedmetadata = () => finish(true);
    element.onerror = () => finish(false);
    element.src = src;
  });
}
