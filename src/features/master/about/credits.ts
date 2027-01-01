export type Credit = {
  name: string
  license: string
  /** Where it comes from in package.json: a test checks that none is left out. */
  packages?: string[]
}

const OFL = 'OFL 1.1'
const font = (name: string, ...packages: string[]): Credit => ({ name, license: OFL, packages })
const mit = (name: string, ...packages: string[]): Credit => ({ name, license: 'MIT', packages })

/** What the app is made of. The full texts are in public/licenses and in the build. */
export const CREDITS = {
  fonts: [
    font('Almendra', '@fontsource/almendra'),
    font('Antonio', '@fontsource/antonio'),
    font('Cinzel', '@fontsource/cinzel'),
    font('Cinzel Decorative', '@fontsource/cinzel-decorative'),
    font('Cormorant Garamond', '@fontsource/cormorant-garamond'),
    { name: 'Credit Valley', license: 'CC0 1.0' },
    { name: 'Fabula Ultima Icons', license: 'License Kit' },
    font('IM Fell English', '@fontsource/im-fell-english'),
    font('Inter', '@fontsource-variable/inter'),
    font('Jersey 10', '@fontsource/jersey-10'),
    font('MedievalSharp', '@fontsource/medievalsharp'),
    font('Oxanium', '@fontsource/oxanium'),
    font('PT Sans Narrow', '@fontsource/pt-sans-narrow'),
    font('Smythe', '@fontsource/smythe'),
    font('Uncial Antiqua', '@fontsource/uncial-antiqua'),
  ],
  effects: [mit('PixelFx'), mit('Sprite Fusion'), mit('Hollow Crown')],
  icons: [{ name: 'Lucide', license: 'ISC', packages: ['lucide-react'] }],
  libraries: [
    { name: 'Dexie', license: 'Apache 2.0', packages: ['dexie'] },
    mit('dnd kit', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'),
    mit('Electron', 'electron'),
    mit('electron-updater', 'electron-updater'),
    mit('fflate', 'fflate'),
    mit('i18next', 'i18next', 'i18next-browser-languagedetector', 'react-i18next'),
    mit('Motion', 'motion'),
    mit('React', 'react', 'react-dom'),
    mit('React Router', 'react-router'),
    mit('Tailwind CSS', 'tailwindcss', '@tailwindcss/vite'),
    mit('vite-plugin-pwa', 'vite-plugin-pwa'),
    mit('Workbox'),
    mit('Zod', 'zod'),
    mit('Zustand', 'zustand'),
  ],
} satisfies Record<string, Credit[]>
