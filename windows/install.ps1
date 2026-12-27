$ErrorActionPreference='Stop'
Set-Location "$PSScriptRoot\.."
$dest=Join-Path $env:LOCALAPPDATA 'Programs\MiiNMT'
New-Item -ItemType Directory -Force $dest,build | Out-Null
& ./sync/deps.ps1
if(!$env:JAVA_HOME){$env:JAVA_HOME="$env:ProgramFiles\Android\openjdk\jdk-21.0.8"}
New-Item -ItemType Directory -Force "$dest\sync\worker" | Out-Null
Copy-Item build/deps/*.jar,build/deps/LICENSE*.txt "$dest\sync" -Force
$sources=(Get-ChildItem sync -Filter *.java).FullName
& "$env:JAVA_HOME\bin\javac.exe" --release 8 -encoding UTF-8 -classpath 'build\deps\*' -d "$dest\sync\worker" @sources
if($LASTEXITCODE){throw 'Sync compilation failed'}
"$env:JAVA_HOME\bin\java.exe" | Set-Content -Encoding utf8 "$dest\sync\runtime.txt"
if(!(Test-Path build/webview2.zip)){
  Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg' -OutFile build/webview2.zip
}
if((Get-FileHash build/webview2.zip).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B'){throw 'Check WebView2 SDK package'}
Expand-Archive build/webview2.zip build/webview2 -Force
Copy-Item build/webview2/lib/net462/Microsoft.Web.WebView2.Core.dll,build/webview2/lib/net462/Microsoft.Web.WebView2.WinForms.dll,build/webview2/runtimes/win-x64/native/WebView2Loader.dll $dest -Force
Copy-Item docs $dest -Recurse -Force
$png=[IO.File]::ReadAllBytes((Resolve-Path 'docs/assets/app192.png'))
[byte[]]$ico=@(0,0,1,0,1,0,192,192,0,0,1,0,32,0)+[BitConverter]::GetBytes($png.Length)+@(22,0,0,0)+$png
[IO.File]::WriteAllBytes("$dest\NMT.ico",$ico)
$exe="$dest\NMT.exe"
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /platform:x64 /target:winexe "/out:$exe" "/win32icon:$dest\NMT.ico" "/reference:$dest\Microsoft.Web.WebView2.Core.dll" "/reference:$dest\Microsoft.Web.WebView2.WinForms.dll" /codepage:65001 windows\Study.cs
if($LASTEXITCODE){throw 'Compilation failed'}
$wsh=New-Object -ComObject WScript.Shell
foreach($folder in 'DesktopDirectory','Programs'){
  $link=$wsh.CreateShortcut((Join-Path ([Environment]::GetFolderPath($folder)) 'Мій НМТ.lnk'))
  $link.TargetPath=$exe
  $link.WorkingDirectory=$dest
  $link.IconLocation="$dest\NMT.ico,0"
  $link.Save()
}
Write-Output $exe
