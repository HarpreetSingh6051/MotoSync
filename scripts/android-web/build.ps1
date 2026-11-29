param(
  [Parameter(Mandatory)][string]$ExportDirectory,
  [Parameter(Mandatory)][string]$OutputApk
)
$ErrorActionPreference = 'Stop'
$site = (Resolve-Path -LiteralPath $ExportDirectory).Path
$apk = [IO.Path]::GetFullPath($OutputApk)
$project = (Resolve-Path "$PSScriptRoot/../..").Path
$sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } else { "$env:LOCALAPPDATA/Android/Sdk" }
$tools = "$sdk/build-tools/35.0.0"
$platform = "$sdk/platforms/android-36/android.jar"
$stage = Join-Path ([IO.Path]::GetTempPath()) ("motosync-apk-" + [guid]::NewGuid())
function Run($program, [string[]]$arguments) {
  & $program @arguments
  if ($LASTEXITCODE) { throw "$program exited with $LASTEXITCODE" }
}
New-Item -ItemType Directory "$stage/res/drawable-nodpi","$stage/classes" | Out-Null
Copy-Item "$project/assets/images/icon.png" "$stage/res/drawable-nodpi/icon.png"
Run javac @('-source','8','-target','8','-classpath',$platform,'-d',"$stage/classes","$PSScriptRoot/MainActivity.java")
Run jar @('cf',"$stage/classes.jar",'-C',"$stage/classes",'.')
Run "$tools/d8.bat" @('--lib',$platform,'--min-api','24','--output',$stage,"$stage/classes.jar")
Run "$tools/aapt2.exe" @('compile','--dir',"$stage/res",'-o',"$stage/res.zip")
Run "$tools/aapt2.exe" @('link','-I',$platform,'--manifest',"$PSScriptRoot/AndroidManifest.xml",'-o',"$stage/unsigned.apk","$stage/res.zip")
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [IO.Compression.ZipFile]::Open("$stage/unsigned.apk",'Update')
try {
  [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,"$stage/classes.dex",'classes.dex')
  foreach ($file in Get-ChildItem -LiteralPath $site -Recurse -File -Force) {
    if ($file.Extension -eq '.apk') { continue }
    $name = [IO.Path]::GetRelativePath($site,$file.FullName).Replace('\','/')
    [void][IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$file.FullName,"assets/site/$name")
  }
} finally { $zip.Dispose() }
Run "$tools/zipalign.exe" @('-f','4',"$stage/unsigned.apk","$stage/aligned.apk")
Run "$tools/apksigner.bat" @('sign','--ks',"$env:USERPROFILE/.android/debug.keystore",'--ks-pass','pass:android','--out',$apk,"$stage/aligned.apk")
Run "$tools/apksigner.bat" @('verify','--verbose',$apk)

