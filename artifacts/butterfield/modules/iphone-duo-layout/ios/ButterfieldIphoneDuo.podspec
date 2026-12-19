Pod::Spec.new do |s|
  s.name           = 'ButterfieldIphoneDuo'
  s.version        = '1.0.0'
  s.summary        = 'Native UIKit geometry and iPhone Duo trait bridge for Butterfield'
  s.description    = 'Exposes live UIKit size classes, multitasking state, fold divisions, camera occlusions, and vertical-bar edge traits with safe availability guards.'
  s.author         = 'Butterfield Cookies'
  s.homepage       = 'https://butterfieldcookies.com.au'
  s.platforms      = { :ios => '15.1' }
  s.swift_version  = '5.9'
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,mm,swift}'
end
