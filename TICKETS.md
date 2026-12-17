# Ticket module

From `server`, run `npm ci` and `npm run demo:tickets` in a terminal. It starts a disposable MongoDB database and the JWT login API. The first run may download MongoDB. From `client`, run `npm ci` and `npm run dev`. Open the URL printed by Vite, sign in with `customer@relay.test` and the temporary password printed by the demo server, then use **My tickets → Create ticket**. Swagger is available at `http://localhost:5000/docs`.

On the detail page, edit an unclaimed ticket or upload a PNG, JPEG, GIF or WebP image up to 5 MB. To test ratings without waiting for the agent console, copy the ticket ID and log in through Swagger at `POST /api/auth/login` as `admin@relay.test` with the same temporary password, paste the returned token into **Authorize**, and PATCH the status to `in_progress`, then `resolved`. Back in the customer view, refresh and submit a rating. Run `npm run test:tickets` in `server` for the temporary MongoDB integration test.

On Windows, if the MongoDB test fails with `spawn UNKNOWN`, run `$env:MONGOMS_VERSION = "8.2.6"` in PowerShell and retry `npm run test:tickets` in the same terminal.

| Method and path under `/api` | Behavior |
| --- | --- |
| `POST /tickets` | Customer creates a ticket with `subject` and `description`. Optional `priority` sets `slaDueAt` from `createdAt`: urgent 1h, high 4h, medium 24h (default), low 72h. The server calculates the deadline. Set `escalate: true` to record a handoff. |
| `GET /tickets` | List visible tickets, filtered by optional `status` and paginated with `page` and `limit`. |
| `GET /tickets/:id` | Ticket plus chronological messages. Customer results omit internal notes. |
| `PATCH /tickets/:id` | Edit subject and description while open and unclaimed, or transition state. |
| `DELETE /tickets/:id` | Delete an unclaimed open ticket as its customer, or delete as admin. |
| `POST /tickets/:id/attachments` | Upload one image in a multipart field named `file`. |
| `GET /tickets/:id/attachments/:fileId` | Read an image after checking ticket access. |
| `POST /tickets/:id/rating` | Customer submits one integer score from 1 to 5 and an optional comment after resolution. |

Customers see their own tickets, agents see assigned tickets in this API, and admins see all tickets. The agent queue and claiming remain in the agent module. Staff can move an open ticket to in progress, resolve it, reopen a resolved ticket, or close an open or resolved ticket. Customers can close an open or resolved ticket. Status actions on this API record system messages.

The detail page displays existing messages and reserves the Conversation section for the live chat component. The ticket API accepts the payload above from Get help. No fields were added to the shared Ticket or Message schemas.

With the three `CLOUDINARY_*` variables, uploads use authenticated Cloudinary storage and are served through the protected ticket endpoint. Without them, images stay in MongoDB for local demos. Set `RESEND_API_KEY` and `TICKET_EMAIL_FROM` to send best-effort creation and status emails to the ticket owner. Use a verified sender. The local demo can run without either provider.
