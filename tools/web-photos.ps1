<#
  Makes web-sized copies of the card's photos for deploying.
  - Longest side at most 1600 px, JPEG quality 82.
  - Applies the camera's rotation tag, then drops all metadata (camera, date, GPS).
  - Originals are never touched. Copies go to .deploy/web-photos/ (git-ignored).
  - Files Windows can't decode (e.g. WEBP) are copied as they are.

  Run from the project folder:  powershell -NoProfile -File tools/web-photos.ps1
#>
param(
  [string]$Source = 'photos',
  [string]$Target = '.deploy/web-photos',
  [int]$MaxSide = 1600,
  [long]$Quality = 82
)

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $Target | Out-Null
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object MimeType -eq 'image/jpeg'
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), $Quality

# EXIF orientation value -> how to turn the pixels upright
$turn = @{
  2 = 'RotateNoneFlipX'; 3 = 'Rotate180FlipNone'; 4 = 'Rotate180FlipX'; 5 = 'Rotate90FlipX'
  6 = 'Rotate90FlipNone'; 7 = 'Rotate270FlipX'; 8 = 'Rotate270FlipNone'
}

Get-ChildItem $Source -File | Where-Object Name -ne '.gitkeep' | ForEach-Object {
  $file = $_   # inside catch {}, $_ becomes the error, so keep the file here
  $out = Join-Path $Target $file.Name
  try {
    $img = [System.Drawing.Image]::FromFile($file.FullName)
  } catch {
    Copy-Item $file.FullName $out -Force
    "{0,-16} copied as-is (not decodable here)" -f $file.Name
    return
  }
  try {
    if ($img.PropertyIdList -contains 0x0112) {
      $o = [int]$img.GetPropertyItem(0x0112).Value[0]
      if ($turn.ContainsKey($o)) { $img.RotateFlip([System.Drawing.RotateFlipType]$turn[$o]) }
    }
    $scale = [math]::Min(1.0, [double]$MaxSide / [math]::Max($img.Width, $img.Height))  # 1.0, not 1: an int would round the scale
    $w = [int][math]::Round($img.Width * $scale)
    $h = [int][math]::Round($img.Height * $scale)
    $bmp = New-Object System.Drawing.Bitmap $w, $h   # a fresh bitmap carries no metadata
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = 'HighQualityBicubic'
    $g.SmoothingMode = 'HighQuality'
    $g.PixelOffsetMode = 'HighQuality'
    $g.DrawImage($img, 0, 0, $w, $h)
    $g.Dispose()
    $bmp.Save($out, $jpeg, $params)
    # An already well-compressed photo can grow when re-saved; try a lower quality then
    foreach ($q in 74, 66) {
      if ((Get-Item $out).Length -le $file.Length) { break }
      $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), ([long]$q)
      $bmp.Save($out, $jpeg, $params)
    }
    $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), $Quality
    $bmp.Dispose()
    "{0,-16} {1,5}x{2,-5} {3,6:N0} KB -> {4,6:N0} KB" -f $file.Name, $w, $h, ($file.Length / 1KB), ((Get-Item $out).Length / 1KB)
  } finally {
    $img.Dispose()
  }
}
