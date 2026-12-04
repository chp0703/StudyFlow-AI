export type UserProfile = {
  displayName: string
  avatarDataUrl: string
}

const STORAGE_PREFIX = "studyflow_profile:"

export function loadUserProfile(
  userId: string,
  fallbackDisplayName = "",
): UserProfile {
  const fallback: UserProfile = {
    displayName: fallbackDisplayName,
    avatarDataUrl: "",
  }
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${userId}`)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<UserProfile>
    return {
      displayName:
        typeof parsed.displayName === "string" && parsed.displayName.trim()
          ? parsed.displayName.trim()
          : fallbackDisplayName,
      avatarDataUrl:
        typeof parsed.avatarDataUrl === "string" &&
        parsed.avatarDataUrl.startsWith("data:image/")
          ? parsed.avatarDataUrl
          : "",
    }
  } catch {
    return fallback
  }
}

export function saveUserProfile(userId: string, profile: UserProfile): void {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${userId}`, JSON.stringify(profile))
  } catch {
    // Ignore storage quota errors
  }
}

export function resizeAvatarFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Vui lòng chọn tệp hình ảnh (PNG, JPG, WebP…)."))
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      reject(new Error("Ảnh đại diện tối đa 5 MB."))
      return
    }

    const reader = new FileReader()
    reader.onerror = () => reject(new Error("Không đọc được tệp ảnh."))
    reader.onload = () => {
      const src = typeof reader.result === "string" ? reader.result : ""
      if (!src) {
        reject(new Error("Không đọc được dữ liệu ảnh."))
        return
      }
      const img = new Image()
      img.onerror = () => reject(new Error("Tệp ảnh không hợp lệ."))
      img.onload = () => {
        const size = 160
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx) {
          resolve(src)
          return
        }
        const minSide = Math.min(img.naturalWidth, img.naturalHeight)
        const sx = (img.naturalWidth - minSide) / 2
        const sy = (img.naturalHeight - minSide) / 2
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size)
        resolve(canvas.toDataURL("image/jpeg", 0.85))
      }
      img.src = src
    }
    reader.readAsDataURL(file)
  })
}
