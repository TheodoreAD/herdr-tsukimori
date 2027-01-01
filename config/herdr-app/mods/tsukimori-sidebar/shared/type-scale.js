// Copy of shared/type-scale.js: edit the source, then run `inv herdr.sync-shared`

// The only three sizes the mods set text in, so that neighbouring panels do not differ by half a point. In pixels at
// zoom 1. Herdr's own controls, and a mod's icons and creatures, are not sized from here.

export const SIZE = {
  /** What stands beside or under something: ages, counts, facts, chips, the status bar. */
  small: 11,
  /** What is read: names, prompts, replies, rows, menus, buttons. */
  body: 12.5,
  /** A heading of a window or a dialog. */
  title: 14,
};
