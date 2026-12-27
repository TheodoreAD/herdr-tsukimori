// The page where the person answers the agents' questions, and the command lines that bring it in front of them.

/** @typedef {{ port: number, path: string, title: string }} Page of this computer; `title` is what its window is called */
/** @typedef {{ command: string, args: string[] }} CommandLine */

/** The one place that says where the page is. @type {Page} */
export const PAGE = { port: 8791, path: "/decide/index.html", title: "Decide" };

/** @param {Page} page */
export const addressOf = ({ port, path }) => `http://127.0.0.1:${port}${path}`;

/** @param {string} text a PowerShell string */
const quoted = (text) => `'${text.replaceAll("'", "''")}'`;

/** @param {string} text */
const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");

/**
 * Whether a program listens at the page's port, out of the system's own list: the page itself is never asked, since
 * a mod makes no network call and the page holds the person's answers.
 * @param {number} port
 */
const LISTENS = (port) =>
  `[Net.NetworkInformation.IPGlobalProperties]::GetIPGlobalProperties().GetActiveTcpListeners().Port -contains ${port}`;

/**
 * Finds the window that shows the page and brings it forward, or opens one without tabs. Prints which it did, or
 * "none" where nothing listens.
 *
 * It is the default browser that opens it, since the page keeps there what is half typed. A browser that knows no
 * window without tabs opens it as it opens any address. A window is known by its title, "Decide" or "(3) Decide",
 * with the browser's name after it when the page is a tab. UI Automation finds it, which needs nothing compiled.
 * There is no double quote in it, since it is handed over as one argument.
 * @param {Page} page
 * @returns {string}
 */
export function windowsScript(page) {
  const title = quoted(`^(\\(\\d+\\) )?${literal(page.title)}($| - )`);
  const address = quoted(addressOf(page));
  return [
    "$ErrorActionPreference='Stop'",
    `if(-not(${LISTENS(page.port)})){'none';exit}`,
    "Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes",
    "$a=[System.Windows.Automation.AutomationElement]",
    "$c=New-Object System.Windows.Automation.PropertyCondition($a::ClassNameProperty,'Chrome_WidgetWin_1')",
    `$w=$a::RootElement.FindAll('Children',$c)|Where-Object{$_.Current.Name -match ${title}}|Select-Object -First 1`,
    "if($w){$p=$w.GetCurrentPattern([System.Windows.Automation.WindowPattern]::Pattern)",
    "if($p.Current.WindowVisualState -eq 'Minimized'){$p.SetWindowVisualState('Normal')}",
    "if(-not (New-Object -ComObject WScript.Shell).AppActivate($w.Current.Name)){throw 'it does not come forward'};'forward';exit}",
    "$id=(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\Windows\\Shell\\Associations\\UrlAssociations\\http\\UserChoice').ProgId",
    "$b=(Get-Item ('Registry::HKEY_CLASSES_ROOT\\'+$id+'\\shell\\open\\command')).GetValue('')",
    `if($b -match '([A-Z]:.+\\\\(chrome|msedge|brave|vivaldi)\\.exe)'){Start-Process $matches[1] -ArgumentList ${quoted(`--app=${addressOf(page)}`)},'--window-size=1400,1000'}else{Start-Process ${address}}`,
    "'opened'",
  ].join(";");
}

const WINDOWS = new Set(["win32", "windows"]);
const MACOS = new Set(["darwin", "macos"]);

/** @param {string} script @returns {CommandLine} */
const powershell = (script) => ({
  command: "powershell.exe",
  args: ["-NoProfile", "-NonInteractive", "-Command", script],
});

/**
 * Prints something when the page is there.
 * @param {string} platform as the engine says it
 * @param {Page} page
 * @returns {CommandLine | null} null where the system's list is not known here
 */
export function looking(platform, { port }) {
  if (WINDOWS.has(platform)) return powershell(`if(${LISTENS(port)}){'there'}`);
  return MACOS.has(platform) ? null : { command: "ss", args: ["-Hltn", `sport = :${port}`] };
}

/**
 * @param {string} platform
 * @param {Page} page
 * @returns {CommandLine}
 */
export function showing(platform, page) {
  if (WINDOWS.has(platform)) return powershell(windowsScript(page));
  const args = [addressOf(page)];
  return MACOS.has(platform) ? { command: "open", args } : { command: "xdg-open", args };
}
