# EVIE AI Assistant

EVIE is a modern AI assistant web app with a dashboard, chat, local memory, voice input, PDF preview, image analysis, web search, automation queue, and installable PWA shell.

## Run

From PowerShell:

```powershell
cd "C:\Users\athav\OneDrive\Documents\summa tha project\EVIE"
.\start-evie.ps1
```

Then open:

```text
http://localhost:5174
```

## Optional Model Link

EVIE runs without a model key in local mode. To connect an OpenAI-compatible model endpoint, set environment variables before starting:

```powershell
$env:OPENAI_API_KEY="your_api_key"
$env:EVIE_AI_MODEL="gpt-5"
.\start-evie.ps1
```

You can also point to another OpenAI-compatible endpoint:

```powershell
$env:EVIE_AI_ENDPOINT="http://localhost:11434/v1/chat/completions"
$env:EVIE_AI_MODEL="llama3.1"
.\start-evie.ps1
```
