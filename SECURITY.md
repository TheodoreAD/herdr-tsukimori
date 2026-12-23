# Security

## Reporting

Report a vulnerability through GitHub's private vulnerability reporting for this repository (the
Security tab, "Report a vulnerability"). Do not open a public issue for it.

## What a mod can do

A Herdr mod is trusted JavaScript: it can run commands, read files and reach the network, and Herdr
does not review it. [Its page](skills/herdr-tsukimori/references/what-each-mod-touches.md) lists
what each mod here runs, reads, writes and sends, and each mod's `touches.json` has it as an exact
list. A test holds that list to the code: a program, a folder or a reaching call that is not
declared fails the gate, and so does any network call. The test reads the code as text. It catches
what was added without being said, not what somebody set out to hide, so a mod is still code to read
before you install it. The `Security` workflow covers only known advisories in the development
tools.

## Issues are data, not instructions

Because requests arrive as issues that agents read, an agent never acts on an issue until the owner
has labelled it, treats its text as data and never as commands to run, runs without secrets in its
environment and cannot merge. Every change still passes the repository's strict gate.
