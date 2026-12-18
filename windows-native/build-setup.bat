@echo off
setlocal
echo ====================================================
echo   Build WinAudio EQ-15 DSP (.NET 8 + Inno Setup)
echo ====================================================

echo [1/2] Mempublish binary Windows x64 self-contained...
dotnet publish WinAudioEQ15.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -p:IncludeNativeLibrariesForSelfExtract=true -o publish\win-x64
if %errorlevel% neq 0 (
    echo [ERROR] Gagal menjalankan dotnet publish. Pastikan .NET 8 SDK terpasang.
    exit /b 1
)

echo [2/2] Mengkompilasi WinAudioEQ15_Setup.exe via Inno Setup 6...
set ISCC="%ProgramFiles(x86)%\Inno Setup 6\ISCC.exe"
if not exist %ISCC% (
    echo [INFO] Inno Setup 6 tidak ditemukan di %ISCC%.
    echo File WinAudioEQ15.exe siap di folder publish\win-x64\
    exit /b 0
)

%ISCC% Installer\WinAudioEQ15_Setup.iss
if %errorlevel% neq 0 (
    echo [ERROR] Gagal membuat Setup.exe.
    exit /b 1
)

echo [SUKSES] Installer selesai dibuat di: Output\WinAudioEQ15_Setup.exe
endlocal
