Pod::Spec.new do |s|
  s.name           = 'BrandedFoodDatabase'
  s.version        = '1.0.0'
  s.summary        = 'Bounded-memory branded food database processing for Calorie Tracker'
  s.description    = 'Streams checksums, gzip decompression, and JSON records without loading database files into JavaScript memory.'
  s.author         = 'Calorie Tracker'
  s.homepage       = 'https://github.com/everlastingcrown/calorie-tracker'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.libraries = 'z'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
