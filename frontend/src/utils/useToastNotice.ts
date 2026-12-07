import { useEffect } from "react"

/**
 * Hands a success message to the app toast (page-coloured, auto-dismissing) instead of leaving it
 * inline. `hold` keeps it local, e.g. while work is still in progress.
 */
export function useToastNotice(
  notice: string,
  clear: (value: string) => void,
  notify: ((message: string) => void) | undefined,
  hold = false,
) {
  useEffect(() => {
    if (!notify || !notice || hold) return

    notify(notice)
    clear("")
  }, [notice, hold, notify])
}
