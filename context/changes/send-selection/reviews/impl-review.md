<!-- IMPL-REVIEW-REPORT -->
# Implementation Review: Send Selection

- **Plan**: context/changes/send-selection/plan.md
- **Scope**: Full plan
- **Reviewed phases**: 1, 2, 3, 4, 5
- **Date**: 2026-12-28
- **Verdict**: NEEDS ATTENTION
- **Findings**: 0 critical, 7 warnings, 3 observations — all fixed in this review

## Verdicts

| Dimension | Verdict |
|-----------|---------|
| Plan Adherence | WARNING |
| Scope Discipline | PASS |
| Safety & Quality | WARNING |
| Architecture | PASS |
| Pattern Consistency | PASS |
| Success Criteria | WARNING |

The API, the rules of an order, the SQL, the lock on orders, the protection of ordered clips and the
rule "sent clips stay saved" match the plan. No way was found for one footballer to reach another's
data, or for a stored order to change. All findings but F9 and F10 are on the phone's side.

Checked in this review: 303 tests, types, build, dry run and lint pass; the deploy runs of the last
pushes succeeded. F1 was reproduced with the real modules in a script, F2-F6 and F8 in Chromium with
mocked answers, F9 by changing the code and seeing the tests still pass, F7 and F10 by reading.

## Findings

### F1 — A late check of the orders can split one send into two orders

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/draft.ts (`check`)
- **Detail**: `check()` looks at "sending" only before its request. With an attempted order that had arrived, a slow bookmark request and a new send, the late answer swaps the draft while the send waits in the queue. The rest of the picks then goes out as a second order, or an empty order is sent and shown as a failure.
- **Fix**: Look at the status again after the answer. The send itself then gets the stored order back.
- **Decision**: FIXED

### F2 — Opening the app without a connection shows an unsent order as empty

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/FootballerScreen.tsx, src/react-app/screens/footballer/Watch.tsx
- **Detail**: "The list has not arrived" and "there are no clips" are treated the same. After a failed send and a reopening without a list, notes say "0 klipów do montażu" and picking says "Nie masz zapisanych klipów". Nothing fetches the list when the connection returns. The data on the phone is safe, but looks lost.
- **Fix**: Without a list, picking, notes and the empty "Rolki" show loading, or a failure with "Spróbuj ponownie". A failed list is fetched again on `online` and on the page becoming visible.
  - Strength: Keeps the promise that nothing looks lost; the watching screen already has both states.
  - Tradeoff: One more shared state between `Watch` and `FootballerScreen`.
  - Confidence: HIGH — reproduced, and the list has one owner.
  - Blind spot: None significant.
- **Decision**: FIXED

### F3 — A preview of a deleted clip is an empty screen without a button

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/FootballerScreen.tsx (`screen`, "preview")
- **Detail**: When the clip leaves the pool while its preview is open, nothing is drawn and everything beneath is inert. Only the phone's Back gets out.
- **Fix**: The preview stays, with "Tego klipu już nie ma." and its close button.
- **Decision**: FIXED

### F4 — After "clips_gone" the notes screen is active too early and one screen too many can close

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: src/react-app/screens/FootballerScreen.tsx (`send`)
- **Detail**: Back and "Wyślij" work while the list is fetched again. A tap on Back there, followed by the automatic close, closes picking too, and the message "Niektórych klipów już nie ma" is never seen. A second tap on send makes a second request.
- **Fix**: Keep the screen in its sending state, with Back blocked, until the list is there.
- **Decision**: FIXED

### F5 — A late list of orders takes "W rolce" away from clips just sent

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/FootballerScreen.tsx (`onOrders`), src/react-app/screens/footballer/Reels.tsx (`useOrders`)
- **Detail**: The answer replaces what the phone knows. One asked for before the send makes the clips count as new again, which invites a second order, and can hide the new order in "Rolki".
- **Fix**: Add the ordered clips instead of replacing them, and ignore an answer older than the newest request.
- **Decision**: FIXED

### F6 — A preview stops when links change, and says nothing when it cannot load

- **Severity**: ⚠️ WARNING
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/screens/footballer/ClipPreview.tsx
- **Detail**: Every list has new links, so a list that arrives while a preview plays reloads the video and leaves it stopped at the start. An expired link or a dead connection gives a black screen where taps do nothing. The player handles both.
- **Fix**: Keep the link the preview opened with. On an error fetch new links once by itself, then show "Nie udało się odtworzyć klipu" and "Spróbuj ponownie", as the player does.
- **Decision**: FIXED

### F7 — An attempted order can end in an empty notes screen

- **Severity**: ⚠️ WARNING
- **Impact**: 🔎 MEDIUM — real tradeoff; pause to reason through it
- **Dimension**: Plan Adherence
- **Location**: src/react-app/lib/draft.ts (`check`), src/react-app/screens/FootballerScreen.tsx
- **Detail**: Two cases. When the check finds that the order had arrived while its notes screen is open, the screen turns into "0 klipów do montażu" and nothing says that the order was sent. When the footballer un-picks or un-saves every clip of an attempted order, "Ta rolka nie została jeszcze wysłana." stays in "Rolki" and leads to a button that cannot be pressed.
- **Fix**: Show the sent screen when the check finds the order and picking or notes are open. With no clips left, "Spróbuj ponownie" leads to picking, and a check that does not find the order ends the attempt. The ID stays the same, so a late arrival still cannot make two orders.
  - Strength: Follows "the stored order is shown as sent" from the plan.
  - Tradeoff: The screen can change without a tap, once, when the answer arrives.
  - Confidence: HIGH — the sending path already does the same.
  - Blind spot: None significant.
- **Decision**: FIXED

### F8 — The browser's Forward closes a screen

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Safety & Quality
- **Location**: src/react-app/lib/back.ts (`popped`)
- **Detail**: Every move through the history counts as Back. Forward, a swipe from the right edge in Safari on an iPhone, closes the screen beneath, and the next Backs do nothing. No picks are lost.
- **Fix**: Store each entry's place in the history and compare it; a move forward is undone.
- **Decision**: FIXED

### F9 — The test of the picture's link does not check its type

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Success Criteria
- **Location**: src/worker/clips.test.ts ("gives a second link that takes one JPEG…")
- **Detail**: It compares signatures of two different keys, which always differ. With the picture signed as a video all tests still pass, so criterion 1.1 is not proved. The code itself is right.
- **Fix**: Sign the same address again as `image/jpeg` and as `video/mp4` and compare.
- **Decision**: FIXED

### F10 — Documentation and one text lag behind

- **Severity**: 🔍 OBSERVATION
- **Impact**: 🏃 LOW — quick decision; fix is obvious and narrowly scoped
- **Dimension**: Plan Adherence
- **Location**: README.md, context/changes/send-selection/plan.md, src/react-app/screens/footballer/ReelNotes.tsx
- **Detail**: The README says how to remove everything about a footballer, but not that their orders now stand in the way. After a server failure the notes screen leaves out "Klipy i uwagi są zapisane.", which the plan asks for. The plan says two tables are read for the list, and there are three. It also says that Back from the sent screen leads to watching; when the reel was started in "Rolki", it leads there.
- **Fix**: Complete the README and the text, and note the last two in the plan. Back to the tab the footballer came from is kept: it never leads to the sent draft, which was the point.
- **Decision**: FIXED

## Triage

Fixes: commit 15b0bd4. By the project instructions this step runs without questions, so the thread took the recommended fix
for every finding. For F10 the text and the documents were changed, and Back to "Rolki" was kept.

After the fixes: 307 tests, types, build, dry run and lint pass. F2-F8 and the text of F10 were
checked again in Chromium with touch and mocked answers. Not checked: real phones and Safari. The
manual rows 1.8, 3.11-3.13, 4.12, 4.13 and 5.9 of the plan stay open.
