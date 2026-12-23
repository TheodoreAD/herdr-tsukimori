# Testing

## Which test proves what

- **Unit tests under Node** (`inv javascript.test`, about 1,250): what `core/` decides and `flows/`
  does, on a fake Host. They say nothing about speed, looks or what Herdr refuses.
- **The same core on QuickJS**: Herdr's engine is not Node's. A construct that only V8 has fails
  here.
- **The panels drawn without a window** (`pytest`): a click by its id, and the text that shows.
- **The integration tier** (`inv test.integration`): the real `hc` and the system's own shell.
- **The demo**: a real Herdr with an empty home. Nothing else shows what a new user sees.

`inv quality.precommit` runs all but the integration tier and the demo.

## The demo

```shell
inv showcase.start      # a second Herdr window, with three invented projects and six agents
inv showcase.pictures   # every picture of the site, again
inv showcase.stop
```

It has its own home folder and its own core, so it sees nothing of yours and yours sees nothing of
it. The agents are a small script that draws a screen and reports a state. Their transcripts are
written by `tasks/demo/world.py` in the form each program writes.

**Run it before a release, and after any change to what a mod reads or writes.** Its first run found
that `herdr-sessions` saved nothing on a new computer: the mod made its folder with a function that
Herdr refuses outside its own folder, 1,247 tests passed, and it worked for everybody who already
had the folder.

**Never take a picture of your own window for the site.** It shows real projects. The demo is
Windows only, since the clicks are Windows messages.
