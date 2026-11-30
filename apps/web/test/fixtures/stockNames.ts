// The stocks' names the tests' wording reads: a symbol it doesn't know reads as itself.
const NAMES: Readonly<Record<string, string>> = { AAPL: "Apple", NVDA: "Nvidia", TSLA: "Tesla" }

export const nameOf = (symbol: string): string => NAMES[symbol] ?? symbol
