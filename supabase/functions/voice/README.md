# Online help for voice capture

Not deployed, and not needed. Persona records, writes down and fills in entries on the device without it.

When it is switched on it adds two buttons, each of which asks before it sends anything:

- **Suggest with AI** sends the words of one recording, never the sound.
- **Write it down online** sends one recording, for a device that cannot write it down itself.

## Switching it on

1. Run `supabase/optional/voice_usage.sql` in the SQL editor. It counts what is spent.
2. Set the secrets of the function (Supabase, Edge Functions, Secrets). Keys belong here and nowhere else.

   | Secret | Meaning |
   | --- | --- |
   | `VOICE_ALLOWED_USERS` | User ids that may use it, with commas, or `everyone`. Empty means nobody. |
   | `VOICE_MONTHLY_LIMIT_USD` | Stops for the rest of the month before this is passed, for everyone together. `0` or empty keeps it off. |
   | `VOICE_SUGGESTER` | `anthropic` (Claude Haiku 5.5) or `openai` (GPT-6 Luna). Empty means no AI suggestions. |
   | `VOICE_TRANSCRIBER` | `openai` (GPT-Transcribe, up to 10 minutes) or `google` (up to 1 minute). Empty means no online transcription. |
   | `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_SPEECH_API_KEY` | Only the one that is used. Limit Google's key to the Speech-to-Text API. |
   | `VOICE_PER_MINUTE`, `VOICE_PER_DAY` | Uses for one person. 3 and 40 when empty. |

3. Set a spending limit at the provider too.
4. Deploy with `supabase functions deploy voice`.
5. Set `extra.cloudVoice` to `true` in `app.json` and publish. Each person still switches it on in Settings, Voice.

## Prices (published prices on 2026-12-29)

| Use | Price | 100 recordings of 2 minutes |
| --- | --- | --- |
| Suggestions, Claude Haiku 5.5 or GPT-6 Luna | US$0.10 and US$0.50 per million tokens in and out | about US$0.05 |
| Transcription, OpenAI GPT-Transcribe | US$0.0045 a minute | US$0.90 |
| Transcription, Google standard | US$0.024 a minute after 60 free minutes (US$0.016 with data logging) | up to US$4.80 |

## How it is kept in check

The most a request can cost is reserved before it is sent, so the monthly limit cannot be passed by several at once. The
same request is never paid for twice, and nothing is tried again by itself. If a provider fails, the reserved amount stays
counted, because it may still charge. Only the kind of use and its cost are stored, never words or sound.

The providers were tested with pretend answers only. Try each with a real key and a low limit before relying on it.
