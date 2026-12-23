# For agents

You can leave the reading and the installing to your own coding agent.

```shell
npx skills add TheodoreAD/herdr-tsukimori --skill herdr-tsukimori
```

Then ask in your own words:

- "Install the session timeline in Herdr, and tell me first what it can read."
- "Why is the status bar empty?"
- "Turn off everything that sends my prompts anywhere."

The skill is told to say what a mod runs, reads, writes and sends, and to ask, before it installs
one.

## One text, two readers

The pages of the guide **are** the skill's references: the same files, not a copy. What you read
here is what your agent reads, and a correction reaches both.

- `skills/herdr-tsukimori/` is for using the mods. It is the Guide on this site.
- `skills/herdr-tsukimori-dev/` is for changing them. It is "How it is built".

An agent without the skill can start from
[llms.txt](https://theodoread.github.io/herdr-tsukimori/llms.txt), which lists every page as
Markdown.
