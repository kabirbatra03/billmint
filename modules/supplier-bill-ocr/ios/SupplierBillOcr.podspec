Pod::Spec.new do |s|
  s.name = 'SupplierBillOcr'
  s.version = '1.0.0'
  s.summary = 'On-device supplier bill text recognition'
  s.homepage = 'https://github.com/kabirbatra03/billmint'
  s.license = { :type => 'MIT' }
  s.author = 'BillMint'
  s.source = { :git => 'https://github.com/kabirbatra03/billmint.git' }
  s.platforms = { :ios => '16.4' }
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.source_files = '**/*.swift'
end
