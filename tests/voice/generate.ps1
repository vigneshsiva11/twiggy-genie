# Run in PowerShell on Windows from the repository root. Does not read microphone files.
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech
$directory = Join-Path $PWD ".local/voice-generated"
New-Item -ItemType Directory -Path $directory -Force | Out-Null
$matrix = node --input-type=module -e "import {matrix} from './tests/voice/matrix.mjs';console.log(JSON.stringify(matrix))" | ConvertFrom-Json
$voices = [System.Speech.Synthesis.SpeechSynthesizer]::new()
try {
  $available = @($voices.GetInstalledVoices() | Where-Object Enabled | ForEach-Object { $_.VoiceInfo })
} finally { $voices.Dispose() }
foreach ($entry in $matrix.PSObject.Properties) {
  $step = 0
  foreach ($turn in $entry.Value) {
    $step++
    $speech = [System.Speech.Synthesis.SpeechSynthesizer]::new()
    try {
      $culture = if ($entry.Name -match "^(H|M02|M06|S01)") { "hi" } else { "en" }
      $options = @($available | Where-Object { $_.Culture.TwoLetterISOLanguageName -eq $culture })
      $spoken = [string]$turn[0]
      if (!$options.Count) {
        # English SAPI voices silently produce empty files for Devanagari.
        $options = $available
        $roman = @{ H08 = "Mere cart mein kya hai"; H09 = "Mujhe dosa dikhao"; H10 = "Mujhe teekha nahi chahiye" }
        if ($roman.ContainsKey($entry.Name)) { $spoken = $roman[$entry.Name] }
      }
      $speech.SelectVoice($options[([int]$entry.Name.Substring(1) + $step) % $options.Count].Name)
      $speech.Rate = -1
      $speech.SetOutputToWaveFile((Join-Path $directory "$($entry.Name)-$step.wav"))
      $speech.Speak($spoken)
    } finally { $speech.Dispose() }
    if ((Get-Item (Join-Path $directory "$($entry.Name)-$step.wav")).Length -lt 1024) {
      throw "Empty speech clip. Choose a compatible language pack."
    }
  }
}
