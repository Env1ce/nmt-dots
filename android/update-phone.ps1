# Run only from the local installation directory prepared with the signed APK.
param([Parameter(Mandatory=$true)][string]$Serial,[Parameter(Mandatory=$true)][string]$Sha256,[switch]$CheckOnly)
$ErrorActionPreference='Stop'
$adb=Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Android\android-sdk\platform-tools\adb.exe'
$apk=Join-Path $PSScriptRoot 'MiiNMT.apk'
$repo='https://api.github.com/repos/Env1ce/nmt-progress'
function Connect-PhoneKey([string]$publicKey){
    if($publicKey -notmatch '^ssh-rsa [A-Za-z0-9+/=]{400,750} MiiNMT$'){throw 'Не удалось прочитать открытый ключ приложения.'}
    $git=Join-Path $env:ProgramFiles 'Git\cmd\git.exe'
    $env:GCM_INTERACTIVE='Never'
    $env:GIT_TERMINAL_PROMPT='0'
    $inputLines=@('protocol=https','host=github.com','username=Env1ce','')
    $login=$inputLines | & $git credential fill | ConvertFrom-StringData
    if(!$login.password){throw 'Нужен доступ к GitHub через Git на этом ПК.'}
    $auth=@{Authorization=('Bearer '+$login.password);Accept='application/vnd.github+json'}
    $info=Invoke-RestMethod -Uri $repo -Headers $auth -DisableKeepAlive
    if(!$info.private -or $info.full_name -cne 'Env1ce/nmt-progress'){throw 'Требуется приватный репозиторий nmt-progress.'}
    $keys=Invoke-RestMethod -Uri "$repo/keys" -Headers $auth -DisableKeepAlive
    $shortKey=$publicKey -replace ' MiiNMT$',''
    if($keys | Where-Object {$_.key -ceq $shortKey -and !$_.read_only}){return}
    $title='Mii NMT - Android '+(Get-Date -Format 'yyyy-MM-dd HH-mm-ss')
    $body=@{key=$publicKey;title=$title;read_only=$false}|ConvertTo-Json
    $response=Invoke-RestMethod -Uri "$repo/keys" -Headers $auth -DisableKeepAlive -Method Post -ContentType application/json -Body $body
    if($response.read_only -or $response.key -cne $shortKey){throw 'GitHub не подтвердил привязку.'}
}
try {
    if(!(Test-Path $adb)){throw 'ADB не найден. Нужны Android SDK Platform Tools.'}
    if((Get-FileHash -LiteralPath $apk -Algorithm SHA256).Hash -cne $Sha256){throw 'Проверка файла APK не пройдена.'}
    if($CheckOnly){Write-Output 'APK and ADB checked';return}
    Write-Host 'Подключи Redmi по USB, разблокируй экран и оставь подключённым до конца проверки.'
    for($i=0;$i -lt 60;$i++){
        $found=& $adb devices | Where-Object { $_ -match ('^'+[regex]::Escape($Serial)+'\s+device$') }
        if($found){break}
        Start-Sleep -Seconds 2
    }
    if(!$found){throw 'Нет доступа к Redmi. Проверь кабель и разрешение отладки по USB.'}
    $version=(& $adb -s $Serial shell dumpsys package ua.env1ce.nmt | Select-String 'versionCode=(\d+)'|Select-Object -First 1)
    if(!$version -or [int]$version.Matches[0].Groups[1].Value -lt 3){
        Write-Host 'Подтверди установку на экране телефона, если появится запрос.'
        & $adb -s $Serial install --no-incremental -r $apk
        if($LASTEXITCODE -ne 0){throw 'Установка не завершена. Разреши установку приложения на Redmi и запусти ярлык повторно.'}
    }
    Write-Host 'Привязываю приложение к приватному репозиторию прогресса...'
    & $adb -s $Serial shell am start -W -a android.intent.action.MAIN -n ua.env1ce.nmt/.Study | Out-Null
    $remote='/sdcard/Android/data/ua.env1ce.nmt/files/progress.pub'
    for($i=0;$i -lt 30;$i++){
        $present=& $adb -s $Serial shell "if [ -s $remote ]; then cat $remote; fi"
        if($present){break}
        Start-Sleep -Seconds 1
    }
    if(!$present){throw 'Не найден открытый ключ. Открой Мій НМТ на телефоне и повтори запуск.'}
    Connect-PhoneKey (($present -join '').Trim())
    $appPid=(& $adb -s $Serial shell pidof ua.env1ce.nmt | Select-Object -First 1)
    & $adb -s $Serial shell am start -a ua.env1ce.nmt.SYNC -n ua.env1ce.nmt/.Study | Out-Null
    Write-Host 'Доступ настроен. Проверяю обмен с GitHub...'
    for($i=0;$i -lt 20;$i++){
        Start-Sleep -Seconds 2
        if($appPid -match '^\d+$'){
            $ok=& $adb -s $Serial logcat "--pid=$appPid" -d -t 100 NMT:I '*:S' | Select-String 'Progress synchronized'
            if($ok){break}
        }
    }
    if($ok){Write-Host 'Готово! Синхронизация подтверждена. Можно отключить телефон.' -ForegroundColor Green}
    else {Write-Host 'Приложение привязано. Обмен пока не подтверждён. Проверь интернет и нажми «Синхронізувати» в настройках приложения.' -ForegroundColor Yellow}
} catch {
    Write-Host $_.Exception.Message -ForegroundColor Red
    if($CheckOnly){throw}
} finally {
    if(!$CheckOnly){Read-Host 'Нажми Enter, чтобы закрыть окно'|Out-Null}
}
