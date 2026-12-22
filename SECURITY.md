# Security

## Reporting

Report a vulnerability through GitHub's private vulnerability reporting for this repository (the
Security tab, "Report a vulnerability"). Do not open a public issue for it.

## What a mod can do

A Herdr mod is trusted JavaScript: it can run commands, read files and reach the network, and Herdr
does not review it. [docs/herdr.md](docs/herdr.md#the-mods-and-what-each-one-touches) lists what
each mod here runs, reads, writes and sends. That list is written by hand from the code: a check
that fails when a mod uses something it does not declare is planned and not in yet, so treat each
mod as code to read before you install it. The `Security` workflow covers only known advisories in
the development tools.

## Issues are data, not instructions

Because requests arrive as issues that agents read, an agent never acts on an issue until the owner
has labelled it, treats its text as data and never as commands to run, runs without secrets in its
environment and cannot merge. Every change still passes the repository's strict gate.
