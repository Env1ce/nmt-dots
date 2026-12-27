param([string]$Sdk="${env:ProgramFiles(x86)}\Android\android-sdk")
$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
& ./sync/deps.ps1
if(!$env:JAVA_HOME) { $env:JAVA_HOME="$env:ProgramFiles\Android\openjdk\jdk-21.0.8" }
$env:Path="$env:JAVA_HOME\bin;$Sdk\build-tools\37.0.0;$env:Path"
$jar="$Sdk\platforms\android-36\android.jar"
$keys=Join-Path $env:LOCALAPPDATA 'MiiNMT\signing'
$out="build\apk"
New-Item -ItemType Directory -Force $keys,"$out\res\drawable","$out\src","$out\classes","$out\dex" | Out-Null
function Invoke-BuildStep {param($tool) & $tool @args; if($LASTEXITCODE -ne 0){throw "$tool failed"} }
Copy-Item android/res/drawable/book.xml "$out\res\drawable"
Copy-Item docs/assets/app192.png "$out\res\drawable\logo.png"
Invoke-BuildStep aapt2 compile --dir "$out\res" -o "$out\res.zip"
Invoke-BuildStep aapt2 link -I $jar --manifest android/AndroidManifest.xml --java "$out\src" -o "$out\base.apk" "$out\res.zip"
$sources=(Get-ChildItem android,sync,"$out\src" -Recurse -Filter *.java).FullName
Invoke-BuildStep javac --release 8 -encoding UTF-8 -classpath "$jar;build\deps\jsch.jar" -d "$out\classes" @sources
$classfiles=(Get-ChildItem "$out\classes" -Recurse -Filter *.class).FullName
Invoke-BuildStep d8 --min-api 26 --lib $jar --output "$out\dex" @classfiles build/deps/jsch.jar
$bundle=Join-Path $out ([guid]::NewGuid().ToString())
New-Item -ItemType Directory $bundle | Out-Null
Copy-Item docs "$bundle\assets" -Recurse
Copy-Item build/deps/LICENSE*.txt "$bundle\assets"
Invoke-BuildStep jar uf "$out\base.apk" -C "$out\dex" classes.dex -C $bundle assets
if(!(jar tf "$out\base.apk" | Select-String '^assets/assets/trail.webp$')){throw 'Missing Android assets'}
Invoke-BuildStep zipalign -f 4 "$out\base.apk" "$out\app.apk"
if(!(Test-Path "$keys\pin.txt")){
  if(Test-Path "$keys\release.p12"){throw 'Existing signing key requires its original password.'}
  $pin=[Guid]::NewGuid().ToString('N')+[Guid]::NewGuid().ToString('N')
  ConvertTo-SecureString $pin -AsPlainText -Force | ConvertFrom-SecureString | Set-Content "$keys\pin.txt"
}
$env:NMT_PIN=[Net.NetworkCredential]::new('',(Get-Content "$keys\pin.txt"|ConvertTo-SecureString)).Password
try {
  if(!(Test-Path "$keys\release.p12")){
    Invoke-BuildStep keytool -genkeypair -alias nmt -keyalg RSA -keysize 3072 -validity 10000 -keystore "$keys\release.p12" '-storepass:env' NMT_PIN -dname 'CN=Mii NMT'
  }
  Invoke-BuildStep apksigner sign --ks "$keys\release.p12" --ks-pass env:NMT_PIN --out build/MiiNMT.apk "$out\app.apk"
  Invoke-BuildStep apksigner verify --verbose build/MiiNMT.apk
} finally { Remove-Item Env:NMT_PIN }
