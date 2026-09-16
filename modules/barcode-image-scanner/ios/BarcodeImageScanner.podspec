Pod::Spec.new do |s|
  s.name           = 'BarcodeImageScanner'
  s.version        = '1.0.0'
  s.summary        = 'Still-image barcode scanning for Calorie Tracker'
  s.description    = 'Decodes product barcodes from local images with Apple Vision.'
  s.author         = 'Calorie Tracker'
  s.homepage       = 'https://github.com/everlastingcrown/calorie-tracker'
  s.license        = { :type => 'MIT' }
  s.platforms      = { :ios => '15.1' }
  s.source         = { :git => '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Vision'
  s.source_files = '**/*.{h,m,mm,swift,hpp,cpp}'
end
