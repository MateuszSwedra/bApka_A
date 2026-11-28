# Upload bApka ESP32 — dziala bez `pio` w PATH
$ErrorActionPreference = "Continue"
$PioPy = Join-Path $env:USERPROFILE ".platformio\penv\Scripts\python.exe"
$Esptool = Join-Path $env:USERPROFILE ".platformio\packages\tool-esptoolpy\esptool.py"
$Build = Join-Path $PSScriptRoot ".pio\build\esp32dev"
$Port = if ($args[0]) { $args[0] } else { "COM7" }

if (-not (Test-Path $PioPy)) { Write-Host "Brak PlatformIO python"; exit 1 }
if (-not (Test-Path "$Build\firmware.bin")) {
  Write-Host "Brak builda — kompiluje..." -ForegroundColor Cyan
  & (Join-Path $env:USERPROFILE ".platformio\penv\Scripts\pio.exe") run
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

Write-Host ""
Write-Host "=== UPLOAD ESP32 ($Port) ===" -ForegroundColor Cyan
Write-Host "1) Przytrzymaj przycisk BOOT"
Write-Host "2) Nacisnij i PUSZC EN/RST (nadal trzymaj BOOT)"
Write-Host "3) Nacisnij Enter tutaj (BOOT nadal wcisniety)"
Write-Host "4) Jak zobaczysz Writing... — mozesz puscic BOOT"
Write-Host ""
Read-Host "Gotowy? Enter"

& $PioPy $Esptool --chip esp32 --port $Port --baud 115200 `
  --before no_reset --after hard_reset --no-stub `
  write_flash -fm dio -ff 40m -fs 4MB `
  0x1000 "$Build\bootloader.bin" `
  0x8000 "$Build\partitions.bin" `
  0x10000 "$Build\firmware.bin"

if ($LASTEXITCODE -eq 0) {
  Write-Host "UPLOAD OK" -ForegroundColor Green
} else {
  Write-Host "UPLOAD FAIL — sprobuj jeszcze raz (BOOT+EN, inny kabel USB)" -ForegroundColor Red
}
exit $LASTEXITCODE
