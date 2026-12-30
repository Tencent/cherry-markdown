# Cherry Markdown

The desktop app for Cherry Markdown.

### AI writing assistant

Open **Settings → Model configuration** or click the model at the bottom of the assistant. Select OpenAI compatible, Anthropic Messages, Gemini or Tencent Cloud TokenHub. Enter the API key, then click **Fetch models** to search the service catalog or type the model ID manually. Enable the model and save your settings. Requests with a key go through the desktop app's native HTTP client. Custom base URLs must use HTTPS or loopback HTTP. A custom OpenAI-compatible endpoint without a key must allow WebView requests via CORS. TokenHub uses its fixed service URL. **Test connection** sends a short prompt without document text and may incur charges.

The **Deep thinking** menu shows the effort levels recognized for the selected protocol and model ID. Unknown models use provider defaults. Models that always reason show only the available effort levels. Inline completions request a single full reply and disable thinking when possible, otherwise using the lowest known effort.

**Output mode** and reasoning preferences are saved per protocol, endpoint and model. Auto requests a stream first. If the service replies in full, Auto uses full responses for that model for the rest of the session. Choose Stream to request streaming again. A request is never repeated automatically. Click the connection test result for received output type, first text timing when streamed, and total duration.

One model serves all features. After entering your API key, click **Save**. Rust stores the key in Windows Credential Manager, macOS Keychain or Linux Secret Service. On Linux, a running, unlocked Secret Service provider is required. The settings page only receives the saved status. You can replace or delete the key and then save to confirm. Deleting the key turns off inline completion. If the store is unavailable, unlock it and retry.

Credentials are scoped to the protocol and endpoint. Switching endpoints keeps the previous credential in the system store. Return to the previous protocol and URL to manage it. Model changes on the same endpoint reuse its key. Users upgrading from the session-only version need to enter and save their key once.

- **Write** sends your brief and skill instructions. Watch incoming text as it arrives and preview the Markdown. Insertion uses the latest cursor or selection. The menu also supports inserting at the beginning or end, replacing a selection, and replacing the entire document after confirmation.
- **Polish** sends the selection or the entire article. Review the diff or clean copy before replacing text.
- **Summary** sends the entire article for an overview, strengths and suggestions. It never changes the document.
- **Custom skills** combine one of these behaviors with your own instructions.

**Generation history** is separate from document versions. The assistant stores prompts, generated text, skill and model names, timing and completion status locally in IndexedDB. Versions are grouped by task, skill and request. For polish and summary, the group also includes a digest of the source passage. No API key field is stored in history. Generated text or prompts may include sensitive content. You can search, reopen, reuse and delete individual versions. Stopping a stream preserves received text as an incomplete version. A storage failure leaves the version in memory with a retry action.

Under **Manage skills**, enable or edit built-ins, restore defaults and create custom skills. Import custom skills from JSON. Skill saves, imports, deletions and toggles take effect immediately, independently of other settings.

Inline completion runs independently while Write, Polish or Summary is generating. Requests may overlap and each may incur charges. Only direct typing in the document or an IME commit starts completion. Review sessions, programmatic inserts and version restores do not trigger it. Inline completion starts off. Enable it from the status bar or **Settings → Inline completion**. By default, a 350 ms pause at the end of a line sends up to 500 preceding characters to the configured endpoint. Adjust the delay, context size and suggestion length there. Completion in code blocks is opt-in. Press Tab to accept a suggestion or Esc to dismiss it. Continuing to type also dismisses it.

### Document history

Open **History** from the status bar to see local snapshots for the current document. Adjust the autosave delay in the timeline settings (default 1,000 ms). Select a snapshot to see it on the right, with the preceding snapshot on the left. The oldest available snapshot is compared with a blank document. Switch the left side to the current draft to see what restoring would change. Both panes render Markdown by default. Switch to source comparison to see line numbers and markup.

Selecting a snapshot leaves the draft untouched. To restore the entire version, click the restore icon on its timeline row and confirm. The app backs up the current draft locally before replacing it. Save the document to write the restored text to disk.

### Review AI suggestions

Generate a polish suggestion to review individual changes. Use Alt+Up/Down to move between changes. Source, split and WYSIWYG editors support typing during review. Suggestions overlapping a manual edit are discarded. Pure preview uses a read-only comparison. Review the selected changes before confirming. The app saves a local checkpoint and applies only the selected changes.

### base model

<img width="2439" height="1446" alt="image" src="https://github.com/user-attachments/assets/85011abe-b35f-42e9-b3b2-a7749195ee6a" />

### focus model

<img width="2442" height="1445" alt="image" src="https://github.com/user-attachments/assets/8838851d-addd-43c7-86e0-6fc324d3704a" />

## download

[click here](https://github.com/Tencent/cherry-markdown/releases?q=client&expanded=true)

## ❤️ Contribute

Please refer to the [contribution guide](./CONTRIBUTING.md).
