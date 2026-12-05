type SelectableMaterial = {
  material_id: string

  status: string
}

/**
 * The selection to keep: the active session's materials when a session is open, otherwise the
 * current picks that are still READY. Returns `current` itself when nothing changed, so a
 * state setter bails out instead of re-rendering forever.
 */

export function syncedSelection(
  current: string[],

  activeMaterialIds: string[] | null | undefined,

  materials: SelectableMaterial[],
): string[] {
  const ready = (id: string) =>
    materials.some(
      (material) => material.material_id === id && material.status === "READY",
    )

  const next = (activeMaterialIds ?? current).filter(ready)

  return next.length === current.length &&
    next.every((id, index) => id === current[index])
    ? current
    : next
}
