import { SignetEventName } from '@sig-net/midnight'

import type { LifecycleWire } from './wire.ts'

/** The lifecycle of the local stack's Tron vault deposit, as the backend served it from the stack. */
export const LOCAL_TRON_LIFECYCLE_WIRE: LifecycleWire = {
  requestId: 'da356e0369cc1ce0bfc9c5e79fa155bd642cd7034b1e32ad2b9d35e3eae42e00',
  firstEventId: 164,
  destination: 'tron',
  events: [
    {
      id: 164,
      payload:
        '01da356e0369cc1ce0bfc9c5e79fa155bd642cd7034b1e32ad2b9d35e3eae42e0073281aa51ec7a5a10a357812caee907893bde1d7ddba1b269ac94e2281d43cf10202000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      transactionHash: '9b34eca9e5eb5e48da3d8ca166fc82680573fea0d22a10c56bece644588ffd45',
      blockHeight: 396,
      blockHash: 'bbe3e67ec0e438eb7fc17cdfa989a8529cd4cd3e1f466d9f228ab7126a367012',
      blockTime: '2026-12-15T07:46:54.001Z',
      roles: ['signer'],
      name: SignetEventName.SignBidirectionalEvent,
      inspection: {
        callChains: [
          {
            entryPoint: 'sendDeposit',
            address: '73281aa51ec7a5a10a357812caee907893bde1d7ddba1b269ac94e2281d43cf1',
            fallible: false,
            calls: [
              {
                entryPoint: 'signBidirectional',
                address: '3c3c636957ed036c75702c3bb416e705d26e03dd82a4b7aa63e2d8563006d9a2',
                fallible: false,
                calls: [],
              },
            ],
          },
        ],
        requestCell: {
          value: [
            '02',
            '73281aa51ec7a5a10a357812caee907893bde1d7ddba1b269ac94e2281d43cf1',
            '5633c5583da7423cdfe73aeabd4d85f86192c3858ed3f64ea6f3289c5c04c9',
            '',
            '01',
            '0022',
            '897640d084c59308',
            '752c9978a201',
            'f51ad078a201',
            '00e1f505',
            '412ccb1d5f4a31767eb7375f7609abbbe8b84ee8bb',
            '',
            '01',
            'a9059cbb',
            '02',
            '00000000000000000000000060e86da0ff4f76b9932b080f8be7c4aab3f6b04c',
            '00000000000000000000000000000000000000000000000000000000000f4240',
            '74726f6e3a373238313236343238',
            '',
            '',
            '5b7b226e616d65223a2273756363657373222c2274797065223a22626f6f6c227d5d',
            '',
          ],
          alignment: [
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 1,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 32,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 32,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 1,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 1,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 2,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 8,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 8,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 8,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 8,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 21,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 8,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 1,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 4,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 2,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 32,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 32,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 64,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 1,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 64,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 34,
              },
            },
            {
              tag: 'atom',
              value: {
                tag: 'bytes',
                length: 0,
              },
            },
          ],
        },
      },
    },
    {
      id: 166,
      payload:
        'da356e0369cc1ce0bfc9c5e79fa155bd642cd7034b1e32ad2b9d35e3eae42e003595ee81b6c6e108a57c1cf23b29a473159a92ada8c2120a0d5af6c22ca45fec3397f4da3024c7d5f7fdcf09e217669dde957e33517427bc25bd99bd837b6af579ec77228a8c223071f504d117ca91192eabf79f8cf0e00b0fddef6e29be19530100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      transactionHash: '34f6f9eb4b53387f7d7360e61f035757083b1bba378a60158b4fea3ef7da4eea',
      blockHeight: 399,
      blockHash: '56ce5a2ff7d9a7b2986ef3ceaecc5cb3bf407e4cd949c2bf98524d2a6cc02b0f',
      blockTime: '2026-12-15T07:47:12.001Z',
      roles: ['responder'],
      name: SignetEventName.SignatureRespondedEvent,
    },
    {
      id: 168,
      payload:
        'da356e0369cc1ce0bfc9c5e79fa155bd642cd7034b1e32ad2b9d35e3eae42e002c00000000000000000100000000000000147442d994989099b61820b2eb5c09c7d00f747088f07c8af69b4c8d03eab300f5223d064b67ec3b02dc9f88a45a416d584b92efeb515ad991c4ac3b682c290043ad5fc498f5990a1134f9e682604364854312d308e7398b831ca35e800969562122e04e634bd2d432db9a6c4ec1dd997412db8f1e53f7103c155beb90902b6d04f65a42228bd83d78d59fd88a28efc8f9885241559becd0cffe3a34eef05c570100000000000000000000000000000000000000000000000000000000000000000000000000000000000000000000',
      transactionHash: '90c09d82bbe028e0fd291ec88fd8c88b5bdc0a55c4a6b9c7d5a8717895155df5',
      blockHeight: 402,
      blockHash: 'bdaf86f00faeaafa42642ff8faa357045f6d188aaed8461c1125c891117961dc',
      blockTime: '2026-12-15T07:47:30.000Z',
      roles: ['responder'],
      name: SignetEventName.RespondBidirectionalEvent,
    },
  ],
}

export const LOCAL_TRON_REQUEST_ID =
  'da356e0369cc1ce0bfc9c5e79fa155bd642cd7034b1e32ad2b9d35e3eae42e00'

/** The MPC's secp256k1 public key of the local stack, uncompressed. */
export const LOCAL_MPC_SECP256K1_PUBLIC_KEY_HEX =
  '0x044b39b43fbb7f22b179b8d990ac425e07d483ff53ce4c94864a9f5901750323cd55cf9ba8a85d992145b9d55ef41384d25d26eaf58cfac73e9e7d7666a2cc0edf'

/** The id of the Tron transaction of {@link LOCAL_TRON_REQUEST_ID}. */
export const LOCAL_TRON_TRANSACTION_ID =
  '9285b95c803a0ecd7c3d2df2d538eba0755aaee66b8e146dda556df6e4c544d8'

/**
 * The body the Tron node answered to `walletsolidity/gettransactioninfobyid` for
 * {@link LOCAL_TRON_TRANSACTION_ID}.
 */
export const LOCAL_TRON_SOLIDIFIED_RECEIPT_BODY =
  '{"id": "9285b95c803a0ecd7c3d2df2d538eba0755aaee66b8e146dda556df6e4c544d8","fee": 1859000,"blockNumber": 44,"blockTimeStamp": 1797320846434,"contractResult": ["0000000000000000000000000000000000000000000000000000000000000000"],"contract_address": "412ccb1d5f4a31767eb7375f7609abbbe8b84ee8bb","receipt": {"energy_fee": 1859000,"energy_usage_total": 18590,"net_usage": 345,"result": "SUCCESS","energy_penalty_total": 5599},"log": [{"address": "2ccb1d5f4a31767eb7375f7609abbbe8b84ee8bb","topics": ["ddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef","000000000000000000000000664c93328ba1fa31fe1749de8ddeb9034aafbe0f","00000000000000000000000060e86da0ff4f76b9932b080f8be7c4aab3f6b04c"],"data": "00000000000000000000000000000000000000000000000000000000000f4240"}]}\n'

/** The bytes of the output cache object of {@link LOCAL_TRON_REQUEST_ID}. */
export const LOCAL_TRON_OUTPUT_CACHE_OBJECT_HEX = '00'
