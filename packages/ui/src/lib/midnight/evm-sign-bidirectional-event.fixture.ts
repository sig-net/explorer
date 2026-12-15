import {
  asciiPadded,
  calculateRequestId,
  hexToBytes,
  type SignatureRespondedEvent,
  type SignBidirectionalEvent,
} from '@sig-net/midnight'

import type { RequestSigningKey } from '@/lib/midnight/request-signing-key'

/** A request at key version 2 whose transaction targets Sepolia. */
export const EVM_SIGNED_REQUEST: SignBidirectionalEvent = {
  keyVersion: 2n,
  sender: { bytes: hexToBytes('3a1868070c64f8a584b532cb211a10972711dd0a1aa456b085b3b62e2db9008f') },
  path: hexToBytes('5d5716183abae0b5a812ae48b1c40759ba80530874b37322637a63283d89a081'),
  algo: 0,
  txParamType: 0,
  txParams: {
    chainId: 11155111n,
    nonce: 0n,
    maxPriorityFeePerGas: 1000000000n,
    maxFeePerGas: 30000000000n,
    gasLimit: 100000n,
    to: hexToBytes('575547b4b43a10086c8e812588c43b57a6406289'),
    value: 0n,
    calldata: {
      is_some: true,
      value: {
        selector: hexToBytes('a9059cbb'),
        noWords: 2n,
        words: [
          hexToBytes('00000000000000000000000043b14b01223465fecb212c83f96dba6e167ad7db'),
          hexToBytes('00000000000000000000000000000000000000000000000000000000000f4240'),
          new Uint8Array(32),
        ],
      },
    },
    accessListEntryCount: 0n,
    accessList: [],
  },
  executionDest: asciiPadded('eip155:1', 64),
  signatureDest: 0,
  params: new Uint8Array(64),
  outputDeserializationSchema: asciiPadded('[{"name":"success","type":"bool"}]', 64),
  respondSerializationSchema: asciiPadded('[{"name":"success","type":"bool"}]', 64),
}

/** The public key of the root secret key 0x11 repeated 32 times. */
export const EVM_SIGNED_REQUEST_MPC_ROOT_KEY =
  '0x044f355bdcb7cc0af728ef3cceb9615d90684bb5b2ca5f859ab0f0b704075871aa385b6b1b8ead809ca67454d9683fcf2ba03456d6fe2c4abe2b07f0fbdbb2f1c1'

export const EVM_SIGNED_REQUEST_ID = calculateRequestId(EVM_SIGNED_REQUEST)

/** The key {@link EVM_SIGNED_REQUEST_MPC_ROOT_KEY} derives for {@link EVM_SIGNED_REQUEST}. */
export const EVM_SIGNED_REQUEST_SIGNING_KEY: RequestSigningKey = {
  publicKey:
    '0x0411bd4a9192afe82412b7013208d153d7809942b881f763dd3a210a880c91233d564c8d53bac2c5123be46ca17d057165883148d4a318caf431d3a1f08d500c7a',
  evmAddress: '0x18FCF77C73C0D245B1D8912d45548cBD21026A86',
  tronAddress: null,
}

/** The hash {@link EVM_SIGNED_REQUEST}'s transaction has once signed with {@link EVM_SIGNED_REQUEST_MPC_RESPONSE}. */
export const EVM_SIGNED_REQUEST_TRANSACTION_HASH =
  '0x787bc341cbe17a07839fbc565f1144418480fd0b984dee8864c80cfd07e61ba5'

/** The signature of {@link EVM_SIGNED_REQUEST} by {@link EVM_SIGNED_REQUEST_SIGNING_KEY}. */
export const EVM_SIGNED_REQUEST_MPC_RESPONSE: SignatureRespondedEvent = {
  requestId: EVM_SIGNED_REQUEST_ID,
  signature: {
    bigR: {
      x: hexToBytes('614f87206925ec1f11c103077862da20a7d82753e4779ce7318030e7f03e8643'),
      y: hexToBytes('0c4c82afa33bf47b96087daeada01cd17fc706ebd831d671fc5efd676f42ee39'),
    },
    s: hexToBytes('4578f2f6c22319c394b9de3295650b55286a6058706d826d4ca2d6146e89e9d5'),
    recoveryId: 1n,
  },
}

/** A signature of {@link EVM_SIGNED_REQUEST} by the secret key 0x22 repeated 32 times. */
export const EVM_SIGNED_REQUEST_FOREIGN_RESPONSE: SignatureRespondedEvent = {
  requestId: EVM_SIGNED_REQUEST_ID,
  signature: {
    bigR: {
      x: hexToBytes('877d94b5aebf1519a9228acdd19506032f9532476fb061c615b6ab8a839b8310'),
      y: hexToBytes('1f435737310b4fa03f5fd680565cc59b0119f6e253e8ab514446d0d28b793c3f'),
    },
    s: hexToBytes('55f966b4b0318d3ef0a99634d0347c2751d89b96e0da59a7ee2591227848cb9a'),
    recoveryId: 1n,
  },
}
