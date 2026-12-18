# Little Letters

The authenticated API lives at `/api/letters`. New databases use the Little Letters section at the end of `schema.sql`. For existing databases, the worker checks for the tables on startup and can create them. With a restricted runtime database role, apply only the Little Letters section using the schema owner first. Give the app role access to the four new tables. A reverse proxy needs to pass JSON requests up to 38 MiB to the letters send endpoint for the 25 MiB attachment allowance.

The server processes due deliveries at startup and every 15 seconds. Schedule times are stored as UTC instants. The recipient can see a time capsule cover before the unlock time. The body, files and recipient key are withheld until that time. The original author can see their own sent copy except for self-addressed letters.

Page content and media keys use the existing messaging key exchange. Files are encrypted separately and stored as ciphertext. A lost device key can make old and future letters unreadable. Envelopes, stamps, routing, schedules, collection names, reactions, questions and receipt metadata are available to the service. PIN and answer checks use a server-side hash and a timed lockout. Scratching is an interaction only. Local drafts and reminders use browser storage encrypted with a non-exportable device key. Their contents are unavailable on another browser. Site-data removal also removes the key.

In-app notifications use Socket.IO, with polling on focus and once a minute. Optional browser alerts require the page to be running. Live cross-instance notifications require a shared Socket.IO adapter. No external push or email delivery is configured for letters.

## Checks

Build the server, then run `node test/letters.cjs` from the server directory with `LETTERS_TEST_DATABASE_URL` pointed at a disposable PostgreSQL database on localhost. This suite creates an isolated schema in that database. It uses synthetic encrypted fields and does not exercise browser key creation.

Use `/?preview=chat&panel=letters` on the client development server for the demo mailbox. Demo letters use local sample data and simulated time and delivery. To test live encryption, use two accounts in separate browser profiles, establish a direct chat, and wait for each profile to finish key setup. Send a photo and a text page, open by holding the seal, save the letter and check the sender's receipt. Repeat with read receipts disabled. Test an incorrect PIN, a future capsule, and cancellation before delivery. Avoid clearing profile storage during these checks.
