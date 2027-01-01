/** The license this app is published under: its text must stay one click away (its section 6). */
export const FABULA_LICENSE_URL =
  'https://need.games/wp-content/uploads/2024/06/Fabula-Ultima-Third-Party-Tabletop-License-1.0.pdf'

export const REPOSITORY_URL = 'https://github.com/Juuzen/leaf-screen'
export const ISSUES_URL = `${REPOSITORY_URL}/issues`

const EXTERNAL_LINKS: readonly string[] = [FABULA_LICENSE_URL, REPOSITORY_URL, ISSUES_URL]

/** True for the only addresses the desktop app hands to the system's browser. */
export function isExternalLink(url: string): boolean {
  return EXTERNAL_LINKS.includes(url)
}
