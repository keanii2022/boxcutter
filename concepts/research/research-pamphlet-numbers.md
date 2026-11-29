# Pamphlet numbers: BoxCutter AI helpers vs the alternatives (checked Nov 26, 2026)

Labels: **F** = fact from the source, **I** = my math or inference, **V** = vendor's own data (they sell phone or AI tools, so it may be biased).

## Key numbers

| What | Number | Label | Source |
|---|---|---|---|
| SF minimum wage | $19.18 now, **$19.61/hr from Jul 1, 2026** | F | [sf.gov](https://www.sf.gov/information/minimum-wage-ordinance) |
| Receptionist, SF-Oakland-Fremont metro, May 2025 | 10th pct $18.08, 25th pct $20.88, **median $23.77**, mean $25.58 | F | BLS OEWS API, series OEUM0041860000000434171(06/07/08/03); [metro release](https://www.bls.gov/regions/west/news-release/2026/occupationalemploymentandwages_sanfrancisco_20260709.htm) |
| Customer service rep, same metro | 10th $20.38, **median $27.80** | F | BLS OEWS 43-4051 |
| Admin assistant (general), same metro | 10th $21.90, **median $29.86** | F | BLS OEWS 43-6014 |
| Medical secretary, same metro | **median $29.49** | F | BLS OEWS 43-6013 |
| Employer cost on top of wages, firms with 1-49 workers | Benefits are 25.9% of total pay, which works out to **+35% on top of wages**. Payroll taxes and other required costs alone are 7.9% of total pay (**+11% on wages**) | F, math I | [BLS ECEC Table 6, Jun 2026](https://www.bls.gov/news.release/ecec.t06.htm) |
| Ruby (live receptionists) | $250/50 min, $395/100, $720/200, $1,725/500, so **$3.45-$5.00 per minute** | F | [ruby.com/pricing](https://www.ruby.com/pricing/) |
| Smith.ai (live receptionists) | $300/30 calls, $810/90, $2,100/300. Extra calls cost **$8.50-$11.50 each** | F | [smith.ai/pricing](https://smith.ai/pricing) |
| AnswerConnect | $350/200 min (+$49.99 setup), $395/300, $575/400. Extra minutes cost $1.85 ($2.50 on Entry) | F | [answerconnect.com/plans-direct](https://www.answerconnect.com/plans-direct) |
| Big companies, cost per contact handled by a person | **$13.50 median** (self-service $1.84), Feb 2024 | F, secondhand (Gartner page is paywalled, 403 for me) | [Gartner abstract](https://www.gartner.com/en/documents/5164231) |
| Enterprise AI agent pricing | Salesforce Agentforce **$2 per conversation**, or $0.10 per action; Amazon Connect **$0.038/min** plus phone charges | F | [Agentforce pricing](https://www.salesforce.com/agentforce/pricing/), [AWS](https://aws.amazon.com/connect/pricing/) |
| Home-service calls that reach a person | **52%** (65% if you drop calls under 15 seconds), Jul 2026 | V (Invoca customer base) | [Invoca 2026](https://invoca.com/reports/the-invoca-home-services-lead-conversion-benchmarks-report-2026) |
| Missed-call rate by industry | Healthcare 32%, legal 28%, home services 14% (Jan 2025) | V, secondhand (press release returned 403) | [CallRail via BusinessWire](https://www.businesswire.com/news/home/20250114793850/en/CallRail-Releases-Report-Benchmarking-Marketing-Efforts-for-Small-Businesses) |
| Missed callers who leave a voicemail | **15%** of more than 18M missed calls, Jul-Sep 2026 | V (Quo) | [Quo](https://www.quo.com/blog/why-callers-dont-leave-voicemail/) |
| Consumers who have dropped a business after an unanswered call | 78%; 42% *say* they leave voicemails (survey of 1,000, 2025) | V, self-reported | [CallRail](https://www.callrail.com/blog/missed-calls-cost-businesses-more-than-ever) |
| Value of one missed home-service lead | **No credible measured figure found.** Vendor calculators use made-up inputs | - | Invoca 2026 (calculator ranges from $50 to $10,000) |
| Owner hours per week on admin | **No solid US figure found.** The UK figure is 7.3 h/wk (NerdWallet/OnePoll, 500 owners) | - | [NerdWallet UK](https://www.nerdwallet.com/uk/business/survey-how-uk-business-owners-are-prioritising-time-and-money-in-2025/) |

Notes: the metro includes Oakland and the East Bay, where CA's lower minimum wage applies. That's why the 10th percentile ($18.08) sits below SF's minimum. Inside SF, the legal floor is $19.61. The wage data is from May 2025, so pay today is likely a little higher (I).

## Monthly cost of a person (I)
Full-time = 173.3 hrs/mo; part-time (20 h/wk) = 86.7 hrs/mo. The low end adds only required costs (+11%). The high end adds a typical small-firm benefits package (+35%).

| Role | Part-time, all-in | Full-time, all-in |
|---|---|---|
| Receptionist at SF minimum ($19.61) | $1,880-$2,290 | $3,760-$4,590 |
| Receptionist, median ($23.77) | $2,280-$2,780 | $4,560-$5,560 |
| Customer service rep, median ($27.80) | $2,670-$3,250 | $5,330-$6,510 |
| Admin assistant, median ($29.86) | $2,860-$3,490 | $5,730-$6,990 |

Your "+20-30%" guess is a bit low. BLS says small firms average +35% on wages when benefits are included. Required costs alone are about +11%.

## Is "half or more" defensible? (I)
- **Year one** with BoxCutter: $2,500 + 12 x $300 = $6,100, or about $508/mo. Year two on: $300/mo.
- **Vs a part-time SF-minimum receptionist** ($22.6k-$27.5k/yr): about 22-27% of the cost in year one, 13-16% after. **Yes, defensible.**
- **But it doesn't replace a person.** The fairer test: at a median receptionist's all-in rate ($26-$32/hr), $300/mo pays for itself if it takes about **2-3 hours a week** of phone and admin work off someone's plate (4-4.5 h/wk in year one).
- **Vs answering services: NOT half at the entry tier.** Ruby's $250, Smith.ai's $300 and AnswerConnect's $350 cost about the same as $300/mo. Half-price only holds at volume. Example: a shop with 150 calls a month at roughly 3 minutes each would pay Ruby $1,725 (500-min plan), Smith.ai about $1,440 ($810 + 60 extra calls x $10.50) and AnswerConnect about $668. That's a made-up scenario, not data.
- Check before printing: "about $300/mo" includes AI usage. Make sure a busy shop doesn't push your own usage costs past that, or add a call cap.

## Pamphlet-ready lines (true as written)
1. "In San Francisco, a part-time receptionist costs about $1,900-$2,300 a month at minimum wage once you add payroll taxes. Our AI helper runs about $300 a month after setup."
2. "Live answering services charge by the minute or by the call: $3.45-$5 a minute at Ruby, $8.50-$11.50 for each call over your plan at Smith.ai. Ours is one monthly price." (Only if pricing really is flat.)
3. "When a call goes to voicemail, most people just hang up. In one 2026 study of 18 million missed calls, only about 1 in 7 left a message."* (*Quo phone data)
4. "It picks up every call, day or night, books the job and texts you the details, so you can stay under the sink." (Product claim. Only print it if the build does all of that.)

## Don't claim this
- "Replaces your receptionist" or "fire your front desk." It takes tasks off someone's plate.
- "62% of small-business calls go unanswered." It comes from a Jan 2016 study of 85 businesses.
- "85% of callers never call back." I couldn't trace it to any study.
- "Each missed call costs you $X." No measured figure exists.
- "Half the price of an answering service." False against entry plans, especially in year one.
- "Big companies pay $13.50 a call" as if it's current. It's a Gartner figure from Feb 2024 that I saw secondhand. Say "industry research" plus the year, or skip it.
- "Studies show..." with no footnote. Every stat on the pamphlet needs its source and year printed small.
- Any vendor stat (Invoca, CallRail, Quo) without saying it came from a vendor's own data.
