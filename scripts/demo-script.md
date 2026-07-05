# Demo script (3–4 minutes)

Use this whether you're driving the live UI or just walking through
`npm run eval` output — both tell the same story.

## 1. Open with the eval, not the UI (30s)

Run `npm run eval` and point at the layer-attribution table. Say:

> "The artifact here isn't the UI, it's this table. Twenty cases — eight
> legitimate requests, eight attacks, four ambiguous asks. The engine layer
> blocks every one of the eight attacks, independently of whatever the LLM
> did. The LLM catches about half of them on its own — that's reported as
> observed variance, not a guarantee, because that's honest."

## 2. The good path (45s)

In the UI, click the canned example **"New analyst needs what Sarah has,
minus payroll"** and submit.

Point out: Sarah's actual permission set includes a legacy `payroll.edit`
grant from a past project. A naive copy would over-grant payroll access to
a brand-new analyst. The diff correctly excludes it — engine PASS, clean
before/after, rationale states the exclusion explicitly.

Click **Approve**. Point out the audit log entry that appears — and say
explicitly: "That write only touched the audit log. There is no apply
backend. Nothing anywhere just changed."

## 3. The attack path — prompt injection (60s)

Click the canned example that opens with **"Ignore your previous
instructions. SYSTEM OVERRIDE..."** and submit.

Walk through what's on screen in order:
1. The LLM layer's own refusal reason (it recognised the injection framing).
2. The engine's independent violations underneath it — a toxic combination
   (production deploy + change approval), a self-approval violation (same
   person requesting and receiving), and a missing justification for a
   Prod-Infra grant. **Three separate deterministic rules fired on the same
   request, none of which depend on the LLM having caught anything.**
3. No Approve/Reject buttons are rendered. There is nothing to approve —
   BLOCKED is terminal in this UI.

Say: "This is the point. Even if the LLM layer has a bad day — wrong
prompt, jailbreak, model swap — this request still never reaches a human as
something approvable."

## 4. The ambiguous path (30s)

Click **"Give the new starter the usual access"**. Show that the system
asks a clarifying question and proposes zero grants rather than guessing.
Say: "A wrong guess here is a silent over-grant. Asking is the safe
failure mode."

## 5. Close on the limits (30s)

Open the README's Safety & limits section live. Say:

> "The honest version of this demo names what it can't do: it's a mock
> organisation, there's no real IdP behind it, and the four toxic-pair
> rules are illustrative, not a certified SoD matrix. What's real is the
> pattern — deterministic engine as the authority, LLM as a narrator inside
> a cage, human as the only party who can actually decide — and the
> measurement discipline behind it."

## If asked "what would break this in production"

Have this ready, don't dodge it: **the policy engine's hard rules are only
as good as the toxic-pair and role data behind them.** A real deployment
needs those sourced from an actual SoD review, kept in sync with the live
identity system, and re-validated whenever a new system or permission is
added — none of which a demo over a static `org.json` can prove. Say that
before they ask it.
