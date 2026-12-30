# AI writing tools

| Tool              | What it sends to your model                           | What you can do with the result                                                                                                        |
| ----------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| Write             | Your brief and skill instructions                     | Preview Markdown as it arrives. Insert at the cursor, start or end, replace a selection, or confirm replacement of the whole document. |
| Polish            | The selection or entire article and your instructions | Review individual edits and apply the ones you select.                                                                                 |
| Summary           | The entire article and your instructions              | Read an overview, strengths and suggestions without changing the draft.                                                                |
| Inline completion | Recent text before the cursor                         | Press Tab to accept or Esc to dismiss. Continuing to type also dismisses the suggestion.                                               |

**Skills.** In **Settings → Skills**, edit, enable or reset built-in skills. Create a custom skill from a writing tool and your own instructions, or import skills from JSON. Changes to skills take effect immediately.

**Generation history.** Search, reopen, reuse or delete earlier responses in the assistant. The app stores prompts, generated text, skill and model names, timing and completion status locally in IndexedDB, separately from document snapshots. Versions are grouped by task, skill and request. Polish and Summary also use a digest of the source passage. Stopping a stream keeps the partial response. If local storage fails, retry saving while the result is still in memory. Prompts and responses may contain sensitive information.

**Inline completion** starts off. Enable it in the status bar or **Settings → Inline completion**. By default, pausing for 350 ms at the end of a line sends up to 500 preceding characters. Adjust the delay, context size and suggestion length in settings. Code blocks require a separate opt-in. Direct typing and IME commits can trigger completion. Review sessions, programmatic inserts and restores do not. Completion can run alongside other writing requests, and each request may incur charges.

## Configure a model

1. Open **Settings → Model configuration** or click the model at the bottom of the assistant.
2. Choose an OpenAI-compatible endpoint, Anthropic Messages, Gemini or Tencent Cloud TokenHub. Enter your API key if required.
3. Click **Fetch models** or enter the model ID manually. **Test connection** sends a short prompt without document text and may incur a charge. Click the result to inspect the response type, time to first text for streams and total duration.
4. Enable the model and click **Save**. All writing tools share this model.

### Output and reasoning

The app remembers **Output mode** and **Deep thinking** per protocol, endpoint and model. **Auto** tries streaming first. If the provider returns a full response, Auto uses full responses for that model for the rest of the session. Choose **Stream** to try streaming again. Requests are never repeated automatically.

Available reasoning levels depend on the protocol and model ID. Unknown models use provider defaults. Models that always reason only show supported levels. Inline completion requests a full response and disables reasoning when possible, otherwise using the lowest known effort.

### Endpoints and API keys

Custom endpoints must use HTTPS or loopback HTTP. TokenHub uses a fixed service URL. Requests with a key use the native desktop HTTP client. A keyless OpenAI-compatible endpoint must allow WebView requests via CORS.

The desktop app saves keys in Windows Credential Manager, macOS Keychain or Linux Secret Service. On Linux, start and unlock a Secret Service provider first. Settings only display whether a key is saved. Users upgrading from session-only storage need to enter and save the key once.

Keys are scoped to the protocol and endpoint. Changing models on the same endpoint reuses its key. Switching endpoints keeps the previous key in the system store. Return to that protocol and URL to replace or delete the key, then click **Save**. Deleting a key disables inline completion.
