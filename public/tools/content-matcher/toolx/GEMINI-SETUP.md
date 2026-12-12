# Free Gemini API key for Smart Content Matcher

The AI check uses Google Gemini's free tier. It needs no credit card.

## 1. Make the key

1. Open <https://aistudio.google.com/apikey> and sign in with a Google account.
2. Accept the Terms of Service when AI Studio asks. New users get a project and a key automatically.
3. Click **Create API key** if you need a new key. Copy the key (it looks like `AIza...`).
4. If AI Studio says **Verification needed**, open the verify link and scan the QR code with a phone. You do not share your phone number.

Keep the key private. Do not paste it into a shared document or a screenshot.

## 2. Add the key to the tool

1. Open `index.html` in your browser. Use a local copy, not a shared page.
2. Click **Settings**.
3. First provider: **Google Gemini**.
4. Paste the key into **API key**.
5. Model id: use a free Flash-Lite model first, for example `gemini-3.5-flash-lite`. It has the largest free daily allowance. If the tool answers `HTTP 404`, the model id is old. Open the model list in AI Studio and use a current free id.
   For a hard page you can try a Flash model, for example `gemini-3.8-flash`. It thinks better but its free daily allowance is small (about 20 requests), so a 5-part page uses a quarter of the day.
6. Click **Test AI**. Wait for one answer:
   - *Connected to Google Gemini ... The key and model work.* Good, the setup is done.
   - *Not connected ...* Read the reason in the message. Fix it, then test again.
7. Click **Save**.

The key is stored in this browser only (localStorage). It is never written into the files.

## 3. Limits and rules of the free tier

- The free tier gives a small number of requests per minute and per day. The exact numbers change. See them in AI Studio under the rate limits page for your project.
- The tool sends one request per page part, waits between requests, and stops on a 429 error with a message.
- A free-tier request may be used by Google to improve its products. **Do not check unpublished or confidential material.** Website text of a live page is public, so that is fine.
- Never publish a page that contains your key.

## 4. Run the tool

- Double-click `index.html`, or serve the folder:
  `python -m http.server 8123 --bind 127.0.0.1`
  then open <http://127.0.0.1:8123/>.
- Internet access is needed for three things: the .docx/.pdf readers, and the Gemini call.

## 5. If a call fails

- `HTTP 400 API key not valid`: paste the key again from AI Studio.
- `HTTP 403`: the project is not allowed to use the free tier. Make a new key on the default project, or verify the project.
- `HTTP 429`: the limit for the minute or the day is used up. Wait, or add a Groq key as a backup in Settings.
- `HTTP 404`: wrong model id. Use a current free model id.
- Network error or CORS block: open the tool from `127.0.0.1` or a normal file, not from a page that blocks other sites.

## 6. Optional backup: Groq

1. Open <https://console.groq.com/keys> and create a key.
2. In **Settings**, paste it into the Groq field and keep a small model, for example `openai/gpt-oss-120b`.
3. The tool tries the first provider, retries once, then switches to the other one.
