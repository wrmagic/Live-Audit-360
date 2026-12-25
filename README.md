# Life Audit 360

Life audit programs: the 14-day Life Audit plus any others you build in Admin → Programs. Participants log their days on their phone; coaches see everyone's answers, photos and analysis on a desktop dashboard.

- **Days 1–7, Document, don't change.** Each day the participant fills in **Daily Audit Part 1** (check-in, movement, nutrition, hydration) and **Part 2** (phone, habits, sleep, environment, daily reflection), and photographs what they eat and drink. On Day 7 they also fill in the **End of Week Review** (Parts 1 and 2).
- **Day 7 analysis and priorities.** Anything rated 3 (Fair) or lower on the review is eligible for support. The app recommends up to three areas, and the participant confirms them or swaps in another eligible area. See *Week 2 priorities* below.
- **Days 8–14, Make the change.** Videos, prompts and tools for the confirmed priorities, down to the specific challenges they flagged. They keep logging the same way.
- **Day 14 analysis.** The same report again, with Week 1 and Week 2 side by side.

It's built the same way as Event Master Plus: one Node.js program with **nothing to install**, its database in a single file, server-rendered pages, a phone app that installs to the home screen, and one-click deploy to Render from this GitHub repository.

## Who sees what

| | Phone app (`/m`) | Coach site |
|---|---|---|
| **Participant** | Today's forms, past days to catch up, food photos, progress and streak, Day 7 / Day 14 analysis, videos (from Day 8), settings | — |
| **Coach** | — | Their own clients: list with today's progress and who's gone quiet, invite people, every answer by day, photos, both analyses, Week 2 priorities, private notes |
| **Head coach** | — | Everyone, plus the **Coaches** page (add, resend links, remove) and editing the **Video library** |

## Week 2 priorities (Hybrid Priority Recommendation System)

This follows the developer spec dated Oct 28, 2026. The code is in `lib/priorities.js`.

1. **Rating:** every End of Week Review question gets a rating from 1 to 5. A rating of **1, 2 or 3 (Fair or lower) makes that item eligible** for support. Ratings of 4 and 5 are recorded but never trigger anything.
2. **Ranking:** questions are grouped into the eight areas. Eligible areas are ranked by:
   - their **lowest single rating** first
   - then **how many questions were rated 1–3**
   - then the participant's **stated priorities** (the "top three priorities" question on the review)
   - and, if still tied, the area's daily challenge average, then a fixed area order
3. **Recommendation:** the app recommends **up to three** areas. If only one or two qualify, only those are recommended. If none qualify, there's no corrective plan.
4. **Confirm or swap:** on Day 7, once every review question is rated, the participant confirms the recommendation or swaps an area for another eligible one. The rules: no duplicates, no more than three, and only areas rated 3 or lower. The same priorities stay in place for all of Days 8–14. They can change them until Day 8 starts, and the Day 7 review locks once they confirm. A coach can adjust them under the same rules.
5. **What's stored:**
   - every question's rating, area and eligibility
   - the area ranking
   - the **original recommendations**
   - the **final confirmed choice**, with who confirmed it and when

   The recommendations are kept separately from the final choice, so the two can be compared later.
6. **Week 2 content:** the coach's **Week 2 content** library holds videos, prompts and tools. Each item is either for a whole area or for **one specific challenge**. A participant sees the items for their confirmed areas: whole-area items, plus items for the items *they* rated 3 or lower. Nothing is listed twice. The library shows which challenges still have no content of their own, so the challenge-to-resource map can be filled in over time.

The area bars in the reports still blend the daily ratings with the review, as an overall picture. Only the review ratings decide the priorities.

## Life Audit Rating Scale

Every rating in every program uses one scale, where the number is how well someone is doing: **1 = Very Poor, 2 = Poor, 3 = Fair, 4 = Good, 5 = Excellent**. Every question is worded so 5 is the good outcome ("How calm and relaxed did you feel?", not "How stressed were you?"). Every rating shows the same labels: 1 = Very Poor, 5 = Excellent.

- **Daily Life Audit Score:** the average of a day's ratings. It's shown live under each daily form.
- **Life Domain Score:** the score for one category, from its daily ratings blended with the review.
- **Life Balance Index:** the running average of every Daily Life Audit Score so far. It's shown on Progress and on the coach Overview, with a bar per day.
- **Priorities:** review items rated at or below the threshold (3, Fair) make a category eligible. Categories are ranked by their lowest rating.

When the scale changed (Dec 2026), each database converted itself once on start-up (`lib/scale.js`):
- saved ratings were flipped (1↔5, 2↔4)
- programs, rules and saved priorities were converted
- the approved wording was published as a new version of the 14-day program for everyone in it

## Messages from coaches

**Messages** in the coach menu lets a coach send a message to:
- one person, or people they pick
- all their participants in a program now
- everyone quiet for 2+ days
- everyone in a particular program

A head coach can reach everyone. A coach can reach only their own participants.

The message shows at the top of the participant's **Today** screen until they tap **Got it**, and stays in their **Messages** list (from the Me page). It can also be emailed. The coach sees who has read it, can message the ones who haven't, or can take it back. The orange **Nudge** tag on the Participants list (quiet for 2+ days) opens a message to that person.

## Life lessons and actions (Days 8–14)

The 44 life lessons from the *Life Audit 360 Complete Developer Content Master* (Nov 21, 2026) are loaded into the 14-day program the first time the app starts (`lib/lessons-data.json`, `lib/lessons.js`). Each lesson has:

- the coach's lesson
- three action steps
- two accountability questions
- how it's tracked

The head coach can edit or hide any lesson, or add new ones, under **Content** (type "Lesson").

On **My plan**, participants see the lessons for their confirmed priorities and **choose** the ones that fit. None are required. For each one they pick:

- a status: Haven't started, In progress, Completed, or Skip (a choice, not a failure)
- tracking that depends on the lesson:
  - daily actions: a tick for each day
  - weekly targets: sessions logged against a goal they can change
  - "when it comes up" and "repeat when relevant": a log entry each time they practice
  - one-time lessons: just the status
- answers to the two accountability questions, saying what actually happened

**Progress** shows the totals, which become "What you accomplished" on the last day. Coaches see everything, including the answers, on the participant's **Actions** tab.

## Programs and the program builder

The 14-day program is now **one program in a list**. Super admins build more in **Admin → Programs**, each with its own:

- **Basics:** name, length (1–365 days), description, daily photos on or off, and **phases** (stretches of days with their own heading, tip and "remember" list).
- **Categories and scale:** the categories that scores, priorities and content are grouped by, and what 1–5 means.
- **Forms and questions:** daily forms and review forms, each scheduled on a range of days and/or specific days. Forms have sections; sections have questions: pick one (choices can carry a 1–5 score), pick any, yes/no, 1–5 rating, ratings table, clock time and written answer. There's also "only show if…". Every question has a live preview, and **Preview** shows any form, any day, in a phone frame.
- **When to answer (per section):** tick **When you awake**, **Mid day** and/or **End of day**. The section's questions are asked once for each ticked time, as tabs on the phone. A time that isn't ticked doesn't appear. Leave all three unticked to ask once a day. A question can be set to "Ask once a day" inside a timed section.
- **Results:** what happens with the answers:
  - **Analyses:** a report on a set day covering a stretch of days, optionally compared with an earlier one. Scores and charts can be turned off.
  - **Priorities:** turn review ratings into priorities. You choose the threshold, how many priorities, the tie-breaker question, whether people confirm or swap, and the day content unlocks.
  - **Coach alerts:** "when this answer, or this category's daily score, meets a condition for N days in a row". They show on the participant's page and in the list, with an optional email to the coach.
  - **Participant messages:** the same kind of conditions; the message shows on their Today screen, with an optional email.
- **Publish:** edits go into a draft. Publishing makes a new version, and you choose:
  - **New people from now on.** Everyone already in the program keeps the version they started.
  - **Push to everyone already in it.** Their saved answers are kept.

  Every version is listed with how many people are on it. Programs can be duplicated, archived or, if no one has done them, deleted. **Advanced** shows the whole program as JSON for bulk edits or copying between sites.

When inviting or restarting someone, coaches pick **program and price** in one list: each program with "No charge", plus the prices linked to it in **Admin → Store**. **Content** is kept per program.

The built-in definition lives in `lib/forms.js` (`BUILTIN`). It's loaded as version 1 the first time the app starts; after that, edit it in the builder. `lib/defs.js` turns a definition into what the app runs on, and its top comment documents the format.

## Try it on your own computer

You need [Node.js](https://nodejs.org) 22.13 or newer.

```bash
npm run demo     # creates the database with sample coaches, participants and videos
npm start
```

Open http://localhost:3000. Every demo login uses the password `demo1234`:

- **Head coach:** `coach@example.com`
- **Coach:** `jordan@example.com`
- **Participants:**
  - `derek@example.com` (Day 10)
  - `maria@example.com` (Day 4)
  - `sam@example.com` (Day 7, gone quiet)
  - `aisha@example.com` (finished)
  - `lena@example.com` (starts soon)

Sign in as a participant on your phone, or in a narrow browser window.

To start clean, delete the `data` folder and run `npm run setup` instead.

Run the tests with `npm test`.

## Put it on the web (Render)

1. On [render.com](https://render.com), choose **New → Blueprint** and pick this repository. It reads `render.yaml`, which sets up a web service with a 5 GB disk for the database and photos. The disk needs a paid plan.
2. Fill in the settings it asks for:
   - `ADMIN_EMAIL`, `ADMIN_NAME` and `ADMIN_PASSWORD`: the head coach login, used on the first start only.
   - `BASE_URL`: your site's address, for example `https://app.lifeaudit360.com`. Invite links use it.
   - `RESEND_API_KEY` and `MAIL_FROM` (optional): to email invites. Without them, the app shows each invite link on screen for you to copy and text or email yourself.
3. Deploy, then sign in with the head coach email and password.
4. Optional: under **Settings → Custom Domains**, add your own domain.

Every push to the repository redeploys automatically. Forgot the head coach password? Open Render's **Shell** tab and run `npm run reset-password -- you@example.com 'new-password'`.

## Using it

1. **Coaches page:** add your coaches. Each one gets a link to choose a password.
2. **Week 2 content:** add videos, prompts and tools. Each item is for a whole area or one specific challenge, and can unlock on a set day (8–14). Unlisted YouTube or Vimeo links play inside the app.
3. **Invite a participant:** enter their name, email and the date of Day 1. They get a link, choose a password, and the app walks them through each day. Tell them to add it to their home screen. The app shows how on iPhone and Android.
4. **Watch progress:** the Participants list shows who logged today, who's been quiet for 2+ days, and whose analysis is ready. From someone's page you can read every day's answers, look at their photos, see or adjust their Week 2 priorities, keep notes, send a new sign-in link or start another 14 days.

## Phone app and app stores

Right now the participant app is a web app that installs to the home screen and opens full screen. The same pages can later be wrapped with [Capacitor](https://capacitorjs.com) for the App Store and Google Play. That would add native push reminders, the one thing a home-screen web app can't reliably do on every iPhone.

## Files

```
server.js            web server: sign-in, page access, form handling
lib/forms.js         question helpers and the built-in 14-day program definition
lib/defs.js          programs: versions, publishing, compiling a definition, checks
lib/rules.js         results rules: coach alerts and participant messages
routes/programs.js   Admin → Programs: the program builder
lib/priorities.js    Week 2 priorities: eligibility, ranking, recommend, confirm
lib/scoring.js       area scores, Week 1 vs Week 2
lib/report.js        the Day 7 / Day 14 analysis page
lib/program.js       program days, progress, saving answers
lib/views.js         page frames, icons, drawing the forms and answers
routes/participant.js   phone app      routes/coach.js   coach site
routes/photos.js     food photos       routes/videos.js  Week 2 content library
routes/coaches.js    coaching team     routes/auth.js    sign-in, invite links
public/              styles, scripts, icons, header images
scripts/setup.js     first-start setup (and --demo sample data)
```

## Store and payments (PayPal)

Super admins set this up in **Admin**:

- **Settings → Payments (PayPal):** paste the Client ID and Secret from developer.paypal.com → Apps & Credentials. Start in **Sandbox** (test payments with PayPal's test accounts), then switch to **Live**. Sandbox and Live each have their own Client ID and Secret.
- **Store:** add **programs** (coaches pick one when inviting, or "No charge") and **add-ons** (participants buy them in the app's **Store** tab). Each item has a picture, a description, a fee (**One-time**, **Monthly** or **Free forever**) and an optional **7-day free trial**. For add-ons, also write what the buyer gets once it's theirs: a message, a link, or both.

How the trial works:

- **One-time with a trial:** 7 days of access with no payment details. For a program, that's Week 1, and they pay to unlock Week 2.
- **Monthly with a trial:** they approve the PayPal subscription up front and are first charged after 7 days. They can cancel in the app and keep access until the end of the month they paid for.

Payments go through PayPal's own buttons, so people can pay with a PayPal account or a card. The server sets every price and checks the amount PayPal actually collected before giving access. Coaches can give any program or add-on free, mark something paid outside the app, or end access, all from the person's **Settings** tab. Refunds are made in PayPal.
