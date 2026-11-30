// Switching one of an agent's stocks for another in one trade (through cash), which only an agent that both buys and
// sells may do.
import { allowsSwitch, type Direction } from "@bluechip/domain/policies/Trade"

/** What its direction means for switching, as a line under the direction; `null` for a rebalancer, which only trades
 * toward its mix. */
export const switchLine = (direction: Direction): string | null =>
  direction === "rebalance" ?
    null :
    allowsSwitch(direction) ?
    "It can also switch one of its stocks for another in one trade, through cash." :
    "Only an agent that buys and sells can switch one stock for another."
