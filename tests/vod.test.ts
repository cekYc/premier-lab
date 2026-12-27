import { expect, test } from "vitest";
import { vodLinkAt } from "@/lib/domain/vod";

test.each([
  ["https://www.youtube.com/watch?v=abc", 754, "https://www.youtube.com/watch?v=abc&t=754s"],
  ["https://youtu.be/abc?t=10#bolum", 312, "https://youtu.be/abc?t=312s#bolum"],
  ["https://www.twitch.tv/videos/1", 3723, "https://www.twitch.tv/videos/1?t=1h2m3s"],
  ["https://ornek.com/video", 5, "https://ornek.com/video"],
  ["https://notyoutube.com/x", 5, "https://notyoutube.com/x"],
  ["bozuk adres", 5, "bozuk adres"],
])("%s, %d. saniye", (url, sec, expected) => {
  expect(vodLinkAt(url, sec)).toBe(expected);
});

test("zaman yoksa bağlantı aynen kalır", () => {
  expect(vodLinkAt("https://youtu.be/abc")).toBe("https://youtu.be/abc");
});
