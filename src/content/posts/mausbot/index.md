---
title: "I Skipped OpenAI's dots: My Self-Hosted AI Agent Team for $10 a Month"
date: 2026-12-08
description: "OpenAI's dots is an always-on agent with its own computer, starting from a ChatGPT plan. Here is the open-source alternative I run at home instead: MausBot on a mini PC, powered by a $10 OpenCode Go subscription."
tags: ["self-hosting", "ai-agents", "homeserver", "llm", "open-source"]
hero: "hero.png"
---

### An agent that works while you sleep, for the price of a sandwich

OpenAI's [dots](https://openai.com/dots) is a good idea: an agent that keeps working in the background, uses your apps and comes back to you when it is done. When it launched in September it was only in the expensive plans. Since the [December 2 update](https://openai.com/index/bringing-dots-to-more-people-in-chatgpt/) it is also in ChatGPT Plus. It is still OpenAI's agent, though: it runs in OpenAI's cloud, on OpenAI's models, on OpenAI's terms.

I wanted the same thing on my own hardware, with my own choice of model. So I run **MausBot** ([OpenMausBot on GitHub](https://github.com/milind-soni/OpenMausBot)), an open-source, Apache-2.0 alternative to dots and the other "AI employee" products. It runs 24/7 on a small server in my flat, and its everyday brain costs me **$10 a month**.

![A team of bots, each in its own chat, in MausBot](/images/posts/mausbot/hero.png "Each bot is a contact in a chat app, with its own job, model and computer (screenshot from the OpenMausBot README)")

### What MausBot is

MausBot looks like a messaging app where your contacts are AI agents. Each bot is a real coding-grade agent (Claude Code, Codex, OpenCode and others run under the hood) with:

- **its own personality and job**: a scout that watches GitHub, an inbox bot, a research bot;
- **its own model**, which you can switch in the middle of a conversation;
- **its own computer**: a cloud desktop, an isolated local VM, or your own machine if you allow it;
- **its own connected apps**: Gmail, GitHub, Notion, Slack, Linear and 500+ more through Composio.

The README lists dots among the products it replaces, next to xAI's Grok Bot and Meta's Muse. It is an independent project, not affiliated with any of them.

### The cost: $10 for $100 of tokens

The part that makes this cheap is **[OpenCode Go](https://opencode.ai/go)**. It is a $10 a month subscription to a curated set of open-weight and frontier models, and it counts your allowance in dollars of usage per model rather than in vague "messages".

For **DeepSeek V4.1 Flash**, the Go plan covers up to **$100 of usage per month**, the largest allowance in the plan. That is ten times what you pay, measured at the model's normal per-token price. There are fair-use windows (at most 20% of the monthly allowance per 5 hours and 50% per week), which an agent team does not come close to in normal use.

![Monthly cost comparison](/images/posts/mausbot/monthly-cost.svg "Monthly price of an always-on agent")

Is a cheap model good enough to run an agent? [Artificial Analysis](https://artificialanalysis.ai/models/deepseek-v4-1-flash-1017), the independent benchmark site, is the honest place to check:

- **Intelligence Index**: DeepSeek V4.1 Flash (max effort) scores **32**. The frontier sits higher: GPT-6.2 Astra is at 62 and Claude Fable 5.2 leads at 65 ([leaderboard](https://artificialanalysis.ai/leaderboards/models)).
- **Price**: **$0.30 per million input tokens and $1.20 per million output tokens**, about **$0.18 per million** blended.
- **Speed**: around **206 output tokens per second**.
- **Cost per benchmark task**: about **$0.60**, against about **$4.00** for GPT-6.2 Astra.

So it is not the smartest model in the world, and I don't pretend it is. But reading mail, filing notes, watching repositories and running routines doesn't need a frontier model. It needs something fast, cheap and good at calling tools, all day long. For the hard tasks, MausBot lets me switch a bot to a stronger model in one click.

<div class="table-wrapper"><table><thead><tr><th></th><th>OpenAI dots</th><th>MausBot + OpenCode Go</th></tr></thead><tbody><tr><td>Price</td><td>ChatGPT Plus or higher (from $100 at launch)</td><td>$10 a month, plus hardware you already own</td></tr><tr><td>Models</td><td>OpenAI's</td><td>Any: DeepSeek, Kimi, GLM, Qwen, Claude, GPT, Gemini, local Ollama</td></tr><tr><td>Where it runs</td><td>OpenAI's cloud</td><td>Your server, laptop or VPS</td></tr><tr><td>Its computer</td><td>Managed by OpenAI</td><td>Cloud desktop, local VM, or your own machine</td></tr><tr><td>Source code</td><td>Closed</td><td>Open source (Apache-2.0)</td></tr></tbody></table></div>

### Bring the subscriptions you already pay for

The $10 plan is not a lock-in either. MausBot drives the agent CLIs you already have, using their own logins. If you already pay for **ChatGPT** (through the Codex CLI) or **Claude** (through Claude Code), your bots can run on those subscriptions with no new account and no proxy in the middle. Other engines work too: Gemini, Antigravity, Kimi, Qwen, Hermes, any OpenAI- or Anthropic-compatible endpoint, and local models through Ollama.

![Picking a model per bot](/images/posts/mausbot/model-picker.png "The model picker: a rail of providers, and every model each one offers (screenshot from the OpenMausBot README)")

That is how mine is set up:

- **Default brain**: `deepseek-v4.1-flash` through OpenCode Go, at max reasoning effort.
- **Helper and backup**: Claude Haiku on my existing Claude subscription. If the main model hits a limit or fails, MausBot automatically fails over to it.
- **Message routing**: a small "decider" model, also served through OpenCode Go, picks which bot should answer a message nobody tagged.
- **Speech-to-text**: a local Whisper server (faster-whisper large-v3) on the same box, so voice notes never leave the house.

### Your data stays on your machine

Everything the agent is, its conversations, memory, files, skills and routines, lives in a Docker volume on my own machine. Nothing is stored in someone else's cloud, and there is no account to create with the MausBot project.

The model calls themselves still go out: a prompt has to reach DeepSeek to be answered. That's where OpenCode's terms matter:

- On Go, DeepSeek V4.1 Flash is listed with **zero data retention** ([OpenCode Go docs](https://opencode.ai/docs/go); DeepSeek's zero-retention agreement is renewed monthly).
- Go **blocks by default** any paid endpoint that would train on your requests.
- OpenCode's [privacy policy](https://opencode.ai/legal/privacy-policy) says prompts are passed through to the model provider and not stored.

If you want nothing to leave at all, point a bot at a local model through Ollama. It's slower, but it's possible, which is more than a closed product offers.

### My setup: one mini PC, one Docker Compose file

Everything runs on an **HP Pro Mini 400 G9**: a palm-sized office PC with a 13th-gen Core i5-13500T and 16 GB of RAM, idling quietly on a shelf. I manage it over SSH. MausBot runs as two containers next to the rest of my homelab (monitoring, update watcher, Whisper):

- **`omb`**: the MausBot server, built on the official image with the Claude Code and Codex CLIs added.
- **`caddy`**: the web front, bound to localhost and reached from outside over a tunnel.

```yaml
services:
  omb:
    build:
      context: ./deploy/local
      args:
        BASE_IMAGE: ghcr.io/milind-soni/openmausbot:latest
        ENGINES: "@anthropic-ai/claude-code @openai/codex"
    restart: unless-stopped
    environment:
      TZ: Europe/Paris
      OMB_BROWSER_LANG: fr-FR
      LOCAL_WHISPER_URL: http://192.168.0.63:8100
    volumes:
      - data:/data
  caddy:
    image: caddy:2
    ports:
      - "127.0.0.1:8080:80"
```

The project ships a `compose.yaml` and self-hosting guides, and there are desktop builds (macOS, Windows, Ubuntu) and an npm package (`npx openmausbot`) if you just want to try it on your laptop first.

### Every bot gets a computer

This is the feature that makes it an agent rather than a chatbot. Each bot can drive a real desktop: open a browser, click through a website, fill a spreadsheet. You watch it live in a side panel and can take over at any time.

![A bot's computer panel](/images/posts/mausbot/computer-panel.png "A bot's own screen, live, with where it runs (cloud box, this machine, or off) and its routines (screenshot from the OpenMausBot README)")

On my server I use the **local VM** mode: a shared Linux VM, at most two running at once, that goes to sleep after an hour of inactivity and keeps the apps installed in it. It costs nothing extra because it runs on hardware I already own.

### More than the hosted products

This is where an open-source tool you host yourself gets ahead. Things I use every day:

- **A team, not one agent.** Several bots, each with its own role, grouped into channels (Work, Personal) with their own instructions and folders. You can install a whole team from a single Markdown file, or share yours on GitHub.
- **Ask before acting.** Shell commands, file edits and questions come up as Allow / Deny cards. You decide how much autonomy each bot gets.
- **Routines and triggers.** Scheduled jobs, webhooks and app events. My bots open pull requests on my personal knowledge base every night, so I review a diff instead of trusting a black box.
- **Skills that accumulate.** When a bot works out how to do something, it can save that as a reusable skill. A skill library grows over time, and you review new skills before they're kept.
- **A loop guard.** If a bot starts going in circles, MausBot steers it after 5 repeats and stops it after 10, so a stuck agent doesn't quietly burn your allowance.
- **Automatic failover.** When one provider hits a limit, the bot continues on a backup model instead of stopping.
- **Voice.** Replies read aloud and voice calls with your bots, with a choice of voice engines, including local ones.
- **Phone access, MCP and CLI.** Pair your phone, use your bots from Claude Desktop or Cursor through MCP, or run them from scripts and CI with the `openmausbot` command.

![Allow or deny cards](/images/posts/mausbot/approval-card.png "Bots ask before they act (screenshot from the OpenMausBot README)")

![Connected apps marketplace](/images/posts/mausbot/marketplace.png "Hundreds of apps through Composio (screenshot from the OpenMausBot README)")

### Should you switch?

If you want something that works in two clicks and you already pay for ChatGPT Plus, dots is the easy option. But if you have a spare mini PC, a Raspberry Pi 5 or a cheap VPS, and you'd rather own your agent than rent it, MausBot plus a $10 OpenCode Go plan gets you an always-on team of agents, each with its own computer and the model you choose, at half the price of a ChatGPT Plus subscription.

Links to get started:

- [OpenMausBot on GitHub](https://github.com/milind-soni/OpenMausBot)
- [OpenCode Go plans and per-model allowances](https://opencode.ai/go)
- [DeepSeek V4.1 Flash on Artificial Analysis](https://artificialanalysis.ai/models/deepseek-v4-1-flash-1017)
- [OpenAI dots](https://openai.com/dots)

Prices and benchmark scores as of December 8, 2026. They move fast, so check the linked pages before you subscribe.
