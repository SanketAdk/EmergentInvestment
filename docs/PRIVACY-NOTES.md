# What the site records about people

Plain notes for the owner, to know what is stored and to answer questions. This is not a legal text and not legal advice. Before the privacy page of the site is written from it, let somebody who knows the law of Nepal read it.

## Visitors of the public site

| What | Why | How long | Who sees it |
|---|---|---|---|
| How often each page was opened, and each PDF downloaded, as one number a day | to see what people read | this month and the 13 before it | superadmin and owner |
| An estimate of how many different visitors there were, for each day and month | the same | the same | superadmin and owner |
| A coded form of the network address, for the current hour | so that one computer cannot fill the counts | it goes with the first visit of the next hour | nobody |

- The browser of a visitor sends the address of the page and nothing else. There is no cookie, no identifier and nothing kept in the browser. Nothing comes from another company.
- For the estimate, our server turns the network address and the browser into one of 16384 points, with a secret key. Many visitors share a point. Only the points that were marked are kept, until the end of the day and of the month. Nobody can read an address from them.
- Staff and programs that say what they are, such as search robots, are not counted.

## People who send a message

| What | Why | How long | Who sees it |
|---|---|---|---|
| Name, email, subject and message | to answer | until staff delete it | all staff. A copy goes to the owner's email |
| A coded form of the network address | so that nobody can send hundreds | until a message is sent more than a day later | nobody |

## Investors

| What | Why | How long | Who sees it |
|---|---|---|---|
| Each copy of an exclusive PDF they download: name, which PDF, time, copy number, and whether it was sent | to find out whose copy was passed on | 24 months, also after the account is deleted | all staff, by typing a copy number |
| Name, email, mobile number, and what was opened to them | to give access | until the account is deleted | all staff |
| The time of the last login | to see whether the account is used | until the account is deleted | all staff |
| Each login, also failed ones: name, time, result and kind of device | to notice misuse | 12 months, also after the account is deleted | superadmin and owner |

- What an investor reads on the site is not recorded for that person. Downloads of exclusive PDFs are. A public PDF adds one to the number of that PDF, without a name.
- The name of the investor, the date and the number are also printed on every page of their copy. **The owner has not agreed to the 24 months yet.** The privacy page must mention this record and the name on the copies.

## Staff

| What | Why | How long | Who sees it |
|---|---|---|---|
| Name, username and email, and when it was confirmed | to log in, and to get a code for a forgotten password | until the account is deleted | superadmin and owner |
| A request for such a code: account, address and time, with a coded form of the value in the browser | so that nobody can guess | until somebody asks for a code more than a day later | nobody |
| Each login, also failed ones | to notice misuse | 12 months | superadmin and owner |
| What they add, change, publish and delete, with the time and the kind of device | to know who did what | 24 months, also after the account is deleted | superadmin and owner |
| When they see, copy or change the password of an exclusive PDF, without the password | the same | 24 months | superadmin and owner |
| Which exclusive PDFs they open, each time, and of which exclusive items they see images, once a day | to protect exclusive research | 24 months | superadmin and owner |
| Who made each page and item, and who last published it | the same | until the item is deleted | superadmin and owner |

Tell employees about this before they start.

## For every login

- A failed login of an unknown account is stored as "Unknown account". What was typed is never stored, because people sometimes type a password in the wrong place.
- Coded forms of the network address and of the name that was typed are kept to stop guessing. They go with the first login that comes more than a day later.
- The kind of device is only browser, system, and phone, tablet or computer. It comes from the browser itself and can be wrong.
- No record of ours holds a password, a code or a network address.
- Old records go by themselves with the first visit, login or change of a new day.

## What others keep

The site runs on services that keep records of their own. We cannot switch all of that off. Look at their current terms before launch.

- **Supabase** keeps the accounts, and with each open session the network address and the browser. It also keeps technical logs of requests for some days, depending on the plan.
- **Vercel** sees every request, with the network address, and keeps technical logs for a time that depends on the plan. We do not use its visitor statistics.
- **Resend** carries the emails about new messages and the codes for forgotten passwords, and keeps them for a time.
- **Backups** hold everything that was in the database on that day. What is deleted on the site stays in older backups until those are deleted too. `docs/DEPLOY.md` says how backups are made: keep them safe, and not longer than needed.

## If somebody asks for their data to be deleted

Delete the investor at `/investors`, or the message at `/admin/messages`. The name then stays in the record of logins for up to 12 months, in the record of PDF copies and in the activity record for up to 24 months, and in backups.
