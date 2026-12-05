# PulseSocial Backend API (TypeScript)

> **Proprietary Software — All Rights Reserved (Read-Only Evaluation)**
> Copyright © 2026 Moaaz Ahmed. Viewing is permitted for mentorship and technical evaluation only. Copying, modification, redistribution, or commercial deployment without explicit written permission is strictly prohibited. See [LICENSE](./LICENSE).

---

## Overview

Production-grade social networking backend built with:

- **Runtime & Framework**: Node.js 22, Express, TypeScript (strict mode)
- **Database & Cache**: MongoDB (Mongoose), optional Redis
- **Real-Time**: Socket.IO (direct & group chat, typing indicators, live notifications)
- **Auth & Security**: JWT Access + Rotating Refresh Tokens, Google OAuth, Email OTP, Helmet, CORS, Rate Limiting, Zod validation, Multer + binary Magic Bytes upload verification

## Core Modules

- `src/routes/auth.routes.ts` — Register, Email OTP verification, Login, Google OAuth, Token Refresh, Password Reset
- `src/routes/user.routes.ts` — Profiles, Public/Private accounts, Follow requests, Search
- `src/routes/post.routes.ts` — Feed, Videos, Drafts, Polls, Reactions, Reposts, Pins, Comments
- `src/routes/story.routes.ts` — 24h Stories, Views, Reactions
- `src/routes/bookmark.routes.ts` — Save / Bookmark posts
- `src/routes/event.routes.ts` — Community events & RSVP
- `src/routes/chat.routes.ts` — Direct messages, Public/Private groups, Group settings, Admin & Ownership transfer
- `src/routes/notification.routes.ts` — In-app notifications & customizable preferences
- `src/routes/safety.routes.ts` — Block, Mute, Content reporting & moderation queue
- `src/routes/intelligence.routes.ts` — Ranked feed, Global discovery, Creator analytics

## Postman Collection

Import [`postman_collection.json`](./postman_collection.json) into Postman and set:
- `baseUrl` = `http://localhost:5001/api/v1`
- `accessToken` = JWT returned from `POST /api/v1/auth/login`
