# Interview record · K5.9 A Lens in Excel

The input of the card as the interview gave it: what the author said, what Claude brought, and where each answer went in the card. It is what the fact check reads the card against.

| | |
| --- | --- |
| Card | K5.9 A Lens in Excel (Compass, section K5 Data Hub) |
| Author | Max |
| Interviewed | 2026-11-14, with the learning-card skill |
| Fact check | Claude, an independent check against the requirements and the code on 2026-11-14, reviewed by Max |
| Test reader | To name, in prod (DEC-LR-38) |

## 1. The reader's question

**Asked:** Not asked: the author asked Claude to write out all the cards on the states of Data Hub, to review them together.

**Answer:** Claude's suggestion, from the places that meet the reader (MSG-KEY-03 "Excel keys end soon" and MSG-KEY-02 "The Data Team revoked an Excel key"; MSG-KEY-03 replaced MSG-KEY-01 on 2026-12-02, DEC-CH-07): "My Excel gets nothing new since this morning. Did someone delete the data?", from a colleague from finance at the month end. Whether colleagues say it this way is for the test reader.

**In the card:** Why now, the quote and the situation.

## 2. What went wrong

**Asked:** Not asked: drafted by Claude.

**Answer:** Claude's suggestion, from DEC-CH-07 (the Excel key: personal, for one Lens and one workbook, made on the page of the Lens with Open in Excel, with an address of its own, shown once, lasts a year, stops when its Lens is deleted, when its User may no longer see the Lens or can no longer sign in, revoked by the Data Team; Excel signs in with Basic, the e-mail address as user name and the key as password), DEC-CH-03 (Excel gets only the result of a Lens, its Parameters at their defaults, at every refresh) and the two Messages: the finance team refreshes a Lens through Power Query; once a month its User gets the Message that lists the keys that end the month after, makes a new key on the page of the Lens and changes the source address and the password in the workbook to those of the new key. Expected misconceptions, none heard yet: the data was deleted; a new copy of the workbook helps; I share my key with a colleague; a whole Resource can go to Excel.

**In the card:** the situation of Why now; Core idea, "At Immoscoop"; the wrong answers of the three questions.

## 3. The aha

**Asked:** Not asked: drafted by Claude.

**Answer:** Claude's suggestion: Excel gets the result of a Lens through a personal key that lasts a year: when Excel gets nothing new, the key stopped, not the data.

**In the card:** Core idea, the rule.

## 4. The everyday anchor

**Asked:** Not asked: drafted by Claude.

**Answer:** None. The author left the anchor out of K5.7 and K5.8 as not adding value to a card about a state of Data Hub, and asked for these cards in the same way: the reader meets the state on a screen, which is its physical part (DEC-LR-36).

**In the card:** nothing: Core idea holds the rule and the example only.

## 5. Never again, ask first

**Asked:** Not asked: drafted by Claude.

**Answer:** Claude's suggestion: never share your key; a colleague makes their own; ask first "Is my key still valid?". Tested out loud: either answer leads to a next step, not to a wrong one.

**In the card:** You can now, the first question; a wrong answer.

## 6. One card or a family

**Asked:** Not asked: drafted by Claude.

**Answer:** Claude's view: one card, next to K5.8 A Lens or your own query and K5.10 What your Permission group allows.

**In the card:** Nothing; see To do.

## 7. Neighbours

**Asked:** Not asked: drafted by Claude.

**Answer:** Claude's suggestion: Next to it K5.8 and K5.10; Apply to the Excel keys on My page (`/me/keys`), which lists and stops the keys of every Lens; keys are made on the page of the Lens (DEC-CH-07). Glossary term: Excel key.

**In the card:** Where to next, and the term in bold.

## The ladder

1. **Story:** a key card of a building that stops working after a year: the building is still there.
2. **Structure:** Excel → the Excel key → the Lens → its result, at every refresh; the key stops: Excel gets nothing.
3. **Data Hub:** the Excel keys on My page, and the Message a month before a key stops.

The card has no See it: the third rung is a screen of Data Hub, not a chart. Apply leads there instead. The first two rungs are pictures (Figma work); the card has no place for them yet.

## Who brought what

The author asked Claude to write out all the cards on the states of Data Hub, without an anchor, and reviews them together. Claude brought everything in the card, from the rules of Data Hub and its Messages. A "yes" to a suggestion weighs less than the author's own words, so the fact check and the test reader carry more weight here than usual.

The author reviewed the cards together: "All good", and asked Claude to check the open facts itself. Checked by Claude in the code on 2026-11-14, at the author's request: My page lists every key with its columns Last used and Ends, and Stop all (the texts of the web app, DEC-CH-07); a key signs in in the name of its User (the Excel key in docs/definitions.md), and a change of Permission group holds in Excel too (MSG-USR-01). The card says both. Updated on 2026-12-09 at the author's request to DEC-CH-07: keys are made on the page of the Lens, one per Lens and workbook, with an address of their own; MSG-KEY-03 replaced MSG-KEY-01.

The fact check, by an independent pass of Claude on 2026-11-14, read the card against the requirements, the Message Catalogue and the code. Nothing to change; it noted that a year is the default lifetime of a key, set per Permission group.

## To do
- [ ] Test reader: a colleague outside data reads the card in prod and says in their own words what they learned (DEC-LR-38)
