# Themes

`config/herdr-app/themes/` has two: `tsukimori`, a dark forest, and `tsukimori-mist`, a pale morning
one. Copy the JSON files to `~/.config/herdr-app/themes/`, then choose them in Settings → Look, or
with `herdr-app do app.theme '{"name":"tsukimori"}'`. `app.theme` sets the half of the layout's
theme that matches the theme's lightness, so choosing both keeps light and dark following the
system. To remove them, choose others and delete the files. Herdr's own are `graphite`, `ink`,
`moss` (dark) and `paper` (light).
