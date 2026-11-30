export const shellQuote = value => "'" + String(value).replaceAll("'", "'\\''") + "'";
// Windows shells (PowerShell, cmd) take neither POSIX quotes nor VAR=value prefixes, so pass the state as --state
// in double quotes. The same form also works in Git Bash, which Claude Code uses on Windows.
export const winQuote = value => '"' + String(value).replaceAll('"', '\\"') + '"';
export const callbackPrefix = (state, cli, platform = process.platform) => platform === 'win32'
  ? `node ${winQuote(cli)} --state ${winQuote(state)}`
  : `C2C_STATE=${shellQuote(state)} node ${shellQuote(cli)}`;
