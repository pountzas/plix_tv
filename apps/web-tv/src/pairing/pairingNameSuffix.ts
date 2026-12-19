const HEX_CHARS = '0123456789abcdef'

type RandomInt = (maxExclusive: number) => number

function defaultRandomInt(maxExclusive: number): number {
  return Math.floor(Math.random() * maxExclusive)
}

export function pairingNameSuffix(randomInt: RandomInt = defaultRandomInt): string {
  let suffix = ''
  for (let index = 0; index < 4; index += 1) {
    suffix += HEX_CHARS[randomInt(HEX_CHARS.length)] ?? '0'
  }
  return suffix
}