require 'json'

package = JSON.parse(File.read(File.join(__dir__, '..', 'package.json')))

Pod::Spec.new do |s|
  s.name = 'PlixPinnedHttp'
  s.version = package['version']
  s.summary = 'Pinned TLS HTTP for Plix mobile'
  s.license = 'MIT'
  s.authors = 'Plix'
  s.homepage = 'https://plix.tv'
  s.platform = :ios, '15.1'
  s.source = { :git => '' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end