Pod::Spec.new do |s|
  s.name           = 'ICloudBackup'
  s.version        = '1.0.0'
  s.summary        = 'iCloud Drive backup bridge for Calorie Tracker'
  s.description    = 'Reads and writes the portable Calorie Tracker backup in an iCloud container.'
  s.author         = 'Calorie Tracker'
  s.homepage       = 'https://github.com/everlastingcrown/calorie-tracker'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
