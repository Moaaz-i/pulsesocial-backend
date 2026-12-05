# PulseSocial — Architecture, Operations & Deployment Guide

## 1. Platform Overview
**PulseSocial** (*One World. Every Voice. One Pulse.*) is a full-stack TypeScript social networking platform:
- **Backend**: Node.js 22, Express, TypeScript (strict), MongoDB/Mongoose, Socket.IO, Zod, Multer (Magic-Bytes validated uploads), optional Redis.
- **Frontend**: Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, TanStack Query, Zustand, Axios (silent refresh), Socket.IO client, EN (LTR) & AR (RTL) i18n, Light & Dark themes.

---

## 2. Implemented Capabilities vs External Infrastructure

### Fully Implemented & Operational
- **Authentication & Sessions**: Registration, Email OTP verification, Login with JWT Access + Refresh Token Rotation, Password Reset, Google OAuth 2.0 (ID Token + Redirect flow), Per-device Active Session list & revocation, Logout all devices.
- **Profiles & Social Graph**: Public & Private accounts, Follow/Unfollow, Follow Request approval/rejection, Pronouns, Interests, Verified indicator, Creator/Business account type, GDPR JSON Data Export, Account Deactivation & Permanent Deletion.
- **Trust & Safety**: Block users, Mute users, Report users/posts/comments/communities, Admin Moderation Queue, Private resource enforcement across APIs, Rate Limiting, Helmet, CORS, Magic-Bytes upload verification.
- **Social Feed & Content**: Text, Image, Video (MP4/WebM), Polls with live voting, Reposts/Quotes, Hashtags & Mentions extraction, Location tags, Drafts, Pinned posts, 6-emoji Optimistic Reactions, Nested Comment Replies, Bookmarks & Collections.
- **Stories**: 24-hour Text/Image/Video stories, Story viewer with progress bars, Viewers count, Emoji reactions.
- **Pulse Intelligence**: Deterministic, explainable Feed Ranking Engine (`personalized`, `following`, `latest`, `discover` modes with `rankingReason`), Global Discovery across People/Posts/Videos/Communities/Trending Hashtags.
- **Communities & Messaging**: Direct 1-on-1 DMs, Public & Private Groups/Communities, Group Settings (`onlyAdminsCanMessage`, `onlyAdminsCanInvite`), Admin promotion/demotion, Ownership Transfer (while staying or before leaving), Zero-Orphan-Group enforcement, Group Deletion, Message Replies, Image Attachments, Message Deletion, Typing indicators, WebRTC Call Signaling (`call:offer`, `call:answer`, `call:ice_candidate`, `call:end`).
- **Notifications**: Persistent in-app Notification Center, Per-category preferences, Real-time Socket.IO delivery, Browser/OS Device Push (`Notification` API), Web Audio chime.
- **Events & Creator Studio**: Event creation, RSVP, Live-stream event flags, Creator Analytics dashboard, Drafts publisher.

### External Infrastructure / Credentials Required for Full Production
1. **MongoDB Atlas** (`MONGO_URI`): Replace local MongoDB URI in production.
2. **Redis** (`REDIS_ENABLED=true`, `REDIS_URL`): Optional in local dev (falls back to MongoDB); recommended for horizontal scaling & Socket.IO adapter in production.
3. **SMTP Email Provider** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`): Required to send real verification & password-reset emails (logs to console if unset).
4. **Google OAuth 2.0** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`): Required for Google Sign-In.
5. **S3-Compatible Object Storage & CDN** (`S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `CDN_BASE_URL`): Currently falls back to local `/uploads/` disk storage.
6. **FFmpeg Worker** (`FFMPEG_ENABLED=true`): Not installed in this environment; video transcoding & adaptive HLS streaming require an external FFmpeg worker.
7. **WebRTC TURN Server** (`TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL`): Signaling via Socket.IO is implemented; NAT traversal across strict firewalls requires a TURN server.
8. **Stripe** (`STRIPE_SECRET_KEY`): Monetization readiness status is exposed in Creator Studio; live payouts require Stripe Connect credentials.

---

## 3. Running Locally
1. **Backend**:
   ```bash
   cp .env.example .env
   npm install
   npm run seed   # Optional: populate sample users, posts, comments, groups
   npm run dev    # Runs on http://localhost:5001
   ```
2. **Frontend**:
   ```bash
   cd frontend
   npm install
   npm run dev    # Runs on http://localhost:3000
   ```
3. **Verification & Tests**:
   ```bash
   npm run typecheck && npm test && npm run build
   cd frontend && npm run typecheck && npm run build
   ```
