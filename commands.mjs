export const shellQuote = value => "'" + String(value).replaceAll("'", "'\\''") + "'";
export const callbackPrefix = (state, cli) => `C2C_STATE=${shellQuote(state)} node ${shellQuote(cli)}`;
