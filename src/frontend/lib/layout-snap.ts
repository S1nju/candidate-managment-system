/**
 * Magnetic alignment helpers shared by the PDF placement editors.
 * Positions are percentages of the page.
 */

// Snap distance in screen pixels (converted to % of the page while dragging)
export const SNAP_PX = 6
export const GRID_STEPS = [1, 2.5, 5] as const

/**
 * Alignment lines of a placed element, as offsets from its anchor (x, y).
 * Images are centered on (x, y): left / center / right and top / middle / bottom.
 * Texts are anchored on their left edge and vertical middle.
 */
export function snapOffsets(pos: { width?: number, height?: number }, isImage: boolean) {
    if (!isImage) return { xs: [0], ys: [0] }
    const w = (pos.width || 20) / 2
    const h = (pos.height || 8) / 2
    return { xs: [-w, 0, w], ys: [-h, 0, h] }
}

/** Closest target within `threshold` for any of the element's lines: new anchor + guide position. */
export function snapAxis(anchor: number, offsets: number[], targets: number[], threshold: number) {
    let best: { anchor: number, guide: number, dist: number } | null = null
    for (const off of offsets) {
        for (const target of targets) {
            const dist = Math.abs(anchor + off - target)
            if (dist <= threshold && (!best || dist < best.dist)) best = { anchor: target - off, guide: target, dist }
        }
    }
    return best
}
