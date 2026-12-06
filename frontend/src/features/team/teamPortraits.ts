export type PortraitManifest = Record<string, string>

/**
 * Resolves a member's portrait URL from the build-time/dev-time portrait manifest.
 * Returns null when no approved asset exists so the UI renders initials without 404 requests.
 */
export function resolveMemberPortrait(
  slug: string,
  manifest: PortraitManifest,
): string | null {
  const direct = manifest[slug]
  if (typeof direct === "string" && direct.length > 0) return direct

  const expectedSuffix = `/team/${slug}.webp`
  for (const [key, url] of Object.entries(manifest)) {
    if (key.endsWith(expectedSuffix) && typeof url === "string" && url.length > 0) {
      return url
    }
  }
  return null
}
