import { hexToBytes, OutputKind, type RespondBidirectionalEvent } from '@sig-net/midnight'

import { EVM_SIGNED_REQUEST_ID } from './evm-sign-bidirectional-event.fixture'

// Attestations for EVM_SIGNED_REQUEST, minted in Node with `attestRespondBidirectional` from
// `@sig-net/midnight/testing`, which does not run in a browser.

/** The response key the request's MPC root key derives for its sender. */
export const EVM_SIGNED_REQUEST_RESPONSE_KEY =
  '0x04e38d243d446c4eb45030a594e734e3f754234c9144c6ec2bdaad5eb6e41d4ba0424e33b550b81d655492b753a33c91016dec9c25f76a23b0010b9a473224b7ef'

export const EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT = 9_000_000n

/** Over the single byte 1: the ERC20 transfer's `true`, Borsh serialised. */
export const EVM_SIGNED_REQUEST_EXECUTED_TRUE_ATTESTATION: RespondBidirectionalEvent = {
  requestId: EVM_SIGNED_REQUEST_ID,
  blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
  outputKind: OutputKind.executed,
  serializedOutputLength: 1n,
  outputHash: hexToBytes('964128a9faf20651ee613e71193d276de06718f194a8517e32805be89e1d6e00'),
  digest: hexToBytes('ac629904fe0cd2209a80acc623867cbab719038946045726fb7d013044fb8500'),
  signature: {
    bigR: {
      x: hexToBytes('398ca3a6231346394aa676dd761f9294cd5c8303293a1a39cd9af7d94e8c725d'),
      y: hexToBytes('99729f8fbd23e5ae799512d3645c2fa7a0b78c3bafbe04101cc17a68a4ac246f'),
    },
    s: hexToBytes('542d264cf5254f83f9c6d2f06292e7c3a1ad3f8f0d3aa9fc139c5589a4e672fb'),
    recoveryId: 1n,
  },
}

/** One attestation per output kind, each over an empty output. */
export const EVM_SIGNED_REQUEST_EMPTY_OUTPUT_ATTESTATIONS: Record<
  OutputKind,
  RespondBidirectionalEvent
> = {
  [OutputKind.executed]: {
    requestId: EVM_SIGNED_REQUEST_ID,
    blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
    outputKind: OutputKind.executed,
    serializedOutputLength: 0n,
    outputHash: hexToBytes('457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600'),
    digest: hexToBytes('0e252925a96a73896d162c995d37b8a00441a04e457cc37454ea105a5c71c300'),
    signature: {
      bigR: {
        x: hexToBytes('76c53ff2f97ae545c42cb47456c802a0d504388d796e6015d53b5c536404ad37'),
        y: hexToBytes('5295ab546e26afe29ed17b761af71762935a11154980ac314117e823723ed036'),
      },
      s: hexToBytes('660215657aa16da0c7369c8c85ffeffc21a73efe6d0ae06cbcf37219e892ee53'),
      recoveryId: 0n,
    },
  },
  [OutputKind.failed]: {
    requestId: EVM_SIGNED_REQUEST_ID,
    blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
    outputKind: OutputKind.failed,
    serializedOutputLength: 0n,
    outputHash: hexToBytes('457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600'),
    digest: hexToBytes('8a6202acf6dccb55c058c7cc68d331c7a14d2c6d3fb838758dcc87b2b4271700'),
    signature: {
      bigR: {
        x: hexToBytes('0e88af4e0b3d92bb8f5a34779a15aa0cc5b1f9fe3e3224e6b73235f8b470d45a'),
        y: hexToBytes('06ef48e00b3a368b57166ffcef9c54cda7575299910ff0a2de13b875dd6ad72e'),
      },
      s: hexToBytes('358f9a891b2cb60f916c5f47ef21e9b34d60658c06672f61805b8b275c01c270'),
      recoveryId: 0n,
    },
  },
  [OutputKind.unviable]: {
    requestId: EVM_SIGNED_REQUEST_ID,
    blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
    outputKind: OutputKind.unviable,
    serializedOutputLength: 0n,
    outputHash: hexToBytes('457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600'),
    digest: hexToBytes('a12195aed41486224005d9b80c65c75be453c71fd9d3fd4c6bec717d1e2c4100'),
    signature: {
      bigR: {
        x: hexToBytes('20ebf92214561a7808f409c57fcfe8ed490205f5c34cf23f28b67400feecbe12'),
        y: hexToBytes('34ab6123961552a242a791a2b5de5f9621f1e139bdeebd65038d032343bac53f'),
      },
      s: hexToBytes('5033f0a3282290c4b7eeb59b6e2657f9f696bbab734536426c97e8410660d087'),
      recoveryId: 1n,
    },
  },
}

/** A failed attestation over an empty output, by the secret key 0x22 repeated 32 times. */
export const EVM_SIGNED_REQUEST_FOREIGN_KEY_ATTESTATION: RespondBidirectionalEvent = {
  requestId: EVM_SIGNED_REQUEST_ID,
  blockHeight: EVM_SIGNED_REQUEST_ATTESTATION_BLOCK_HEIGHT,
  outputKind: OutputKind.failed,
  serializedOutputLength: 0n,
  outputHash: hexToBytes('457658ccd1c76524eb79c8b2b32db01dadf14adf6c74e27d870b31a941bce600'),
  digest: hexToBytes('8a6202acf6dccb55c058c7cc68d331c7a14d2c6d3fb838758dcc87b2b4271700'),
  signature: {
    bigR: {
      x: hexToBytes('1acb31ed57a40a533951149f7e81eb8fd74dd83923bf4c428626689b2eada5db'),
      y: hexToBytes('0508b8dde0c8bba93d1d1709be630a6a330a66b5ed4b426730d610aea046e367'),
    },
    s: hexToBytes('75cbb692d0501182b0bd950aacfbbf6ad5cc88fe542bfe4e28909803412d3394'),
    recoveryId: 1n,
  },
}
