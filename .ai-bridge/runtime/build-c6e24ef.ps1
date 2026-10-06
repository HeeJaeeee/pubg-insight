$ErrorActionPreference = "Stop"
$sha = "c6e24ef762cb7ab619c66594261120afeb60ec91"
$rt = "E:\Dev\PUBG Insight-v2\.ai-bridge\runtime"
$src = "$rt\release-src-c6e24ef"
$key = [IO.File]::ReadAllText("$rt\turnstile-site-key.txt").Trim()
if (-not $key) { throw "empty turnstile site key" }
Set-Location $src
docker buildx build --platform linux/arm64 --load --build-arg VCS_REF=$sha --build-arg NEXT_PUBLIC_TURNSTILE_SITE_KEY=$key --build-arg NEXT_PUBLIC_KAKAO_ENABLED=true -f apps/web/Dockerfile -t "pubg-insight-web:$sha" .
if ($LASTEXITCODE -ne 0) { throw "web build failed" }
docker buildx build --platform linux/arm64 --load --build-arg VCS_REF=$sha -f backend/Dockerfile -t "pubg-insight-backend:$sha" .
if ($LASTEXITCODE -ne 0) { throw "backend build failed" }
docker save -o "$rt\pubg-insight-c6e24ef-arm64-images.tar" "pubg-insight-web:$sha" "pubg-insight-backend:$sha"
if ($LASTEXITCODE -ne 0) { throw "save failed" }
"BUILD_DONE"





