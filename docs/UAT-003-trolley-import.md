# UAT-003.04 review guide

Base branch: dev. Feature branch: feature/UAT-003.

Configuration > Trolleys now offers **Import Trolleys** alongside the existing
single-record actions and a whole-fleet summary. Bulk entry uses `.xlsx` only,
up to 500,000,000 bytes. There is no range generator or CSV option.

1. Download the template and fill its Data sheet as text.
2. Choose the completed file and select **Upload and validate**.
3. If validation finds errors, review only the affected Excel rows, their field
   explanations and corrections. This includes conflicts with existing database
   records. A valid file shows its row count without repeating the uploaded data.
4. Download the report, correct its Data sheet and re-upload all rows if needed.
5. Confirm only when every row is ready. No domain record is saved by validation.
   Confirmation checks the database again. A new conflict is shown against its
   Excel row and blocks the entire batch. Final changes run row by row inside
   one transaction, so a failure rolls back every trolley and tag in the batch.
6. Reopen **Import Trolleys** in the same browser tab to resume an unfinished
   upload. The portal remembers the reference automatically.

Creation refuses existing trolley codes. Tags are optional; when a UID is
provided, a blank name defaults to the trolley code. Physical
UIDs are never inferred from a name or changed. Lot links are not imported.

The API and deployment changes are prerequisites: staged imports, V27, background
processing, 500 MB multipart limits, streaming gateway and disk-backed temporary
storage. See the API's `docs/UAT-003-trolley-import.md` for contracts/operations.

Acceptance is covered with Given/When/Then-style Vitest tests, including file
boundaries, row-level errors, explicit confirmation, background progress, recovery
after a failed response and existing trolley operations. Run portal tests, lint,
format checks and production build before review.
