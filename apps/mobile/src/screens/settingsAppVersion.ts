import appConfig from '../../app.json'

export function getMobileAppVersion(): string {
  return appConfig.expo.version
}