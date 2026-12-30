# The helper: alerts when Oodai is closed

A phone's browser cannot wake a closed web app by itself. A small program on your own free Cloudflare account does that. Without it, Oodai works fully, and the My day pop-up appears while the app is open.

**It is told:** your two reminder times, your time zone, the end of a snooze, the last day you planned and closed, and the push address of your phone. **It is never told:** topics, people, notes, personal items, budgets or contracts. The one exception is [mail drafts](#mail-drafts-through-your-claude-account), which are off until you switch them on. The code is in `helper/` and `shared/`.

## Set it up once, about 15 minutes

1. **Cloudflare account.** Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) with the free plan. No card is needed. Open **Workers & Pages** once and accept the `workers.dev` name it offers, or choose your own.
2. **API token.** In Cloudflare: **My Profile → API Tokens → Create Token → Edit Cloudflare Workers → Use template**. Choose your account, and **All zones** where it asks for zones. Create it and copy the token.
3. **Account ID.** Copy it from the **Workers & Pages** page.
4. **Three secrets in GitHub.** In this repository: **Settings → Secrets and variables → Actions → New repository secret**.
   - `CLOUDFLARE_API_TOKEN`: the token from step 2
   - `CLOUDFLARE_ACCOUNT_ID`: the ID from step 3
   - `HELPER_CODE`: a code you make up, 12 characters or more. You type it once on each device.
5. **Start the helper.** **Actions → Helper → Run workflow**. When it is green, open its log. The step that deploys shows an address like `https://oodai-helper.your-name.workers.dev`.
6. **Tell the app.** On the same page as step 4, open the **Variables** tab and add `HELPER_URL` with that address. Then **Actions → Release → Run workflow**.
7. **On the phone.** Open Oodai and tap **Update**. In **Settings → My day**, type the code, tap **Turn on alerts**, and then **Send a test**.

Type the secrets only into GitHub. Never put them in a chat, a file or an issue.

## Mail drafts through your Claude account

When you give work to somebody or finish it, Oodai can have Claude write a draft in your Gmail. You read it and send it yourself. **Settings → Mail drafts** shows exactly what each draft is made from. That text, with the person's name and mail address, goes through your helper to your Claude account; the helper keeps no copy. First check that your company allows this for work mail.

Without the steps below, **Copy and open Claude** does the same with one paste.

1. In Claude, connect **Gmail** under [Connectors](https://claude.ai/customize/connectors). Drafts appear in the account you connect.
2. Open [claude.ai/code/routines](https://claude.ai/code/routines) and make a new task. Name it "Oodai mail drafts".
3. As the prompt, paste the text from Oodai: **Settings → Mail drafts → Set-up text for the Claude routine**.
4. As the trigger, choose **API**. Choose any small repository; the task does not use it. Under **Advanced settings → Connectors**, keep only Gmail.
5. Create it. Copy the **token**, which is shown once, and the **Fire URL** from the task's Edit window.
6. In GitHub, next to your other secrets, add `ROUTINE_URL` (the Fire URL) and `ROUTINE_TOKEN` (the token). Then **Actions → Helper → Run workflow**.
7. In Oodai, switch on **Settings → Mail drafts** and add mail addresses in People.

The prompt tells Claude never to send, but the Gmail connection itself may allow it. If Claude offers a permission for each Gmail action, block sending there. Each run counts towards your Claude plan's use.

## If something goes wrong

- **No alert, but the test works:** check that the pop-up switch in **Settings → My day** is on, and that today is not planned already.
- **No test alert:** in Android, open the app's notification settings and allow them, and set its battery use to **Unrestricted**.
- **A lost phone:** change the `HELPER_CODE` secret and run the Helper workflow. This disconnects every device; connect the ones you keep again. Up to five devices can be connected; after that the oldest is dropped.
- **Remove it all:** turn alerts off in the app, delete `oodai-helper` in Cloudflare, delete the `HELPER_URL` variable, and run the Release workflow.
