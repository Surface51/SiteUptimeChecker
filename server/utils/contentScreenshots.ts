import { existsSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { getScreenshotsDir } from './db'

// File helpers for the before/after screenshots of a content_changed alert. Kept apart from
// screenshot.ts so readers (the incident API, retention) don't pull in Playwright.

export function contentScreenshotFile(notificationId: number, which: 'before' | 'after'): string {
  return `content-${notificationId}-${which}.png`
}

/** Served path and file mtime of one content-change screenshot, or null when it was never taken. */
export function contentScreenshotInfo(
  notificationId: number,
  which: 'before' | 'after',
): { url: string; takenAt: string } | null {
  const file = contentScreenshotFile(notificationId, which)
  const path = join(getScreenshotsDir(), file)
  if (!existsSync(path)) return null
  return { url: `/screenshots/${file}`, takenAt: statSync(path).mtime.toISOString() }
}

export function removeContentScreenshots(notificationIds: number[]): void {
  const dir = getScreenshotsDir()
  for (const id of notificationIds) {
    for (const which of ['before', 'after'] as const) {
      rmSync(join(dir, contentScreenshotFile(id, which)), { force: true })
    }
  }
}
