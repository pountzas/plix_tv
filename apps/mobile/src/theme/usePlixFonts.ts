import { Inter_400Regular } from '@expo-google-fonts/inter'
import { RobotoMono_400Regular } from '@expo-google-fonts/roboto-mono'
import { useFonts } from 'expo-font'
import { fonts } from './tokens'

export function usePlixFonts(): { fontsReady: boolean; fontError: Error | null } {
  const [loaded, error] = useFonts({
    [fonts.sans]: Inter_400Regular,
    [fonts.mono]: RobotoMono_400Regular,
  })
  return { fontsReady: loaded, fontError: error ?? null }
}