const HEX_CHARS = '0123456789abcdef'

export type RandomInt = (maxExclusive: number) => number

export function pairingNameSuffix(randomInt: RandomInt = Math.floor): string {
  let suffix = ''
  for (let index = 0; index < 4; index += 1) {
    suffix += HEX_CHARS[randomInt(HEX_CHARS.length)] ?? '0'
  }
  return suffix
}