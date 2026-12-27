/** VOD bağlantısını verilen saniyeye götürür. Tanınmayan sitede bağlantı aynen kalır. */
export function vodLinkAt(url: string, timeSec?: number): string {
  if (timeSec === undefined) return url;
  let link: URL;
  try {
    link = new URL(url);
  } catch {
    return url;
  }
  const host = link.hostname.replace(/^(www|m)\./, "");
  if (host === "youtube.com" || host === "youtu.be") {
    link.searchParams.delete("start");
    link.searchParams.set("t", `${timeSec}s`);
  } else if (host === "twitch.tv") {
    const h = Math.floor(timeSec / 3600);
    const m = Math.floor((timeSec % 3600) / 60);
    link.searchParams.set("t", `${h}h${m}m${timeSec % 60}s`);
  }
  return link.toString();
}
