import { googleFailure } from "./google.ts";
import { lookup } from "node:dns/promises";
import { get } from "node:https";
import { isIP } from "node:net";
import { HttpsProxyAgent } from "https-proxy-agent";
import type { IncomingMessage } from "node:http";

export function publicV4(ip: string) {
  const [a, b] = ip.split(".").map(Number);
  return (
    isIP(ip) === 4 &&
    a !== 0 &&
    a !== 10 &&
    a !== 127 &&
    a < 224 &&
    !(a === 100 && b >= 64 && b <= 127) &&
    !(a === 169 && b === 254) &&
    !(a === 172 && b >= 16 && b <= 31) &&
    !(a === 192 && [0, 2, 88, 168].includes(b)) &&
    !(a === 198 && [18, 19, 51].includes(b)) &&
    !(a === 203 && b === 0)
  );
}
export function publicUrl(value: string) {
  const u = new URL(value);
  if (
    u.protocol !== "https:" ||
    u.port ||
    u.username ||
    u.password ||
    !u.hostname.includes(".") ||
    u.hostname.includes(":") ||
    u.hostname.endsWith(".local") ||
    (isIP(u.hostname) && !publicV4(u.hostname))
  )
    throw Error("Use a public HTTPS address.");
  return u;
}
const trustedProxyHost =
  /(^|\.)(github\.com|githubusercontent\.com|remotion\.dev|motioncanvas\.io|gsap\.com|lottiefiles\.com|easings\.net|higgsfield\.ai|klingai\.com|ai\.google\.dev|googleapis\.com|runwayml\.com)$/;
export async function download(
  value: string,
  limit: number,
  signal: AbortSignal,
  googleKey?: string,
  redirects = 0,
): Promise<Buffer> {
  const u = publicUrl(value);
  if (redirects > 4) throw Error("Too many redirects");
  const { address } = await lookup(u.hostname, { family: 4 });
  if (!publicV4(address)) throw Error("Local addresses are not supported.");
  const proxy =
    process.env.HTTPS_PROXY && trustedProxyHost.test(u.hostname)
      ? new HttpsProxyAgent(process.env.HTTPS_PROXY)
      : null;
  const response = await new Promise<IncomingMessage>((resolve, reject) => {
    // Pin direct connections to the checked IP. Only known documentation and
    // vendor hosts may go through an operator-configured HTTPS proxy.
    const request = get(
      {
        hostname: proxy ? u.hostname : address,
        servername: u.hostname,
        agent: proxy ?? false,
        path: u.pathname + u.search,
        signal,
        headers: {
          host: u.hostname,
          "user-agent": "VR-Studio/4",
          "accept-encoding": "identity",
          ...(googleKey && u.hostname === "generativelanguage.googleapis.com"
            ? { "x-goog-api-key": googleKey }
            : {}),
        },
      },
      resolve,
    );
    request.once("error", reject);
  });
  if (
    response.statusCode &&
    response.statusCode >= 300 &&
    response.statusCode < 400 &&
    response.headers.location
  ) {
    response.destroy();
    return download(new URL(response.headers.location, u).href, limit, signal, undefined, redirects + 1);
  }
  if (googleKey && u.hostname === "generativelanguage.googleapis.com" && response.statusCode !== 200) {
    const parts: Buffer[] = [];
    let length = 0;
    for await (const chunk of response) {
      length += chunk.length;
      if (length > 16384) break;
      parts.push(chunk);
    }
    let error;
    try {
      error = JSON.parse(Buffer.concat(parts).toString("utf8")).error;
    } catch {
      /* Never expose raw downloads. */
    }
    throw googleFailure("Download", googleKey, error, response.statusCode);
  }
  if (response.statusCode !== 200 || Number(response.headers["content-length"]) > limit) {
    response.destroy();
    throw Error("Remote file unavailable or too large.");
  }
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of response) {
    size += part.length;
    if (size > limit) throw Error("Too large");
    parts.push(part);
  }
  return Buffer.concat(parts);
}
