// What of a session's work exists nowhere but in its folder, out of what git says about that folder.

/** @typedef {{ files: number, commits: number }} Unsaved files not committed, and commits that no remote has */

/**
 * @param {string} text what `git status --porcelain=v2 --branch` printed
 * @returns {{ files: number, commits: number | null }} `commits` null when the branch follows none on a remote
 */
export function unsavedIn(text) {
  const lines = text.split("\n").filter((line) => line.trim() !== "");
  const ahead = lines.map((line) => /^# branch\.ab \+(\d+) /u.exec(line)?.[1]).find((one) => one !== undefined);
  return {
    files: lines.filter((line) => !line.startsWith("#")).length,
    commits: ahead === undefined ? null : Number(ahead),
  };
}

/** @param {string} text what `git rev-list --count` printed @returns {number | null} null when it is no number */
export function countIn(text) {
  const said = text.trim();
  return /^\d+$/u.test(said) ? Number(said) : null;
}
