# Demo guide (about 6 minutes)

Setup: `node scripts/dev-peers.mjs`, then `PORT=5180 npm run dev -w @consentchain/web`, open http://localhost:5180. Everything is fictional.

1. **Landing.** Read the headline. In the hero, pick *Clinic scheduling* and *Display name*, press **1 Grant access**, **2 Agent requests it**: the peer shows Delivered. **3 Revoke**, **4 Request again**: Blocked, `GRANT_REVOKED`. Press **Ask for a field not granted**: Blocked. Every state comes from the real engine; the label says no AI model runs here.
2. **Live flow → Start scenario.** Run steps 1 to 12. Step 1 opens the consent review: untick a field to narrow it, keep "This session" and delegation allowed. Watch the diagram: Requested, then Allowed, then Delivered are separate states. Step 3 is blocked before the vault is read. Step 4 shows the same-origin look-alike refused. Step 8 to 12 show delegation, a refused widening, and cascade revocation. Select a peer to open the inspector (lifecycle, fields asked/allowed/delivered, rule, grants, receipts).
3. **Real agent network.** Open "Run the real agent network" and send *Arrange my check-up with scheduling, insurance and transport.* Allow each origin card, then approve each consent review. With the scripted provider the replies are scripted; the policy decisions are real. Send the request again to see per-disclosure confirmation dialogs. Ask for the over-asking fixture to see the credential request refused.
4. **Grants.** Open the delegation tree. **Delegate…** and try an extra field or longer expiry: refused with an explanation. **Revoke + N derived**.
5. **Receipts.** Expand one: Delivered vs Allowed-not-delivered vs Blocked; delegation receipts; export JSON.
6. **ConsentLab → Run all scenarios.** Ten scenarios, each with setup, expected result (written before the run), actual decision, delivery and receipt. Scenario 10 shows an unknown delivery that is not retried.
7. **ConsentBench.** Recorded results, baseline comparison, mutation checks, limits.
8. **Developers.** Create a grant, evaluate, authorize, delegate, revoke; copy the generated code.

Honest framing for judges: peers are fictional and declarative, the dev provider is a script, nothing was run on a public host, and no real model was tested.

## Consumer workspace

Open `/app`. After onboarding, use **Assistant** to start a task, answer the request in **Requests** (untick fields to approve part of it), then review **Agents**, **Permissions** and **Activity**. Evidence: `tests/e2e/consumer.e2e.mjs`.

## Travel scenario (fictional)

In the assistant choose **Plan my trip**. Two destinations ask separately: the Harbor hotel desk (display name, dates, travelers, room preference) and the Airport transfer desk (pickup area, dates, travelers). Each is its own permission. Say "Ask the over-asking hotel fixture to hold a room for my trip." to see a destination that asks for a payment reference and a credential get nothing. No booking, payment or reservation is made: peers only state what they need.

`tests/e2e/travel.e2e.mjs` checks, on the real engine and runtime: each destination receives only its own fields, the model provider never sees a vault value, the prohibited request is refused, a trip helper can hold only a subset of one grant for one destination, and expiry, revocation and session end stop both the agent and its helper. It uses the scripted development provider, which is deterministic and is not a language model.
