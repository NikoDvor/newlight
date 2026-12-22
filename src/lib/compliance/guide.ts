/**
 * Compliance Guide content (Dec 17 2026): the in-app, multi-page reference behind the checker. Built from the
 * Dec 2026 research report. Pages render in src/components/compliance/ComplianceGuide.tsx; the banned-terms
 * database and disclosure library pages are generated from ./rules.ts so they always match the checker.
 * Severities are NewLight's own risk ratings; regulators judge on facts and circumstances.
 */
export interface GuideSection { h: string; body?: string; bullets?: string[]; table?: { cols: string[]; rows: string[][] } }
export interface GuidePage { id: string; title: string; group: string; summary: string; sections: GuideSection[]; cites?: string[] }

export const GUIDE_UPDATED = "December 22, 2026";

export const GUIDE: GuidePage[] = [
  {
    id: "start", group: "Start here", title: "How to use this",
    summary: "What the compliance checker does, what it can't do, and how content gets approved.",
    sections: [
      { h: "The short version", bullets: [
        "Paste any post, ad, page, email, review reply or script into a compliance check and press Run compliance check.",
        "Red = not allowed as written. It can't be approved or used until it's fixed (hard stop).",
        "Amber = allowed only with a disclosure or proof on file. Blue = a compliance officer has to look.",
        "Every check is saved to the compliance log: who ran it, the text, the result and the date.",
        "Two passes run: about 100 keyword and pattern rules (instant, same answer every time) and an AI review that reads the content in context.",
      ] },
      { h: "What the checker is not", body: "It's a screening aid, not legal or compliance advice and not an approval. A clean result means \"nothing was flagged\", never \"compliant\". The firm's chief compliance officer (RIA) or registered principal (broker-dealer) reviews and approves every piece, and stays responsible for filing and records." },
      { h: "Where the check runs", bullets: [
        "AI Growth Advisor → Compliance (this guide, the checker and the log).",
        "Every Outreach module: Market Research, Website, SEO, AI Visibility, Social Media, Ads, Landing Pages, Funnels.",
        "Firm accounts: Google Business Profile, LinkedIn and the Approval Queue (checks every submission automatically; Block-level items can't be approved).",
      ] },
      { h: "What gets firms fined (the pattern)", body: "Nearly every enforcement case and exam finding since 2022 comes down to a few detectable patterns: absolute claims nobody can prove (\"conflict-free\", \"first regulated AI advisor\"), awards and testimonials without their same-page disclosures, hypothetical or cherry-picked performance shown to the public, and anything implying a regulator approved the firm." },
    ],
  },
  {
    id: "timeline", group: "Start here", title: "What changed 2024–2026",
    summary: "The rule changes, staff guidance and cases that matter, newest last.",
    sections: [
      { h: "Timeline", table: { cols: ["Date", "What happened", "What it means for content"], rows: [
        ["Mar 18, 2024", "SEC AI-washing cases: Delphia ($225,000) and Global Predictions ($175,000)", "AI claims must match real, current capability"],
        ["Apr 17, 2024", "SEC risk alert on the Marketing Rule's general prohibitions, records and Form ADV", "Source of many phrase rules: \"free of all conflicts\", fake media mentions, SEC logos"],
        ["Sept 9, 2024", "SEC charges nine advisers, $1.24M total", "\"Conflict-free\", undated ratings, fake testimonials"],
        ["Oct 21, 2024", "FTC Consumer Review Rule takes effect", "No fake, paid-for-sentiment, gated or suppressed reviews"],
        ["Mar 19, 2025", "SEC FAQs: extracted performance and portfolio characteristics", "Gross-only extracts allowed with total portfolio net shown"],
        ["Sept 4, 2025", "First Marketing Rule case under Chair Atkins: Meridian Financial, $75,000", "\"Refuse all conflicts of interest\" = unsubstantiated claim"],
        ["Nov 17, 2025", "SEC FY2026 exam priorities", "Marketing still reviewed in compliance-program exams; AI claims scrutinized"],
        ["Dec 16, 2025", "SEC risk alert on testimonials, endorsements and ratings", "A hyperlink doesn't satisfy \"clear and prominent\"; disclosures must be as prominent as the testimonial"],
        ["Jan 1, 2025", "FDIC Part 328 compliance date", "Non-banks mentioning FDIC insurance need specific disclosures"],
        ["Jan 15, 2026", "SEC FAQs: model vs. actual fees; promoters with SRO orders", "Performance and promoter logic"],
        ["Jul 9, 2026", "FINRA Regulatory Notice 26-14 proposes risk-based pre-approval (proposal only)", "Universal principal pre-approval still required today"],
        ["Oct 15, 2026", "SEC approves FINRA 2210(d)(1)(F)(iv): projections and targeted returns under conditions", "Effective Feb 1, 2027; public and retail use stays high-risk"],
      ] } },
      { h: "Still in flux", bullets: [
        "FINRA's projections amendment isn't in force until Feb 1, 2027.",
        "Regulatory Notice 26-14 is only a proposal; keep universal pre-approval until it's adopted.",
        "SEC relief under Chair Atkins has covered performance mechanics, not the misleading-claims standards. The checker uses the strictest current standard.",
      ] },
    ],
    cites: ["SEC-FAQ", "RA-2024", "RA-2025", "SEC-2024-121", "Meridian", "FTC-465"],
  },
  {
    id: "sec-rule", group: "SEC (investment advisers)", title: "SEC Marketing Rule 206(4)-1",
    summary: "The rule for every SEC-registered adviser's advertising since Nov 4, 2022.",
    sections: [
      { h: "What counts as an advertisement", bullets: [
        "Any communication to more than one person offering advisory services: websites, social posts, list emails, videos, podcasts, Google Business Profile posts, paid ads, pitch books.",
        "Any paid testimonial or endorsement, even oral.",
        "Not included: true one-on-one communications (unless they contain hypothetical performance), unscripted live talks, and information a regulation requires.",
      ] },
      { h: "The seven general prohibitions", body: "An advertisement may not:", bullets: [
        "1. Include an untrue statement of material fact, or leave out a fact needed to keep it from misleading.",
        "2. Include a material fact the adviser can't substantiate on the SEC's demand. (The SEC's workhorse: Meridian was fined on this alone.)",
        "3. Create an untrue or misleading implication.",
        "4. Discuss benefits without fair and balanced treatment of the risks and limits.",
        "5. Reference specific investment advice in a way that isn't fair and balanced (cherry-picking).",
        "6. Include or exclude performance, or pick time periods, in a way that isn't fair and balanced.",
        "7. Be otherwise materially misleading.",
      ] },
      { h: "What this means for every piece of content", body: "Every factual claim needs proof on file before approval: numbers, \"first\", \"only\", \"largest\", AUM, client counts, credentials, media appearances, awards." },
      { h: "Books and records (Rule 204-2) and Form ADV", bullets: [
        "Keep a copy of every advertisement, rating questionnaires, the basis for testimonials and endorsements, and performance workpapers: 5 years, the first 2 in the office.",
        "Exam findings: social posts not kept, performance support missing, Form ADV Item 5.L answered \"no\" for ratings or hypothetical performance the website actually used.",
        "When you approve content with a rating, testimonial or performance, check Form ADV Item 5.L.",
      ] },
    ],
    cites: ["206(4)-1", "206(4)-1(a)", "SEC-FAQ", "RA-2024"],
  },
  {
    id: "testimonials", group: "SEC (investment advisers)", title: "Testimonials, endorsements & reviews",
    summary: "Client quotes, influencers, referral rewards, Google reviews and the FTC review rule.",
    sections: [
      { h: "Definitions", bullets: ["Testimonial: from a current client (or current private-fund investor).", "Endorsement: from anyone else: former clients, influencers, other professionals."] },
      { h: "Required disclosures (same place, at least as prominent)", bullets: [
        "Whether the person is a client or not.",
        "Whether they were paid (cash or non-cash), and the material terms of that compensation.",
        "Any material conflicts of interest.",
        "Dec 2025 risk alert: a hyperlink to the disclosures doesn't count; smaller or lighter fonts were faulted.",
        "FINRA also requires: \"may not be representative of other customers' experience\", \"no guarantee of future performance or success\", and \"paid testimonial\" when over $100.",
      ] },
      { h: "Paid promoters", bullets: [
        "Over $1,000 in 12 months: a written agreement describing the services and pay. Splitting payments to stay under $1,000 was flagged in Dec 2025.",
        "No paying disqualified (\"ineligible\") people. Promoters with an SRO order (not a bar): disclose it for 10 years (Jan 2026 FAQ).",
        "Refer-a-friend rewards are paid testimonials.",
      ] },
      { h: "Reviews (Google, Yelp, Facebook, Wealthtender)", bullets: [
        "Independent review sites you don't edit, curate or selectively display generally aren't your advertisement.",
        "They become yours (adoption or entanglement) if you feature only the good ones, reply with thanks that amplifies them, pay for placement or ask reviewers to edit.",
        "Gift cards for reviews made them paid testimonials with no disclosure (Dec 2025 risk alert).",
        "FTC Consumer Review Rule (Oct 21, 2024): no fake or AI-written reviews, no rewards that depend on positive sentiment, no undisclosed employee or family reviews, no suppressing negative reviews, no company-controlled \"independent\" review sites. Up to $51,744 per violation at adoption.",
        "Replying to a review: never confirm the person is a client or discuss their account (Reg S-P). Use a neutral reply.",
      ] },
      { h: "Safe review request", body: "\"We welcome honest feedback on Google.\" Sent to every client the same way, with no reward and no condition on what they say." },
    ],
    cites: ["206(4)-1(b)", "RA-2025", "2210(d)(6)", "FTC-465", "17-18", "RegSP"],
  },
  {
    id: "ratings", group: "SEC (investment advisers)", title: "Awards, ratings & \"best advisor\" claims",
    summary: "Forbes, Barron's, Five Star, \"best in [city]\": what's allowed and what isn't.",
    sections: [
      { h: "\"Best financial advisor in [city]\"", body: "Not allowed on its own. It's a ranking claim no firm can substantiate, and it implies an objective ranking exists. The only way to say anything like it is to name a real third-party rating, with every disclosure below. Even then, say \"named to\", not \"the best\"." },
      { h: "When a third-party rating can be shown", bullets: [
        "The firm has a reasonable basis to believe the survey made favorable and unfavorable answers equally easy, and wasn't designed to produce a set result.",
        "Shown clearly and prominently, in the same place: the date given, the period it covers, who gave it, and any compensation (participation fees, logo or reprint licenses, \"priority placement\", referral fees, fees to be considered).",
      ] },
      { h: "What examiners flagged", bullets: [
        "Year ranges that include years the firm didn't win (\"2019–2025\").",
        "Logos that don't identify the rater; disclosures at the bottom of the page.",
        "Implying the firm was the sole winner of a multi-recipient award (\"#1\").",
        "Saying \"highly rated\" when the method rested on AUM, client counts or peer nominations rather than advice quality.",
        "Ratings more than five years old with no date (four firms fined, Sept 2024).",
      ] },
      { h: "Template", body: "\"Named to [Award] by [Rater], published [date], covering [period]. [No fee / $X] was paid to be considered for or to use this recognition. Based on [criteria]; not indicative of future performance or client experience.\"" },
    ],
    cites: ["206(4)-1(c)", "RA-2025", "RA-2024", "SEC-2024-121"],
  },
  {
    id: "performance", group: "SEC (investment advisers)", title: "Performance, projections & hypotheticals",
    summary: "Return numbers, backtests, calculators and \"what if you'd invested\" examples.",
    sections: [
      { h: "Showing actual performance", bullets: [
        "Net of fees, with gross no more prominent, same periods and method.",
        "1-, 5- and 10-year periods (or since inception) ending no earlier than the latest calendar year-end, equally prominent.",
        "Include all related portfolios; never imply the SEC reviewed the numbers.",
        "Extracted performance: gross-only allowed if labeled and the total portfolio's net and gross are shown (Mar 2025 FAQ). Not for total return, IRR, MOIC or TVPI.",
      ] },
      { h: "Short-form channels", body: "Ads, social posts, LinkedIn, Google posts and texts can't carry all of that, so the checker treats any return number there as a hard stop." },
      { h: "Hypothetical performance", bullets: [
        "Model, backtested, targeted and projected returns.",
        "Needs policies tying it to the audience's financial situation, plus assumptions, risks and limits.",
        "Public websites and social feeds: almost never defensible. Nine advisers were charged in Sept 2023 and five in April 2024 for exactly this.",
        "FINRA treats target returns to retail as projections. The new 2210 projections exception (effective Feb 1, 2027) is for appropriate audiences, not the public.",
      ] },
      { h: "Calculators and illustrations", body: "Allowed only as a mathematical illustration (like compounding) with stated assumptions, not tied to a product or to real results." },
      { h: "Cherry-picking", body: "One winning stock pick, or one client's great outcome, isn't fair and balanced. Show every recommendation of the same kind over the period, or none." },
    ],
    cites: ["206(4)-1(d)", "SEC-FAQ", "2210(d)(1)", "FINRA-FAQ"],
  },
  {
    id: "finra", group: "FINRA (broker-dealers)", title: "FINRA Rule 2210 & social media",
    summary: "Content standards, principal approval, filing, BrokerCheck, likes and shares, influencers, AI content.",
    sections: [
      { h: "Categories", bullets: ["Correspondence: to 25 or fewer retail investors in 30 days.", "Retail communications: to more than 25 retail investors in 30 days.", "Institutional communications."] },
      { h: "Approval and filing", bullets: [
        "A registered principal approves each retail communication before use (2210(b)(1)(A)). Interactive posts are supervised like correspondence.",
        "New members file public-media retail communications 10 business days before first use, for their first year. Fund, variable product and similar communications are filed within 10 business days of first use.",
        "Keep records 3 years (first 2 easily accessible), with the approver's name and date.",
      ] },
      { h: "Content standards (2210(d)(1))", bullets: [
        "Fair and balanced, with a sound basis for evaluating the facts.",
        "No false, exaggerated, unwarranted, promissory or misleading statement or claim.",
        "Balanced treatment of risks and benefits.",
        "No predicting or projecting performance or implying past performance will recur (narrow exceptions).",
        "Comparisons must disclose all material differences: safety, guarantees, insurance, fluctuation, tax features.",
        "Links don't fix a communication that is misleading on its face (FAQ D.5).",
      ] },
      { h: "Required on websites", bullets: ["A readily apparent BrokerCheck link on the home page and every page with a rep's profile (2210(d)(8)).", "\"Member FINRA/SIPC\" with a link to finra.org near it.", "Never imply FINRA endorses the firm; the only allowed phrasing is \"Reviewed by FINRA\" or \"FINRA Reviewed\", if true."] },
      { h: "Social media (Notice 17-18)", bullets: [
        "Liking or sharing a client's praise adopts it: it becomes your testimonial.",
        "Unsolicited LinkedIn recommendations from third parties aren't firm communications, unless you adopt them.",
        "Influencer posts you arranged must be labeled as ads with the broker-dealer's name.",
        "Texting is allowed only if the firm can retain the texts.",
        "AI-written content is the firm's communication like any other (FAQ D.8). Chatbot output must be supervised.",
      ] },
      { h: "2026 oversight report findings", bullets: ["Influencer content not pre-approved or not retained.", "Promissory social posts and app push notifications.", "Missing risk disclosures for options, margin and crypto.", "No targeted keyword searches in surveillance.", "No review of non-English communications."] },
      { h: "Off-channel texting", body: "Over $2 billion in SEC penalties against more than 100 firms since Dec 2021 for business texts and WhatsApp messages that weren't archived. Every business text and call log must be captured." },
    ],
    cites: ["2210", "2210(d)(1)", "2210(d)(8)", "2210(e)", "17-18", "FINRA-FAQ", "FINRA-2026"],
  },
  {
    id: "titles", group: "Titles & credentials", title: "Titles, designations & regulator names",
    summary: "\"Advisor\" for broker-dealer reps, CFP® marks, \"RIA\" after a name, senior designations, \"SEC approved\".",
    sections: [
      { h: "\"Advisor\" / \"adviser\" (Reg BI)", body: "A broker-dealer, or a rep who isn't also an investment adviser representative, is presumed to violate Reg BI by using \"advisor\" or \"adviser\" in a name or title. Use \"financial professional\" or \"registered representative\"." },
      { h: "CFP® marks", bullets: ["Adjective, never a noun: \"Jane Doe, CFP®\" or \"a CFP® professional\". Never \"a CFP\" or \"our CFPs\".", "Always with ®, followed by professional, practitioner, certificant, certification, mark or exam.", "No plurals, no possessives, not in firm names, domains, emails or hashtags."] },
      { h: "\"RIA\" and registration", bullets: ["Don't put \"RIA\" or \"R.I.A.\" after a person's name; the SEC says it implies professional skill or training.", "State registration as a fact, with: \"Registration does not imply a certain level of skill or training.\"", "Never \"SEC approved\", \"licensed by the SEC\", \"FINRA certified\" (Advisers Act §208(a); FINRA 2210(e)). No regulator logos."] },
      { h: "Senior and retirement designations", body: "The NASAA model rule (adopted by about 30 states) bans designations that weren't earned, are self-conferred, imply expertise the person lacks, or come from unaccredited groups. \"Senior\", \"retirement\" and \"elder\" in a credential trigger it." },
      { h: "Insurance agents", body: "Commission-paid producers can't call themselves financial planners, investment advisors or financial consultants unless licensed for that business (NAIC exam handbook ch. 23)." },
      { h: "Social Security and Medicare", body: "Names, emblems or look-alike notices that imply government affiliation are illegal (42 U.S.C. 1320b-10). Add: \"Not affiliated with or endorsed by the Social Security Administration, CMS or any government agency.\"" },
    ],
    cites: ["RegBI", "CFP", "208", "NASAA-senior", "NAIC-23", "1320b-10"],
  },
  {
    id: "insurance", group: "Insurance & state rules", title: "Insurance, annuities & state rules",
    summary: "NAIC Model 570, \"bonus\" annuities, CD comparisons, Medicare, state-registered advisers.",
    sections: [
      { h: "Words insurance ads can't use misleadingly (NAIC 570)", body: "\"investment\", \"investment plan\", \"founder's plan\", \"charter plan\", \"deposit\", \"expansion plan\", \"profit\", \"profit sharing\", \"interest plan\", \"savings\", \"savings plan\", \"private pension plan\", \"retirement plan\"." },
      { h: "Annuities", bullets: ["Never a \"CD annuity\" or a misleading comparison with CDs or savings accounts.", "Don't overemphasize investment or tax features.", "\"Bonus\": state the amount, conditions, recapture and surrender charges.", "Guarantees depend on the insurer's claims-paying ability; say so.", "Indexed products: show caps, participation rates, surrender charges, not FDIC-insured."] },
      { h: "Medicare", body: "CMS marketing rules apply on top: no cold contact, required disclaimers, scope-of-appointment rules. Route Medicare content to compliance." },
      { h: "State-registered advisers", body: "Firms registered with a state (not the SEC) follow state law: Uniform Securities Act antifraud provisions and NASAA-based \"dishonest or unethical practices\" rules. The checker uses the SEC standard as the baseline; the firm's compliance officer adds any state-specific disclosures under Compliance → Disclosures." },
    ],
    cites: ["NAIC-570", "NAIC-23", "NASAA-senior"],
  },
  {
    id: "federal", group: "Insurance & state rules", title: "Other federal rules",
    summary: "FTC reviews, FDIC insurance claims, AI-washing, ESG, email, texting, privacy.",
    sections: [
      { h: "FTC Consumer Review Rule (16 CFR 465)", body: "Bans fake or AI-written reviews, sentiment-conditioned rewards, undisclosed insider reviews, company-run \"independent\" review sites, review suppression and fake social-media indicators. A business that puts testimonials on its own website is disseminating them, not just hosting them." },
      { h: "FDIC Part 328", body: "No misrepresenting deposit insurance or misusing the FDIC name or logo. A non-bank mentioning FDIC insurance must name the insured bank, say it isn't FDIC-insured itself, and that coverage applies only if the bank fails." },
      { h: "AI claims", body: "Delphia and Global Predictions (Mar 2024) were fined for AI claims they couldn't back up. FINRA's 2026 report asks firms to accurately describe how they use AI. Describe the specific, current use: \"We use software tools to help with [task]; our advisors make the final decisions.\"" },
      { h: "ESG", body: "Claims must match the actual mandate and screens; the April 2024 risk alert cited ESG mandates that didn't exist." },
      { h: "Email, texting and calling (verify current details with counsel)", bullets: ["CAN-SPAM: physical address and an opt-out honored within 10 business days.", "TCPA and Do-Not-Call: consent for autodialed or prerecorded marketing, the DNC list, calling hours 8 a.m. to 9 p.m. local time.", "Every business text must be archived (FINRA and SEC recordkeeping)."] },
      { h: "Privacy (Reg S-P)", body: "Never identify a client or their finances without written consent, including in review replies and case studies." },
    ],
    cites: ["FTC-465", "FDIC-328", "SEC-2024-36", "FINRA-2026", "RegSP"],
  },
  {
    id: "recruiting", group: "Recruiting agencies", title: "Job ads, candidates & hiring rules",
    summary: "For Recruiter accounts: EEO wording, pay ranges, candidate fees, job and earnings claims, AI screening, texting.",
    sections: [
      { h: "The short version", bullets: [
        "Describe the job, never the person: skills, experience and licenses, not age, sex, religion, national origin, disability or family status.",
        "Put a good-faith pay range in every post for a role in a pay-transparency state (posts made by a recruiter for a client count).",
        "Candidates never pay a fee to get a job. Hiring companies pay you.",
        "Never promise a job, interview or placement. A client's replacement guarantee is fine when it's in the fee agreement.",
        "Earnings claims (\"earn up to $250K\", \"unlimited income\") need proof of what typical people earn.",
        "If AI screens, ranks or interviews candidates, tell them, keep a human in the loop and keep the bias-audit and notice records.",
        "Texts to candidates need consent and \"Reply STOP to opt out\".",
      ] },
      { h: "Job-ad wording (federal)", body: "Title VII bars job notices that show a preference by race, color, religion, sex or national origin; the ADEA bars notices showing an age preference against people 40 and older (\"young\", \"digital native\", an age range); the ADA bars disability preferences. Citizenship can be required only where a law or government contract requires it; otherwise ask about work authorization." },
      { h: "Pay transparency", body: "As of 2026 more than a dozen states plus D.C. require pay ranges in job postings, including California, Colorado, Connecticut (from Oct 1, 2026), Hawaii, Illinois, Maine (from July 29, 2026), Maryland, Massachusetts, Minnesota, New Jersey, New York, Vermont, Virginia (from July 1, 2026) and Washington, plus cities like NYC and Jersey City. Washington's range must be a good-faith estimate from Jan 1, 2026. Remote roles open to people in those states are usually covered." },
      { h: "Criminal records", body: "Many states and cities (California's Fair Chance Act, NYC and others) bar record questions in the ad or before a conditional offer. Write \"offer contingent on a background check, as allowed by law\". For financial-advisor roles, \"must be eligible for FINRA registration\" is the precise requirement." },
      { h: "AI in hiring", bullets: ["NYC Local Law 144: a yearly independent bias audit and notice to candidates before using an automated hiring tool.", "Illinois (Jan 1, 2026): notify people when AI is used in hiring decisions; no AI that discriminates.", "California FEHA regulations (Oct 1, 2025) cover automated decision systems and require keeping records.", "Colorado's AI law was rewritten in 2026 (SB 26-189) around notice, disclosure and human review."] },
      { h: "Recruiting financial advisors", bullets: [
        "FINRA Rule 2273: when a recruited rep contacts former customers about moving assets, the hiring firm must deliver FINRA's educational communication.",
        "Transition money must be described accurately: usually forgivable loans with conditions, not bonuses.",
        "\"Bring your book\": non-solicit agreements, the Broker Protocol and privacy rules decide what can move; never promise clients will follow.",
        "Nobody advises or sells securities before they're registered (FINRA Rule 1210).",
      ] },
    ],
    cites: ["TitleVII-704b", "ADEA-623e", "ADA", "IRCA-1324b", "PayTransparency", "FairChance", "AgencyFees", "FTC-jobs", "FTC-earnings", "NYC-LL144", "IL-HB3773", "CO-AI", "TCPA", "FINRA-2273", "FINRA-1210"],
  },
  {
    id: "cases", group: "Enforcement", title: "Real cases: the exact language that got firms fined",
    summary: "What regulators actually charged, so the team knows why the checker flags it.",
    sections: [
      { h: "Cases", table: { cols: ["Case", "What they said or did", "Result"], rows: [
        ["Meridian Financial (Sept 2025)", "Website said it \"refuse[d] all conflicts of interest\"; Form ADV disclosed conflicts; website ads not kept", "$75,000"],
        ["AZ Apice, Callahan, Droms Strauss, Integrated Advisors (Sept 2024)", "\"Conflict-free\" advisory services", "Part of $1.24M sweep"],
        ["Abacus, Callahan (Sept 2024)", "Untrue statements about ratings; membership in an organization that didn't exist", "Part of $1.24M sweep"],
        ["Beta Wealth (Sept 2024)", "Award to a principal it couldn't substantiate", "Part of $1.24M sweep"],
        ["Abacus, Beta Wealth, Professional Financial, Richard Bernstein (Sept 2024)", "Ratings more than five years old, with no date or period", "Part of $1.24M sweep"],
        ["Howard Bailey (Sept 2024)", "\"Testimonials\" not from current clients; paid non-client endorsements on videos, social media, bags and flags with no disclosure", "$90,000"],
        ["Global Predictions (Mar 2024)", "\"First regulated AI financial advisor\"; \"expert AI-driven forecasts\"; false tax-loss harvesting claim", "$175,000"],
        ["Delphia (Mar 2024)", "AI that would \"predict which companies and trends are about to make it big and invest in them before everyone else\"", "$225,000"],
        ["Sept 2023 and Apr 2024 sweeps", "Hypothetical or backtested performance on public websites", "14 advisers charged"],
        ["Apr 2024 risk alert", "\"Free of all conflicts\"; a \"network of personnel\" that was one person; designations not held; ESG mandates that didn't exist; \"validated by\" institutions; awards never received; \"as seen on\" paid ads; an SEC logo on the website; disclosures in unreadable fonts", "Exam findings"],
        ["Off-channel texting (Dec 2021–Jan 2025)", "Business texts and WhatsApp messages not archived", "Over $2B, 100+ firms"],
      ] } },
    ],
    cites: ["Meridian", "SEC-2024-121", "SEC-2024-36", "RA-2024"],
  },
  {
    id: "channels", group: "By channel", title: "Channel playbook",
    summary: "What matters most in each Growth module.",
    sections: [
      { h: "By module", table: { cols: ["Module", "Must have", "Biggest risks"], rows: [
        ["Website & location pages", "Registration disclosure, Form ADV/CRS links, BrokerCheck and finra.org links for broker-dealers, archived versions", "\"Best/top [service] in [city]\", award badges without date, rater or fee, hypothetical calculators"],
        ["SEO / \"near me\" pages", "Same as the website; AI-written pages are the firm's communications", "Superlative + place strings, \"#1 rated\""],
        ["Paid ads", "Same-place disclosures (links don't count for testimonials and ratings)", "\"Guaranteed\", \"risk-free\", \"beat the market\", stars in ad copy, return numbers"],
        ["LinkedIn & social", "Pre-approval of static posts (FINRA); influencer posts labeled as ads", "Reposting or liking client praise, performance without risk disclosure"],
        ["Google Business Profile & reviews", "Neutral replies; no gating, rewards or filtering", "\"Leave us 5 stars\", gift cards for reviews, replies confirming someone is a client"],
        ["Email, texting & dialer", "CAN-SPAM, TCPA, DNC, archiving", "Promissory subject lines, unarchived texts"],
        ["Video & podcasts", "Scripts approved; live content supervised", "Ad-libbed predictions, undisclosed paid mentions"],
        ["AI Growth Advisor & chatbots", "Supervise and keep logs; Reg BI if it recommends", "Personalized recommendations, AI capability claims"],
        ["Case studies", "Written client consent, process-focused", "Only winning outcomes, before/after dollar figures"],
      ] } },
    ],
    cites: ["206(4)-1", "2210", "17-18", "FTC-465"],
  },
  {
    id: "workflow", group: "Approvals & records", title: "Approval workflow & records",
    summary: "What every approval keeps, and how long.",
    sections: [
      { h: "Kept for every piece", bullets: [
        "The full content and a fingerprint (so later edits are detectable), with version history.",
        "Channel and account; author (and whether AI drafted it).",
        "Checker results: every finding, its severity and rule.",
        "Approver name and role, approval date, first-use and removal dates.",
        "Proof on file: award certificates, rating questionnaires, performance workpapers, testimonial agreements, client consents.",
      ] },
      { h: "Hard stop", body: "Anything with a Block-level finding can't be approved; the database refuses it. Fix the text, run the check again, then submit." },
      { h: "Retention", bullets: ["RIAs: 5 years, first 2 in the office (Rule 204-2).", "Broker-dealers: at least 3 years, first 2 easily accessible, tamper-proof storage (SEA 17a-4(b), FINRA 4511)."] },
      { h: "After publishing", bullets: ["Archive comments, replies and review responses; sample them regularly.", "Export the log for the annual compliance review (Rule 206(4)-7) and to reconcile Form ADV Item 5.L."] },
    ],
    cites: ["206(4)-1", "2210"],
  },
];
