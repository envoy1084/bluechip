// An agent's label under bchip.eth, as links carry it (`/agent/momentum.alice`, `?copy=momentum.alice`): two or more
// labels (the agent's, then its account's handle, which may hold emoji), with no spaces or slashes. The server
// normalises and finds it, or answers not found.
const LABEL = /^[^\s./]{1,63}(\.[^\s./]{1,63})+$/u

/** Whether `text` can be an agent's label (not whether one has it). */
export const isAgentLabel = (text: string): boolean => LABEL.test(text)
