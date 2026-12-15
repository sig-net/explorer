import type { EvmTraceOutput } from '@sig-net/midnight'

/** What a foreign transaction yields, read by the MPC's rules from its destination's node. */
export type TransactionOutput =
  | { readonly status: 'read'; readonly trace: EvmTraceOutput }
  /** A transaction the MPC reads no return data from: its call failed, or the node's record of it is malformed. */
  | { readonly status: 'unreadable'; readonly reason: string }
