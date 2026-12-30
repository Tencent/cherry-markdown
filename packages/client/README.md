# Cherry Markdown Desktop

Write Markdown in a local file, check the rendered page as you type, and compare revisions before saving. AI writing and inline completion are optional.

[Download a desktop release](https://github.com/Tencent/cherry-markdown/releases?q=client&expanded=true) · [Configure a model](#configure-a-model) · [Contribute](./CONTRIBUTING.md)

## Edit and preview Markdown

Choose **Split** in the status bar to put Markdown source on the left and the rendered document on the right. In the cycling plan below, the table becomes a route guide and the task list becomes a packing checklist.

![Split view showing Markdown headings, a quote, a route table and a checklist alongside the rendered page](./docs/screenshots/split-view.png)

- **Editing** — Switch between Cherry’s Source, Split and Preview views or edit directly in Milkdown’s WYSIWYG view. Use Focus mode to hide extra controls.
- **Files** — Open a folder in the explorer, browse recent files and return to a document’s local versions from the status bar.
- **Appearance and export** — Change the document and code themes, check the mobile preview, or export to Markdown, HTML, an image or Word.

## Review AI edits

After [configuring a model](#configure-a-model), open **Writing assistant → Polish**. Choose a selection or the entire article, add any instructions and click **Suggest edits**. The example below uses a simulated model response with three proposed edits.

![AI review showing inline deletions and additions, the proposed article and a list of three suggestions](./docs/screenshots/ai-review.png)

1. Use **Alt+↑** and **Alt+↓** to move between changes. Choose **Accept** or **Keep original** for each one.
2. Open **Preview selection** to read the draft with only the selected edits.
3. Click **Apply selected** and confirm. The app saves a local checkpoint before applying the changes.

You can keep typing in Source, Split and WYSIWYG during review. Editing a passage discards overlapping suggestions. Preview mode is read-only.

## Compare document versions

Open **History** in the status bar and choose a snapshot from the current document’s timeline. Here, only the first of the three suggestions was accepted. The new opening paragraph includes the total distance, while the original checklist heading and rain plan remain.

![Rendered version history highlighting the one accepted edit between the previous and selected snapshots](./docs/screenshots/version-history.png)

The left pane shows the previous version by default, or a blank page for the oldest snapshot. Switch the left pane to the current draft to see what a restore would change. Switch to source comparison to inspect line numbers and Markdown. Timeline settings control the local autosave delay, which defaults to one second.

Selecting a snapshot leaves your draft untouched. To restore a whole version, click the restore icon on its timeline row and confirm. The app backs up your draft locally first. Save the restored document to write it to disk.

## Writing tools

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
