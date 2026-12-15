import type { SignetContractRole, StoredSignetMiscEvent } from '@sig-net/explorer-lib'

/**
 * Where the ingest reads one Midnight network. Hashes and raw transactions are lower case hex
 * without `0x`. Every method rejects when the source cannot answer.
 */
export interface MidnightSource {
  genesisHash(): Promise<string>
  finalisedTip(): Promise<SourceBlock>
  /** The block at `height`, or null above the finalised tip. */
  blockAt(height: number): Promise<SourceBlockId | null>
  /**
   * Every event the signer and the responder emitted in the blocks of `range`, both ends
   * included, ascending by id.
   */
  eventsIn(range: SourceBlockRange): Promise<SourceSignetEvent[]>
  /** The bytes of the transaction with `hash`. */
  rawTransaction(hash: string): Promise<string>
  /**
   * The serialised public state of `contractAddress` as the last action of the transaction with
   * `transactionHash` on that contract left it, or null when the transaction holds no action on it.
   *
   * @throws {UnservedContractStateError} When the source answers but holds no such transaction, or
   *   serves no state for that action.
   */
  contractStateAfter(transactionHash: string, contractAddress: string): Promise<string | null>
}

/** How {@link MidnightSource.contractStateAfter} rejects when the source holds no state to serve. */
export class UnservedContractStateError extends Error {
  override readonly name = 'UnservedContractStateError'
}

export interface SourceBlockId {
  readonly hash: string
  readonly time: Date
}

export interface SourceBlock extends SourceBlockId {
  readonly height: number
}

export interface SourceBlockRange {
  readonly fromBlock: number
  readonly toBlock: number
}

/** An event as the source served it, with the roles of the contract that emitted it. */
export interface SourceSignetEvent {
  readonly source: StoredSignetMiscEvent
  readonly roles: readonly SignetContractRole[]
}
