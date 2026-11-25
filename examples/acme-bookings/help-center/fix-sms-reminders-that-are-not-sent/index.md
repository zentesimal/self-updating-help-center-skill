---
title: Fix SMS reminders that are not sent
slug: fix-sms-reminders-that-are-not-sent
category: Reminders
category_slug: reminders
order: 10
language: en
status: published
question: Why are my clients not getting SMS reminders?
excerpt: Check the reminder timing and the SMS sender name when email reminders arrive but SMS reminders don't.
seoTitle: SMS reminders not sent? Fix them in Acme Bookings
seoDescription: "When email reminders arrive but SMS reminders don't, check two settings in Acme Bookings: the reminder timing and a valid SMS sender name."
ogImage:
  src: images/og.png
  alt: Reminders settings with the SMS sender name field
faq:
  - q: Do SMS reminders cost extra?
    a: This is an invented example product; in a real help center, answer with your actual pricing.
  - q: Can clients reply to the SMS?
    a: No. Replies go nowhere, so the reminder says how to reach you instead.
related:
  - reschedule-a-booking
sources:
  - mock-app/index.html
updated: 2026-11-25
---

If clients get the email reminder but not the SMS, the cause is almost always the SMS sender name or the reminder timing.

## Check your reminder settings

1. Open **Settings** in the sidebar.
2. In **Reminders**, check **Send the reminder**: an SMS set for **2 hours before** isn't sent for bookings made less than two hours ahead.
3. Check **SMS sender name**: 3–11 letters or digits, no spaces. Carriers drop messages with an invalid sender.
4. Click **Save reminders**.

![Reminders settings with Send the reminder, SMS sender name and the Save reminders button highlighted](images/reminder-settings.png)

> [!WARNING]
> Changes apply to reminders sent from now on. Reminders already due in the next 15 minutes keep the old settings.
