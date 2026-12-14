---
title: 'Guide Tones'
description: 'Building a jazz learning tool.'
pubDate: 'Dec 14 2026'
---

## Motivation
I've been thinking of some way to create an interesting and useful app to learn jazz for a long time.

There are a ton of Aebersold-like apps out there for learning different tunes, which is great. Other apps like

Amazing Slow Downer are a life saver for transcriptions.

I have never found a great tool for learning the basics. Intellectually I know that E is the 3rd of a C major triad, but

visualizing that over a series of changes and hearing it together is different. As a frontend developer, I tend to gravitate towards the visual learning aspect.

I teach a bit of sax and wanted a tool that can get kids started on learning the basics.

When I was a kid, basically I was told "Here's the blues scale, go for it", and that was the extent of my jazz education.

It's taken a lot of self study to get where I'm at today, and I'm still not (and realistically will never be) satisfied with my playing.

Anyway, enough about me. I want this tool to be useful to the junior high school and high school kids that I teach.

Hopefully they can do some ear training and learn how root movement works, how 3rds and 7ths sound, and about strong musical movements like half-steps and 5ths.

When I took a lesson with my buddy Jon, it casually exposed how bad my ear is at hearing the roots, so I hope to get some use out of this tool as well.


## Tech
Built with Codex's GPT 6.2 Sol and Astra models. In light of recent security vulnerabilities, I tried to keep external packages to a minimum.

I'm also relying on native web technologies when possible. If it turns out to be useful, I can spin it off into an app or PWA. Offline mode will especially be useful,

given that practice rooms are often in basements with zero reception or wifi.

I still see some visual inconsistency that requires repeated prompting. Also generally AI cannot intuit what good UX looks and feels like.

I love the remote control feature that allows you to hook up your actual iPhone to debug in real time.

TypeScript is a good fit for this app, given the nature of chords and music notation.