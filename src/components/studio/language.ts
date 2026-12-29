import { createContext, useContext } from "react";
import arabic from "./ar.json";
export function translate(text: string) {
  if (/^Rendering \d+/.test(text)) return text.replace("Rendering", "تصدير");
  if (/^Encoding \d+/.test(text)) return text.replace("Encoding", "ترميز").replace("frames", "إطاراً");
  if (/^Shot \d+ of /.test(text))
    return text
      .replace("Shot", "لقطة")
      .replace(" of ", " من ")
      .replace("Local placeholder", "معاينة محلية");
  return Object.hasOwn(arabic, text) ? (arabic as Record<string, string>)[text] : text;
}
export const Language = createContext({ ar: false, tr: (s: string) => s });
export const useLanguage = () => useContext(Language);
