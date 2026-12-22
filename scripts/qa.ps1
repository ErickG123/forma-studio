param(
  [ValidateSet('Smoke', 'Unit', 'Engine', 'Editor', 'Sculpting', 'Painting', 'Rigging', 'CSG', 'UVPainting', 'Storage', 'Security', 'Playability', 'Multiplayer', 'Performance', 'E2E', 'Visual', 'Release', 'All')]
  [string]$Suite = 'All'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root

try {
  Write-Host "[PLAYABLE RELEASE V1] Executando suite: $Suite" -ForegroundColor Cyan

  switch ($Suite) {
    'Smoke' {
      npm run typecheck
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:server
      exit $LASTEXITCODE
    }
    'Unit' {
      npm run test:server
      exit $LASTEXITCODE
    }
    'Engine' {
      npm run test:engine
      exit $LASTEXITCODE
    }
    'Editor' {
      npm run test:engine
      exit $LASTEXITCODE
    }
    'Painting' {
      npm run test:engine
      exit $LASTEXITCODE
    }
    'Rigging' {
      node --test tests/engine/rigging.test.mjs
      exit $LASTEXITCODE
    }
    'CSG' {
      node --test tests/engine/csg.test.mjs
      exit $LASTEXITCODE
    }
    'UVPainting' {
      node --test tests/engine/uv-layers.test.mjs
      exit $LASTEXITCODE
    }
    'Storage' {
      node --test tests/server/storage-v2.test.mjs
      exit $LASTEXITCODE
    }
    'Release' {
      npm run typecheck
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run build
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm test
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:performance
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:e2e
      exit $LASTEXITCODE
    }
    'Sculpting' {
      npm run test:sculpting
      exit $LASTEXITCODE
    }
    'Security' {
      npm run build
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:security
      exit $LASTEXITCODE
    }
    'Playability' {
      npm run test:playability
      exit $LASTEXITCODE
    }
    'Multiplayer' {
      npm run test:playability
      exit $LASTEXITCODE
    }
    'Performance' {
      npm run test:performance
      exit $LASTEXITCODE
    }
    'E2E' {
      npm run test:e2e
      exit $LASTEXITCODE
    }
    'Visual' {
      npm run test:e2e
      exit $LASTEXITCODE
    }
    'All' {
      npm run typecheck
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run build
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm test
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:performance
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
      npm run test:e2e
      exit $LASTEXITCODE
    }
  }
} finally {
  Pop-Location
}
