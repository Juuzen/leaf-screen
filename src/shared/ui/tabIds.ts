/** The ids that tie a tab of a `TabList` to its panel. */
export const tabId = (id: string, key: string) => `${id}-tab-${key}`
export const panelId = (id: string, key: string) => `${id}-panel-${key}`

/** The tab an arrow key goes to, round the ends; undefined for any other key. */
export function arrowTab<K extends string>(keys: readonly K[], current: K, pressed: string) {
  const step = pressed === 'ArrowRight' ? 1 : pressed === 'ArrowLeft' ? -1 : 0
  return step ? keys[(keys.indexOf(current) + step + keys.length) % keys.length] : undefined
}
