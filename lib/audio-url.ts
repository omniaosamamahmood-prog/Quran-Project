const VERSES_CDN_HOST = "verses.quran.com";

function firstPathSegment(path: string): string {
  return path.replace(/^\/+/, "").split("/")[0] ?? "";
}

function looksLikeHost(segment: string): boolean {
  return segment.includes(".");
}

/**
 * Turn a Quran Foundation audio path into a playable absolute URL.
 * Some reciters return a relative path that already starts with another host,
 * such as `mirrors.quranicaudio.com/everyayah/...`. Prefixing the verses CDN
 * onto that path produces a 404.
 */
export function normalizeAudioUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith("//")) {
    return normalizeAudioUrl(`https:${trimmed}`);
  }

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    try {
      const parsed = new URL(trimmed);
      if (
        parsed.hostname === VERSES_CDN_HOST &&
        looksLikeHost(firstPathSegment(parsed.pathname))
      ) {
        return `https://${parsed.pathname.replace(/^\/+/, "")}${parsed.search}`;
      }
      return trimmed;
    } catch {
      return null;
    }
  }

  const path = trimmed.replace(/^\/+/, "");
  if (looksLikeHost(firstPathSegment(path))) {
    return `https://${path}`;
  }
  return `https://${VERSES_CDN_HOST}/${path}`;
}
