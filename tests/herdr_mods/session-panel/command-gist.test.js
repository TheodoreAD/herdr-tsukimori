// What a closed row says a command does. The commands are the shapes real sessions ran, in both shells.
import assert from "node:assert/strict";
import test from "node:test";
import { commandGist, DOES_CHARS, LINE_CHARS } from "../../../config/herdr-app/mods/session-panel/core/commands/gist.js";
import { newCall } from "../../../config/herdr-app/mods/session-panel/core/tool-calls.js";
import { layout } from "../../../config/herdr-app/mods/session-panel/core/shell-layout.js";

/** @param {string} command @param {boolean} powershell */
const gist = (command, powershell) => commandGist(layout(command, powershell), powershell);

/** @param {string} command @param {boolean} powershell @returns {string} `does`, and what else after a `+` */
function said(command, powershell) {
  const found = gist(command, powershell);
  if (found === null) return "";
  const others = found.steps.filter((step) => !step.main).map((step) => step.does);
  return [found.does, ...(others.length > 0 ? [`+ ${others.join(", ")}`] : [])].join(" ");
}

/** @param {string} command @param {boolean} powershell @returns {string} each step in its order, and when it runs */
const ran = (command, powershell) =>
  (gist(command, powershell)?.steps ?? []).map(({ does, when }) => (when ? `${when} ${does}` : does)).join(" · ");

/** @type {[name: string, command: string, expected: string][]} */
const BASH = [
  ["an export first", 'export PATH="$PWD/.venv/bin:$PATH"; inv quality.fix', "inv quality.fix"],
  ["an assignment before it", 'PATH="$PWD/.venv/bin:$PATH" inv --list', "inv"],
  ["a cd and an assignment", "cd ~/x && A=1 inv deploy.all --name y", "inv deploy.all"],
  ["a script in a variable", "P=~/skills/pr_scribe.py; python3 $P describe --base main", "pr_scribe.py describe"],
  ["a wait in a loop", "for i in {1..9}; do gh pr checks 1 | rg -q pending || break; sleep 5; done", "gh pr checks"],
  ["wrappers in a row", "env -u VIRTUAL_ENV timeout 60 uv run --quiet inv herdr.reload-mod --mod x", "inv herdr.reload-mod"],
  ["time with a format", '/usr/bin/time -f "%e s" inv docs.build', "inv docs.build"],
  ["what acts, not what looks", "git fetch -q && git status -sb; git push", "git push"],
  ["a commit after its add", 'git add -u && git commit -m "a; b && c"', "git commit + git add"],
  ["options before the verb", "git -C /x -c a.b=c commit -m y", "git commit"],
  ["two words where one says little", "gh pr merge 114 --squash", "gh pr merge"],
  ["a verb that leads to another", "npm run build && docker compose up -d", "npm run build + docker compose up"],
  ["a filter says nothing", "rg -n 'a|b' src | head -5", "rg"],
  ["a pipe into something that acts", "curl -s https://x | python3 load.py", "curl + load.py"],
  ["a pattern is no command", "rg 'tried (on|with)|not yet' docs", "rg"],
  ["an inline program", "python3 - <<'E'\nimport os\nE", "python3"],
  ["a program after an inline one", "python3 -c 'print(1)'; git push", "git push + python3"],
  ["a module", "python -m pytest -q tests", "pytest"],
  ["an option of the script's own", 'python3 tools/plans.py commit a.md -m "x"', "plans.py commit"],
  ["a shell in a string", 'bash -lc "cd /x && git pull"', "git pull"],
  ["a short one", "bash -c 'git push'", "git push"],
  ["a list of files", "a=(tests/x.py tests/y.py); pytest $a", "pytest"],
  ["a function given what to run", 'run() { "$@" >$1.log; }\nrun ui pytest tests/a.py &\nwait', "pytest"],
  ["a function that runs one", "check() { git diff --quiet; }\ncheck a", "git diff"],
  ["a subshell", "(cd /x && mkdir y && git clone --quiet z)", "git clone + mkdir"],
  ["a condition", 'if ! git diff --quiet; then git commit -m "x"; fi', "git commit"],
  ["a value asked for first", 'C=$(gh pr create --fill) && L=$(mktemp -d); git push', "git push"],
  ["a value and nothing else", "url=$(gh pr create --fill)", "gh pr create"],
  ["sed that writes", "cat a; sed -i s/a/b/ a", "sed"],
  ["nothing but setup", "cd /x", "cd"],
  ["nothing at all", "A=1", ""],
];
/** @type {typeof BASH} */
const POWERSHELL = [
  ["an environment variable first", '$env:PATH = "C:\\x;$env:PATH"; inv quality.fix', "inv quality.fix"],
  ["a kept output", "$out = gh pr view 12 --json state | ConvertFrom-Json; $out.state", "gh pr view"],
  ["the call operator on a path with spaces", '& "C:\\Program Files\\Git\\bin\\git.exe" -C C:\\dev commit -m "x"', "git commit"],
  ["an interpreter in a variable", '$py = "C:\\x\\python.exe"; & $py .\\tools\\run.py build', "run.py build"],
  ["one nobody set", "& $py .\\tools\\run.py build", "run.py build"],
  ["what Windows adds to a name", "npm.cmd run build 2>&1 | Select-Object -Last 20", "npm run build"],
  ["a started process", "Start-Process herdr-app -ArgumentList 'check', 'C:\\x' -Wait -PassThru", "herdr-app check"],
  ["one by its options", 'Start-Process -FilePath "gh.exe" -ArgumentList "pr merge 12" -Wait', "gh pr merge"],
  ["cmd", 'cmd /c "npm run build"', "npm run build"],
  ["a block in a pipe", "Get-ChildItem | ForEach-Object { git add $_ } | Out-Null", "git add"],
  ["a loop", "foreach ($m in 'a','b') { inv herdr.reload-mod --mod $m }", "inv herdr.reload-mod"],
  ["a condition", "if (Test-Path x) { Remove-Item x }; dotnet test", "dotnet test + Remove-Item"],
  ["a place and a look first", "Set-Location C:\\dev; git status; git push origin main", "git push"],
  ["a listing and its filters", "Get-Process | Where-Object { $_.Name -match 'a|b' } | Select-Object -First 5", "Get-Process"],
  ["names in any case", "SET-LOCATION x; get-content a", "get-content"],
  ["aliases", "gci | % { $_.Name } | ? { $_ -like '*.py' }", "gci"],
  ["a here-string to a script", "@'\nimport os\n'@ | Set-Content run.py; python run.py", "run.py + write run.py"],
  ["bash in WSL", 'wsl -d Ubuntu -- bash -lc "cd /x && export A=1 && git pull && ls"', "git pull"],
  ["a function", "function Go($a) { git push $a }\nGo main", "git push"],
  ["only a value", "$ErrorActionPreference = 'Stop'", ""],
  ["a method of what a bracket closed", "$t = (Get-Content a -Raw).Replace('x', 'y'); Set-Content a $t", "write a"],
  ["a count of what a command says", "(git status --short).Count", "git status"],
  ["a sum turned into megabytes", '"{0} MB" -f ((Get-ChildItem x | Measure-Object Length -Sum).Sum/1MB)', "Get-ChildItem"],
  ["a string is a value", 'Get-ChildItem | ForEach-Object { "https://example.com/$_.png" }', "Get-ChildItem"],
  ["a variable with text is a value", "$old = 'def f(): pass'\nif ($true) { $old }; git push", "git push"],
  ["no spaces around the sign", '$p="x\\plans.py"; python $p commit a.md -m "repo: what changed"', "plans.py commit"],
  ["what a command says, with no spaces", "$x=git log; $x", "git log"],
  ["a script nobody can read", 'python $p commit a.md -m "repo: what changed"', "python"],
  ["a path from the current folder", ".venv\\Scripts\\inv.exe quality.check", "inv quality.check"],
  ["finding a path is setup", "$r = (Resolve-Path docs).Path; git -C $r log -3", "git log"],
  ["through fnm", "fnm exec --using=default -- uv run inv quality.precommit *> g.log", "inv quality.precommit"],
];

for (const [shell, cases] of /** @type {const} */ ([
  ["bash", BASH],
  ["PowerShell", POWERSHELL],
]))
  for (const [name, command, expected] of cases)
    test(`${shell}: ${name}`, () => assert.equal(said(command, shell === "PowerShell"), expected));

test("the step it was taken from is kept, for a command nobody described", () => {
  assert.equal(gist("cd /x && export A=1; git push -u origin main", false)?.line, "git push -u origin main");
});

test("the step names its program, not the path to it", () => {
  assert.equal(gist('& "C:\\Program Files\\Docker\\docker.exe" compose up -d', true)?.line, "docker compose up -d");
});

test("a long name and a long step are cut", () => {
  const found = gist(`inv ${"a".repeat(90)}.b ${"c ".repeat(200)}`, false);
  assert.equal(found?.does.length, DOES_CHARS);
  assert.equal(found?.line.length, LINE_CHARS);
});

test("it never fails on a command cut short or read as the other shell's", () => {
  for (const [, command] of [...BASH, ...POWERSHELL])
    for (let end = 0; end <= command.length; end += 1)
      for (const powershell of [true, false]) assert.doesNotThrow(() => gist(command.slice(0, end), powershell));
});

test("the tool says which shell it is, and only a command has a gist", () => {
  assert.equal(newCall("PowerShell", "1", { command: "$x = git push" }).gist?.does, "git push");
  assert.equal(newCall("Monitor", "1", { command: "until gh pr checks 1; do sleep 5; done" }).gist?.does, "gh pr checks");
  assert.equal(newCall("Read", "1", { file_path: "/a" }).gist, undefined);
});

/** @type {[name: string, powershell: boolean, command: string, expected: string][]} */
const STEPS = [
  ["in their order", false, "git add a && git commit -m x && git push", "git add · git commit · git push"],
  ["each program once", false, "git add a; git commit -m x; git add b", "git add · git commit"],
  ["only reads are all kept", true, "Select-String x a.md; Get-Content b.md", "Select-String · Get-Content"],
  ["a file by its cmdlet", true, "@'\nx\n'@ | Set-Content -Encoding utf8 -Path docs\\notes.md", "write notes.md"],
  ["a file by place", true, "Add-Content b.log 'x'", "write b.log"],
  ["a file nobody can name", true, "$t | Out-File $p", "write"],
  ["a file through a variable", true, '$p = "a\\b.txt"; $t | Set-Content $p', "write b.txt"],
  ["a redirect", false, "git log --oneline > out.txt", "git log · write out.txt"],
  ["a log of what does the work", true, "pytest *> t.log; git push", "pytest · git push"],
  ["a redirect with no space", false, "cat > a.py <<'E'\nx\nE\npython a.py", "write a.py · a.py"],
  ["output thrown away", true, "git push *> $null; git fetch 2>&1", "git push"],
  ["errors sent aside", false, "git push 2> err.log", "git push"],
  ["a loop of PowerShell's", true, "foreach ($f in $all) {\n  dprint check $f\n}\ngit push", "each dprint · git push"],
  ["a block in a pipe", true, "gci | ForEach-Object { git add $_ }; git push", "each git add · git push"],
  ["both ways of a condition", true, "if ($x) { Remove-Item x } else { git push }", "if Remove-Item · if git push"],
  ["a condition's own command", true, "if (Test-Path x) { git push }", "if git push"],
  ["a block in a condition", true, "if ($a | Where-Object { $_ }) { git push }; git pull", "if git push · git pull"],
  ["a loop of bash's", false, "for f in a b; do\n  git add $f\ndone; git push", "each git add · git push"],
  ["a condition of bash's", false, "if ! git diff --quiet; then git commit -m x; fi; git push", "if git commit · git push"],
  ["a function is no condition", false, "up() { git push; }\nup", "git push"],
  ["a word that ends nothing", false, "for f in a; do echo done; git add $f; done", "each git add"],
];

for (const [name, powershell, command, expected] of STEPS)
  test(`steps: ${name}`, () => assert.equal(ran(command, powershell), expected));

test("a redirect is not shown as an argument", () => {
  assert.equal(gist("git log --oneline > out.txt", false)?.line, "git log --oneline");
});
