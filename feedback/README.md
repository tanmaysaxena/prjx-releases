# Product feedback

`Code.gs` collects what people send from Haul, Story Maker and the download site into one Google Sheet. It lives in the
sheet (Extensions > Apps Script). Tests: `npm test`.

## Set up (once)
1. In the account that should own the data, open <https://sheets.new> and name the sheet.
2. Extensions > Apps Script. Replace everything with `Code.gs` and save.
3. Choose `setup` in the function list and press Run. Allow access (Advanced > Go to the project, as it is your own).
4. Deploy > New deployment > Web app. Execute as **Me**, access **Anyone**. Copy the `/exec` address.
5. That address goes in each app's `FEEDBACK_URL` constant.

After changing `Code.gs`: Deploy > Manage deployments > Edit > New version, so the address stays the same.

There is one tab for each app: its counts at the top, then its feedback, where you set Status, Fixed in and Notes.
**Overview** shows all apps and every open problem; it is read only.
