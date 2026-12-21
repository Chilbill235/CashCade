# Generates branded BMP images used by the Windows NSIS installer.
# Run: powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/gen-installer-art.ps1
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$build = Join-Path $root 'build'
if (-not (Test-Path $build)) { New-Item -ItemType Directory -Path $build | Out-Null }

function New-Canvas([int]$w, [int]$h, [string]$top, [string]$bottom) {
  $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
  $rect = New-Object System.Drawing.Rectangle 0, 0, $w, $h
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.ColorTranslator]::FromHtml($top)), ([System.Drawing.ColorTranslator]::FromHtml($bottom)), 90
  $g.FillRectangle($brush, $rect)
  $brush.Dispose()
  return @{ bmp = $bmp; g = $g }
}

function New-Font([float]$size, [bool]$bold) {
  $style = if ($bold) { [System.Drawing.FontStyle]::Bold } else { [System.Drawing.FontStyle]::Regular }
  return New-Object System.Drawing.Font 'Segoe UI', $size, $style, ([System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-Logo($g, [int]$x, [int]$y, [int]$size) {
  $rect = New-Object System.Drawing.Rectangle $x, $y, $size, $size
  $path = New-Object System.Drawing.Drawing2D.GraphicsPath
  $r = [int]($size * 0.28)
  $d = $r * 2
  $path.AddArc($x, $y, $d, $d, 180, 90)
  $path.AddArc($x + $size - $d, $y, $d, $d, 270, 90)
  $path.AddArc($x + $size - $d, $y + $size - $d, $d, $d, 0, 90)
  $path.AddArc($x, $y + $size - $d, $d, $d, 90, 90)
  $path.CloseFigure()
  $brush = New-Object System.Drawing.Drawing2D.LinearGradientBrush $rect, ([System.Drawing.ColorTranslator]::FromHtml('#8fffe2')), ([System.Drawing.ColorTranslator]::FromHtml('#22d3a0')), 45
  $g.FillPath($brush, $path)
  $brush.Dispose(); $path.Dispose()
  $font = New-Font ([float]($size * 0.58)) $true
  $fmt = New-Object System.Drawing.StringFormat
  $fmt.Alignment = [System.Drawing.StringAlignment]::Center
  $fmt.LineAlignment = [System.Drawing.StringAlignment]::Center
  $textBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#04130d'))
  $g.DrawString('C', $font, $textBrush, (New-Object System.Drawing.RectangleF $x, ($y + 1), $size, $size), $fmt)
  $font.Dispose(); $textBrush.Dispose(); $fmt.Dispose()
}

# Header (shown at the top of every installer page): 150 x 57
$header = New-Canvas 150 57 '#0b0f17' '#070a10'
$g = $header.g
$g.FillRectangle((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(70, 78, 242, 192))), 0, 54, 150, 3)
Draw-Logo $g 104 12 32
$font = New-Font 14 $true
$white = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#e8eef8'))
$mint = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#4ef2c0'))
$g.DrawString('Cashcade', $font, $white, 12, 14)
$small = New-Font 9 $false
$g.DrawString('Windows desktop', $small, $mint, 13, 32)
$header.bmp.Save((Join-Path $build 'installerHeader.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$g.Dispose(); $header.bmp.Dispose()

# Sidebar (welcome/finish pages): 164 x 314
$side = New-Canvas 164 314 '#0c1320' '#05070c'
$g = $side.g
$glow = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(36, 78, 242, 192))
$g.FillEllipse($glow, -60, -50, 210, 190)
$glow2 = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(30, 139, 92, 246))
$g.FillEllipse($glow2, 50, 150, 180, 180)
Draw-Logo $g 20 28 46
$brand = New-Font 22 $true
$g.DrawString('Cashcade', $brand, $white, 20, 84)
$tag = New-Font 10 $false
$g.DrawString('Get paid for offers, surveys and apps.', $tag, $mint, 20, 114)
$features = @('Instant crypto payouts', 'Live site updates', 'Native Windows alerts', 'Secure sign-out on close')
$fFont = New-Font 11 $false
$muted = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#b7c4d6'))
$dot = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#4ef2c0'))
$y = 160
foreach ($f in $features) {
  $g.FillEllipse($dot, 22, ($y + 5), 5, 5)
  $g.DrawString($f, $fFont, $muted, 34, $y)
  $y += 24
}
$g.DrawString('cashcade.gg', $small, $muted, 20, 286)
$side.bmp.Save((Join-Path $build 'installerSidebar.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
$g.Dispose(); $side.bmp.Dispose()

# Uninstaller sidebar: same artwork
Copy-Item (Join-Path $build 'installerSidebar.bmp') (Join-Path $build 'uninstallerSidebar.bmp') -Force

Write-Host 'Installer artwork written to build/'
