# Folio

[**Open Folio Cloud**](https://folio-study-library.lankyrhino6.chatgpt.site/) · [Guest demo](https://amirkt20.github.io/folio/) · [Download the personal app](https://github.com/Amirkt20/folio/raw/refs/heads/main/Folio-Study.zip) · [راهنمای فارسی](START-FA.txt)

A bookshelf for your courses. Open a lecture where you left off, turn a difficult page into a note, then check what you remember with flashcards and a timed exam.

## Video walkthrough

https://github.com/user-attachments/assets/1e111149-d650-4cc5-ae49-f9c3eb7258b0

[Watch full size](https://amirkt20.github.io/folio/Folio-Demo.mp4) · [Download MP4](https://github.com/Amirkt20/folio/raw/refs/heads/main/Folio-Demo.mp4) · 1 min 11 sec · English captions

Follow one astronomy lecture from PDF upload to a timed exam. See how to prepare a ChatGPT prompt, save a sample reply as notes, review flashcards and return to the page behind an answer.

## Your private cloud library

1. Open [Folio Cloud](https://folio-study-library.lankyrhino6.chatgpt.site/) and choose **Continue with ChatGPT**. Share that link with your classmates. Each person signs in to their own account and sees their own books, files and results.
2. Select **Add course**, pick a cover, then open the book and upload a lecture. The cloud icon reports whether your changes have been saved. Open your profile for **Sync now**, **Automatic backups** or **Sign out**.
3. Choose **Settings → Study** to change the interface, explanations and study material languages independently. English is the default. Choose **فارسی** for a right-to-left interface.
4. To add materials from the [guest demo](https://amirkt20.github.io/folio/), return to the original browser and select **Settings → Library → Export full backup**. In the cloud, choose **Your profile → Import a guest library**. This adds a copy. **Restore backup** replaces the destination instead. Keep backups private.

The cloud app needs an internet connection. On iPhone, use Safari’s Share menu and choose **Add to Home Screen**. In Chrome or Edge, choose the install option in the browser menu. The service worker only caches public artwork and icons.

### Study with your ChatGPT account

For a page, lecture or course, open **Study with AI**. Pick a language and goal. **Prepare prompt** lets you review the material before sharing it in your own ChatGPT chat. Bring the answer back to save notes or import a practice set. For scanned pages, attach the original in your chat.

If your ChatGPT has the Folio tools connected, choose **With Folio tools** and send the prepared request in that chat. ChatGPT can read selected lecture text in groups of up to eight pages and save a new note, flashcards or practice questions in the course. Use **Sync now** to see it right away. The private tools are provisioned for the owner. Sharing the public link alone does not grant friends this integration.

Signing in establishes identity. It does not activate direct model calls in the hosted app. Folio Cloud uses no OpenAI API key, has no paid API fallback and never asks for your password. ChatGPT plan limits apply in your chat. For optional direct generation on your own computer, see the personal edition below.

### Storage and recovery

Originals are limited to 100 MiB each, 1 GiB and 4,000 retained files per account. Extracted library data is limited to 12 million characters. The cloud worker scopes every request to the signed-in account. D1 stores version history and file metadata. R2 stores originals and library snapshots. The library checks for changes every 25 seconds while visible and on focus or reconnection. Changes to different items can merge. Editing the same record on two devices may pause syncing. Export the unsynced copy before opening the cloud version.

Folio retains eight recent saves and daily versions up to a week on the same infrastructure. Restoring creates a new revision. Unreferenced originals become eligible for removal after a day during subsequent cleanup. Make an independent export before major changes.

## Try the guest demo

1. Open the **[guest demo](https://amirkt20.github.io/folio/)**. Choose **Resume studying** to jump into a sample lecture.
2. Select **Explain page** to prepare a ChatGPT request, or open **Flashcards** and **Review due** to try active recall without signing in.
3. For Persian, go to **Settings → Study → Interface language → فارسی → Save settings**. The app remembers the choice for the current library. New libraries start in English.
4. Choose **Add course** to build your own bookshelf. Export a backup before switching devices.

| Edition | Storage | Study assistant |
| --- | --- | --- |
| [Folio Cloud](https://folio-study-library.lankyrhino6.chatgpt.site/) | Per-account cloud storage and sync | Prompt import and optional ChatGPT tools |
| [Guest demo](https://amirkt20.github.io/folio/) | Current browser | Prepared prompts, reply import and offline tools |
| Portable HTML | Local browser storage | Same tools, opens without a server |
| [Personal app](https://github.com/Amirkt20/folio/raw/refs/heads/main/Folio-Study.zip) | Local SQLite and original files per account | Optional direct generation with approved ChatGPT plan access |

The browser demo includes original example lessons. Your edits and uploads stay in your browser. The demo has no upload endpoint or cloud sync. Anyone with access to the same browser profile can see its local library. Use a private device and keep backups.

## Start the personal app

1. Extract the entire folder. Keep the files together.
2. Install Node.js 24 LTS or later from [nodejs.org](https://nodejs.org/) if it isn't already installed. No package installation is required.
3. On macOS open **Start-Folio.command**. On Windows open **Start-Folio.cmd**. On any supported system you can instead open a terminal in this folder and run `node server.mjs`.
4. The local app opens at [http://127.0.0.1:43827](http://127.0.0.1:43827). Leave the terminal open while you study. Stop it with Ctrl+C.
5. Before uploading personal work, choose **Connect ChatGPT** and **Continue with ChatGPT**. Review the official authorization page, choose your own account and decide whether to grant plan usage. Signing in without this permission leaves the manual workflow available. Select a model in **Settings → ChatGPT** or keep Automatic.
6. Each friend runs their own copy on their own computer. Share the original ZIP. Keep your backups and the private data folder to yourself.

The connection uses OpenAI’s personal loopback registration and OAuth. Folio never asks you to paste an API key, account password or session cookie. Direct generation relies on the plan access OpenAI grants for your account and selected model. Your ChatGPT limits and any credit permissions you have enabled still apply. Folio does not purchase credits, enable paid fallback or set up API billing.

## Study

- Use **Add course** to name a book, choose its cover and add an optional exam date. Remove the sample books in **Settings → Library** before putting your own files into them.
- Upload PDF, DOCX, PPTX, TXT, Markdown or images. PDFs retain their original page view. PowerPoint files use slide text in numeric slide order. Word files are divided into readable sections. For figures or precise pagination, export to PDF before uploading. Individual files can be up to 100 MB. Split very large books before importing them.
- Open a lecture. Use the page control or keyboard left and right keys. **Mark studied** is separate from visiting a page. Bookmark pages and save selected passages from text view.
- New libraries use English for **Explain page**, **Exam notes** and **Complete notes**. Set **Explanation language** to Persian and keep **Notes and questions language** in English if you want bilingual study materials. The interface language is independent. Specify the pages, course or lecture and adjust the instructions. Choose **Prepare prompt** or, in the connected personal edition, **Generate & save**. Review the result for accuracy. PDF page images are useful for diagrams and scans. Long selections may use several plan requests.
- **Study this note** converts the saved note into study material. The editor supports basic Markdown, linked pages, tags, pinning, draft recovery in the current tab, the last eight saved versions, Markdown export and printing. Use the download icon on Flashcards for a tab-separated Anki import.
- Practice exams randomize choices by default. Check explanations and open the source after grading. Use **Retry mistakes** to focus on missed questions. Rate flashcards to schedule the next review. **Study planner** makes an editable review plan leading up to an exam. The timer logs completed sessions while the app stays open.

## Browser-only edition

Open **Folio.html** in a recent desktop browser for a standalone library. This mode does not start the sign-in server. Use **Prepare prompt**, copy the selection into your own ChatGPT chat, then paste the reply back to save it. Attach the original for image pages. Generated question sets and flashcards use the JSON format in the prompt. **Offline tools** makes sentence extracts and fill-in-the-blank exercises locally. These are simple text operations and do not call a model.

## Where the work lives

The portable file uses browser storage. Clearing that storage, using private browsing or moving to a different browser or path may remove access. Guest, browser-only and signed-in libraries are separate. Move work between them using **Settings → Library → Export full backup** and **Restore backup**. Restoration replaces the entire destination library. Backups include the original documents, notes and scores and should be treated as private.

Personal mode binds to the loopback interface and stores course data in SQLite under `~/.folio-personal`. Login records, including renewable session tokens, are stored in that same private folder with owner-only permissions on Unix. This is designed for one trusted local OS account. Do not expose the port on a network. Sign out in Settings on a shared device. Sign-out attempts revocation and preserves the library. Reconnect using the existing account entry to return to the same registration. Only selected study content and instructions are included in model requests. The personal edition stays on that computer.

## Run from the repository

The repository includes readable sources and a generated demo page. The downloadable ZIP has a ready-to-open portable app, launchers and the readable sources. After cloning, build before running the launcher.

```sh
node build.mjs
node --test *.test.mjs
node server.mjs
```

## Source and verification

- The JavaScript and CSS sources implement the reader, study tools and library. `i18n.js` maps interface strings, and `rtl.css` mirrors the navigation while preserving the original direction of your documents. The illustrations are bundled with PDF.js and a Lucide icon subset. See [PDF.js](pdfjs.txt) and [Lucide](lucide.txt) for third-party notices.
- Run `node build.mjs` to rebuild the portable app and the demo page. Run `node --test *.test.mjs` to verify the app logic, session and data boundaries, simulated plan approval and streaming. Live sign-in and model calls require the user's consent and are not part of the automated suite.
- `worker.js` and the numbered SQL migrations implement the hosted edition. The Worker must run behind the trusted Sites gateway with managed identity headers and configured D1 and R2 bindings. Never publish it as a bare Worker trusting caller-supplied headers. No personal OAuth tokens are copied to the hosted service.
- The 24 automated tests include simultaneous writes from 60 simulated accounts on 120 devices, file isolation, recovery, session changes, cross-device edits and saving study sets. The simulation runs locally against SQLite and in-memory blob storage. It does not measure production capacity or exercise a live user consent screen.
- For a separate deployment, put your own registered Site ID in a copy of `hosting.example.json` saved at `.openai/hosting.json`. Update public links for your fork. Run `node site.mjs` and `node verify-build.mjs`, then publish the generated `dist` through Sites. Validate sign-in and file access with consenting test accounts before wider rollout.
- Before a larger deployment, partition high-volume records by course and document, paginate loading, set up independent disaster recovery and usage alerts, and measure performance with real workloads.

[Official registration guide](https://developers.openai.com/siwc/token-sharing-open-source/sign-in) · [Plan access for hosted apps](https://developers.openai.com/siwc/token-sharing-open-source) · [Plan usage and limits](https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites)
