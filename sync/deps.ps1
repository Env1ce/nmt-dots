$ErrorActionPreference='Stop'
New-Item -ItemType Directory -Path build/deps -Force | Out-Null
function Get-SyncDependency($file,$url,$sha){
    if(!(Test-Path $file)){Invoke-WebRequest "https://repo.maven.apache.org/maven2/$url" -OutFile $file}
    if((Get-FileHash $file).Hash -ne $sha){throw "Checksum mismatch for $file"}
}
Get-SyncDependency build/deps/jsch.jar 'com/github/mwiede/jsch/2.28.10/jsch-2.28.10.jar' DF69BF8C042E9335FDD11542EAB6F27413105F4B9789C56F0FFAF5C72A2ABC38
Get-SyncDependency build/deps/json.jar 'org/json/json/20250517/json-20250517.jar' 3EA61B2A06E31EDF1C91134FE9106B0EBB16628BE169F3DB75BC7A2B06B45796
Add-Type -AssemblyName System.IO.Compression.FileSystem
$archive=[System.IO.Compression.ZipFile]::OpenRead((Resolve-Path build/deps/jsch.jar))
try {
    foreach($entry in $archive.Entries|Where-Object { $_.FullName -like 'META-INF/LICENSE*.txt' }){
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path (Resolve-Path build/deps) $entry.Name),$true)
    }
} finally { $archive.Dispose() }
