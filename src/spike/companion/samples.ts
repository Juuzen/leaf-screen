import type { Unit } from '@/domain'

import { importFultimator } from './importFultimator'

/**
 * Invented characters in Fultimator's shape: one with core classes, one with an Atlas-style
 * class and a Quirk, one with home-made content. No text from the manuals.
 */
const base = (name: string) => ({
  name,
  lvl: 5,
  dataType: 'pc',
  info: {
    identity: 'Cavaliera errante',
    theme: 'Dovere',
    origin: 'Porto di Nerea',
    description: 'Appunti del giocatore.',
    fabulapoints: 3,
    exp: 2,
    zenit: 150,
    bonds: [
      { name: 'Mirto', admiration: true, loyality: true, affection: false },
      { name: 'La Regina', hatred: true },
    ],
  },
  attributes: { dexterity: 8, insight: 10, might: 8, willpower: 6 },
  stats: {
    hp: { max: 50, current: 42 },
    mp: { max: 45, current: 45 },
    ip: { max: 6, current: 5 },
  },
  modifiers: { hp: 0, mp: 0, ip: 0, def: 1, mdef: 0, init: 0, meleePrec: 1, magicPrec: 2 },
  weapons: [
    {
      name: 'Spada di prova',
      att1: 'dexterity',
      att2: 'might',
      prec: 1,
      damage: 6,
      type: 'physical',
      quality: 'Nessuna qualità.',
      isEquipped: true,
    },
    { name: 'Arco di scorta', att1: 'dexterity', att2: 'dexterity', damage: 8, isEquipped: false },
  ],
  armor: [{ name: 'Giaco', def: 1, mdef: 0, init: -1, martial: false, isEquipped: true }],
  notes: [{ name: 'Promessa', description: 'Tornare a casa.' }],
})
const spell = (extra: Record<string, unknown>) => ({
  spellType: 'default',
  name: 'Magia',
  mp: 10,
  maxTargets: 1,
  description: '',
  isOffensive: true,
  attr1: 'insight',
  attr2: 'will',
  ...extra,
})

export const CORE_PC = {
  ...base('Asteria'),
  classes: [
    {
      name: 'Classe di spada',
      lvl: 2,
      skills: [{ skillName: 'Guardia alta', currentLvl: 2, description: 'Testo passivo.' }],
      heroic: { name: '', description: '' },
      spells: [],
    },
    {
      name: 'Classe di fuoco',
      lvl: 3,
      skills: [],
      spells: [
        spell({ name: 'Vampa', maxTargets: 3, description: 'Infligge 【HR + 15】 danni.' }),
        spell({ name: 'Scudo', isOffensive: false, description: 'Protegge un alleato.' }),
      ],
    },
  ],
}
export const ATLAS_PC = {
  ...base('Bruma'),
  quirk: { name: 'Voce del mare', description: 'Sente le maree.' },
  classes: [
    {
      name: 'Classe di danza',
      lvl: 5,
      skills: [],
      spells: [
        {
          spellType: 'dance',
          name: 'Passi',
          dances: [{ name: 'Passo del vento', effect: 'Si muove due volte.', duration: 'Scena' }],
        },
      ],
    },
  ],
}
export const HOMEBREW_PC = {
  ...base('Corvo'),
  classes: [],
  orologioDelDestino: { nome: 'Orologio', descrizione: 'Avanza a ogni fallimento.', caselle: 6 },
}

export const sampleUnits = (): Unit[] =>
  [CORE_PC, ATLAS_PC, HOMEBREW_PC].map((pc) => importFultimator(pc).unit)
