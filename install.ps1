# Installs or updates T3dstudio on Windows.
#   irm https://raw.githubusercontent.com/Jamadriani/T3dstudio/main/install.ps1 | iex
# Set $env:T3DSTUDIO_DIR first to choose another folder.
& {
  $ErrorActionPreference = 'Stop'
  # Windows PowerShell draws its download progress bar so slowly that it dominates the download.
  $ProgressPreference = 'SilentlyContinue'
  $repository = 'https://github.com/Jamadriani/T3dstudio.git'
  $nodeVersion = '26.14.0'
  $nodeHashes = @{
    x64   = '3a86e25cddbf8d669289f91130c59ba6b0d4a0f4726a5a1d85f26ea50806920c'
    arm64 = '0ac064b041fe012ca8f95ee97f021f1d9538bb01b891d069a26a1874d1a17c20'
  }
  $folder = if ($env:T3DSTUDIO_DIR) { $env:T3DSTUDIO_DIR } else { Join-Path $HOME 'T3dstudio' }

  function Test-Command($name) { [bool](Get-Command $name -ErrorAction SilentlyContinue) }

  if (-not (Test-Command git)) {
    if (-not (Test-Command winget)) { throw 'Install Git from https://git-scm.com, open a new terminal and run this again.' }
    Write-Host 'Git is missing. Installing it with winget.'
    winget install --id Git.Git --exact --source winget
    $env:Path = "$env:Path;$env:ProgramFiles\Git\cmd;$env:LOCALAPPDATA\Programs\Git\cmd"
    if (-not (Test-Command git)) { throw 'Git was not found after installing it. Open a new terminal and run this again.' }
  }

  if (Test-Path (Join-Path $folder '.git')) {
    Write-Host "Updating $folder"
    git -C $folder pull --ff-only
    if ($LASTEXITCODE -ne 0) { throw "Could not update $folder. Local changes there may be in the way." }
  } elseif (Test-Path $folder) {
    throw "$folder already exists and is not a T3dstudio install. Set `$env:T3DSTUDIO_DIR to another folder."
  } else {
    Write-Host "Downloading T3dstudio to $folder"
    git clone --depth 1 $repository $folder
    if ($LASTEXITCODE -ne 0) { throw 'The download failed.' }
  }

  # An installed Node.js 24 or newer is fine. Otherwise keep a private copy inside the folder.
  $node = 'node'
  $major = if (Test-Command node) { [int]((node --version) -replace '^v(\d+)\..*', '$1') } else { 0 }
  if ($major -lt 24) {
    $arch = if ($env:PROCESSOR_ARCHITECTURE -eq 'ARM64' -or $env:PROCESSOR_ARCHITEW6432 -eq 'ARM64') { 'arm64' } else { 'x64' }
    $name = "node-v$nodeVersion-win-$arch"
    $tools = Join-Path $folder '.tools'
    $node = Join-Path $tools "$name\node.exe"
    if (-not (Test-Path $node)) {
      Write-Host "Downloading Node.js $nodeVersion for this folder only"
      New-Item -ItemType Directory -Force $tools | Out-Null
      $zip = Join-Path $tools "$name.zip"
      [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
      Invoke-WebRequest "https://nodejs.org/dist/v$nodeVersion/$name.zip" -OutFile $zip -UseBasicParsing
      if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $nodeHashes[$arch]) {
        Remove-Item $zip
        throw 'The Node.js download did not match its published checksum. Nothing was installed.'
      }
      Expand-Archive $zip -DestinationPath $tools -Force
      Remove-Item $zip
    }
  }

  & $node (Join-Path $folder 'setup.mjs')
  if ($LASTEXITCODE -ne 0) { throw 'Setup stopped. The message above says why. Running this again continues from there.' }
}
