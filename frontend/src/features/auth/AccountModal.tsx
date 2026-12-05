import { useRef, useState, type FormEvent } from "react"

import { Trash2, Upload } from "lucide-react"

import Button from "../../components/ui/Button"
import Modal from "../../components/ui/Modal"

import { resizeAvatarFile, type UserProfile } from "./userProfile"

export default function AccountModal({
  apiEnabled,
  email,
  profile,
  onSave,
  onSignOut,
  onClose,
}: {
  apiEnabled: boolean
  email: string
  profile: UserProfile
  onSave: (next: UserProfile) => Promise<string>
  onSignOut: () => void
  onClose: () => void
}) {
  const [displayName, setDisplayName] = useState(profile.displayName)
  const [avatarDataUrl, setAvatarDataUrl] = useState(profile.avatarDataUrl)
  const [error, setError] = useState("")
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const initial = (displayName.trim()[0] ?? email[0] ?? "S").toUpperCase()

  const handleFileChange = async (file: File | null) => {
    if (!file) return
    setError("")
    try {
      const resized = await resizeAvatarFile(file)
      setAvatarDataUrl(resized)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không tải được ảnh.")
    }
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (saving) return
    const trimmed = displayName.trim()
    if (!trimmed) {
      setError("Vui lòng nhập tên hiển thị.")
      return
    }
    setSaving(true)
    setError("")
    const err = await onSave({
      displayName: trimmed,
      avatarDataUrl,
    })
    setSaving(false)
    if (err) {
      setError(err)
      return
    }
    onClose()
  }

  return (
    <Modal title="Tài khoản" close={onClose}>
      <form
        className="account-modal-form"
        onSubmit={(e) => void handleSubmit(e)}
      >
        <div className="account-avatar-row">
          <div className="account-avatar-preview" aria-hidden="true">
            {avatarDataUrl ? (
              <img src={avatarDataUrl} alt="" />
            ) : (
              <span>{initial}</span>
            )}
          </div>
          <div className="account-avatar-actions">
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="sr-only"
              onChange={(e) => {
                void handleFileChange(e.target.files?.[0] ?? null)
                e.target.value = ""
              }}
            />
            <div className="account-avatar-buttons">
              <Button
                type="button"
                className="secondary"
                disabled={saving}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={15} aria-hidden="true" />
                Chọn ảnh từ máy
              </Button>
              {avatarDataUrl && (
                <Button
                  type="button"
                  className="secondary"
                  disabled={saving}
                  onClick={() => setAvatarDataUrl("")}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Xóa ảnh
                </Button>
              )}
            </div>
            <small>PNG, JPG hoặc WebP · tối đa 5 MB</small>
          </div>
        </div>

        <label className="account-field" htmlFor="account-display-name">
          <span>Tên hiển thị</span>
          <input
            id="account-display-name"
            type="text"
            maxLength={50}
            value={displayName}
            disabled={saving}
            placeholder="Nhập tên hiển thị"
            onChange={(e) => {
              setDisplayName(e.target.value)
              if (error) setError("")
            }}
          />
        </label>

        <p className="account-identity-note">
          {apiEnabled
            ? `Đăng nhập với ${email}.`
            : "Đang dùng chế độ Demo (lưu trên trình duyệt này)."}
        </p>

        {error && (
          <p className="account-modal-error" role="alert">
            {error}
          </p>
        )}

        <div className="account-modal-actions">
          {apiEnabled && (
            <Button
              type="button"
              className="secondary"
              disabled={saving}
              onClick={onSignOut}
            >
              Đăng xuất
            </Button>
          )}
          <Button type="submit" className="primary" disabled={saving}>
            {saving ? "Đang lưu…" : "Lưu thay đổi"}
          </Button>
        </div>
      </form>
    </Modal>
  )
}
