// Shared service agreement HTML builder (moved verbatim from close-prep-submit).
export const AGREEMENT_VERSION = "2026-12-08.1";

export function esc(s: string): string {
  return (s || "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}

export function fmtMoney(n: number): string {
  return `$${(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function termSection(o: { annual: boolean; hasGuarantee: boolean }): string {
  const { annual, hasGuarantee } = o;
  return `<p><strong>12.1 Term.</strong> This Agreement begins on the Effective Date (the date of Client's signature) and continues ${annual ? "for one-year terms that renew automatically on each anniversary" : "month to month"}.</p>
  <p><strong>12.2 Termination by Either Party.</strong> Either party may terminate this Agreement at any time, for any reason or no reason, including during ${hasGuarantee ? "any Guarantee Period, any free-service continuation, and " : ""}${annual ? "any annual term" : "any billing period"}, by giving the other party seven (7) days' written notice (email is sufficient).${annual ? " To stop an annual renewal, notice must be given at least seven (7) days before the anniversary date; otherwise the renewal term is owed in full." : ""} Fees already paid, and Fees accrued through the effective date of termination, remain due and earned, and Client remains responsible for the billing period in progress.</p>
  <p><strong>12.3 Termination or Suspension for Cause.</strong> Agency may suspend Services or terminate this Agreement immediately on written notice if Client (a) fails to pay any amount when due; (b) breaches ${hasGuarantee ? "the Client Cooperation Conditions, " : ""}Section 7, or Section 20 (a breach of Section 20 requires no cure period; other breaches must remain uncured seven (7) days after written notice); (c) supplies or approves content, claims, or assets that Agency reasonably believes violate law, regulation, or platform policy; (d) engages in abusive, threatening, or harassing conduct toward Agency personnel; or (e) becomes insolvent.</p>
  <p><strong>12.4 Effect of Termination; No Refunds.</strong> All Fees paid or due under this Agreement are fully earned when paid or due, in consideration of Agency's reservation of capacity, onboarding, setup, and ongoing work, and are non-refundable and non-creditable, and are not prorated for unused time, whichever party terminates and whether for cause or for convenience, except only as stated in this Section. If Agency terminates this Agreement for convenience (not for Client's breach or under Section 12.3), Agency will refund prepaid Fees allocable to the period after the effective date of termination, pro rata by day and excluding any Setup Fee or Initial Fee, within thirty (30) days, and that refund is Client's sole remedy for that termination. This Section is not a penalty; it reflects the parties' agreed allocation of the value of the services reserved and performed. Client Data is handled under Section 8.5.${hasGuarantee ? " Any free-service continuation under Section 3 ends upon termination." : ""} Sections 2, ${hasGuarantee ? "3.3, " : ""}8, 10, 12.4, 15, and 17-31 survive termination.</p>`;
}

function finePrint(hasGuarantee: boolean): string {
  return `<p class="fine">By signing the accompanying envelope, Client acknowledges receipt of this Agreement, agrees to be bound by its terms, and confirms that: all Fees are non-refundable, except the pro-rata refund of prepaid Fees stated in Section 12.4 if Agency terminates for convenience; either party may terminate on seven (7) days' written notice; no result is guaranteed or warranted${hasGuarantee ? ", and Client's sole and exclusive remedy for underperformance is the continued-service mechanism in Section 3" : ""}; and disputes are resolved by individual binding arbitration under Section 21.</p>`;
}

function NEW_SECTIONS(venue: string, govState: string, notice: string, commission: boolean): string {
  return `<h2>17. Disclaimer of Warranties; Nature of Any Guarantee</h2>
  <p><strong>17.1</strong> THE SERVICES, THE COMMAND CENTER SOFTWARE, AND ALL DELIVERABLES ARE PROVIDED "AS IS" AND "AS AVAILABLE." TO THE MAXIMUM EXTENT PERMITTED BY LAW, AGENCY DISCLAIMS ALL WARRANTIES, EXPRESS, IMPLIED, OR STATUTORY, INCLUDING ANY IMPLIED WARRANTY OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, NON-INFRINGEMENT, OR ACCURACY, ANY WARRANTY OF UNINTERRUPTED OR ERROR-FREE OPERATION, AND ANY WARRANTY ARISING FROM COURSE OF DEALING OR USAGE OF TRADE.</p>
  <p><strong>17.2 No Warranty of Results.</strong> AGENCY DOES NOT WARRANT OR GUARANTEE ANY RESULT, INCLUDING LEADS, APPOINTMENTS, CLIENTS, ASSETS UNDER MANAGEMENT, REVENUE, RETURN ON AD SPEND, SEARCH OR AI-ASSISTANT VISIBILITY, OR PLATFORM APPROVAL OF ANY ACCOUNT OR ADVERTISEMENT.</p>
  <p><strong>17.3 Nature of Any "Guarantee."</strong> Any "guarantee," "Performance Guarantee," or similar term used in this Agreement or in any proposal, sales call, email, presentation, website, or marketing material is a limited commitment to continue providing services as described in Section 3 (where included in Client's package) and nothing more. It is not a warranty, a promise of any outcome, an insurance or surety undertaking, or a promise of a refund, and it creates no liability beyond the continued-service remedy stated in Section 3. Where Client's package has no Section 3 guarantee, no guarantee of any kind applies.</p>
  <p><strong>17.4 Third Parties.</strong> Agency does not control, and is not responsible for, the acts, policies, algorithms, pricing, outages, or decisions of third-party platforms and providers (including advertising, search, social, AI-assistant, email, telephony, payment, hosting, and CRM providers), or for any suspension of an account, rejection of an advertisement, or change in ranking or visibility.</p>

  <h2>18. No Reliance; Authority of Personnel</h2>
  <p>Client acknowledges that in entering into this Agreement it has not relied on any statement, promise, projection, estimate, example, case study, or representation, written or oral, that is not expressly set out in this Agreement, including any statement made by a sales or business development representative of Agency. No employee, contractor, or representative of Agency has authority to make any promise, guarantee, or commitment that is not in this Agreement, or to modify it, except in a writing signed by an owner or officer of Agency. This Section does not limit liability for fraud as stated in Section 10.4.</p>

  <h2>19. Client Indemnification</h2>
  <p>Client will defend, indemnify, and hold harmless Agency and its owners, officers, employees, and contractors from and against any third-party claim, demand, regulatory inquiry, investigation, or proceeding, and all resulting losses, damages, fines, penalties, settlements, and costs (including reasonable attorneys' fees), arising out of or related to: (a) content, claims, disclosures, testimonials, performance data, images, data, or other materials supplied or approved by Client; (b) Client's actual or alleged violation of any law, regulation, or self-regulatory rule, including the Investment Advisers Act and Rule 206(4)-1, FINRA rules, state securities laws, the Telephone Consumer Protection Act, CAN-SPAM, and privacy and data-protection laws; (c) any lack of consent or authority to contact or use the data of any person whom Client provides or approves for outreach; (d) Client's products, services, advice, or relationships with its own clients or investors; or (e) Client's breach of this Agreement. Agency will give Client prompt notice of the claim. Client controls the defense with counsel reasonably acceptable to Agency, and will not settle any claim in a way that imposes liability or an admission on Agency without Agency's written consent. Nothing in this Section requires indemnification to the extent prohibited by law or public policy, including for a party's own fraud or willful misconduct; where indemnification for liability under the securities laws is unenforceable, the parties will contribute in proportion to their relative fault.</p>

  <h2>20. Payment Disputes and Chargebacks</h2>
  <p><strong>20.1</strong> Client authorizes the Fees and confirms that the payment method it provides is its own or that it is authorized to use it.</p>
  <p><strong>20.2</strong> If Client believes any charge is in error, Client will contact Agency in writing and give Agency fifteen (15) days to respond before initiating any dispute, chargeback, reversal, or payment recall with a bank, card issuer, or payment processor.</p>
  <p><strong>20.3</strong> Because Fees are earned when paid and are non-refundable under Sections 3, 4, and 12.4, a chargeback, reversal, or payment recall of Fees validly charged under this Agreement is a material breach. Client agrees that Agency may submit this Agreement, the signature record (including signer name, email, IP address, user agent, and timestamp), delivery and service records, and communications to the processor, bank, or issuer as evidence.</p>
  <p><strong>20.4</strong> Client will pay Agency on demand the amount of any reversed charge, plus all chargeback fees, processor penalties, and collection costs incurred by Agency (including reasonable attorneys' fees), and Agency may suspend all Services until paid.</p>
  <p><strong>20.5</strong> Past-due amounts accrue interest at 1.5% per month or the maximum rate permitted by law, whichever is lower.</p>

  <h2>21. Dispute Resolution; Binding Arbitration</h2>
  <p><strong>21.1 Informal Resolution.</strong> Before starting any arbitration or court action, the party raising a dispute will send written notice describing it, and the parties will try in good faith to resolve it for thirty (30) days.</p>
  <p><strong>21.2 Binding Arbitration.</strong> Except as stated in Section 21.4, any dispute arising out of or relating to this Agreement or the Services will be resolved by final and binding arbitration administered by the American Arbitration Association under its Commercial Arbitration Rules, before one arbitrator, seated in ${venue}, ${govState} (or by video conference if the arbitrator permits). Each party will pay arbitration fees invoiced to it within forty-five (45) days after the due date. Judgment on the award may be entered in any court of competent jurisdiction.</p>
  <p><strong>21.3 Individual Claims Only.</strong> Disputes may be brought only in the parties' individual capacities and not as a plaintiff or class member in any class, collective, consolidated, or representative proceeding. The arbitrator may not consolidate claims or award class-wide relief.</p>
  <p><strong>21.4 Exceptions.</strong> Either party may (a) seek temporary or injunctive relief in court to protect confidential information or intellectual property, and (b) bring an individual claim in small claims court.</p>
  <p><strong>21.5 Fees.</strong> The prevailing party in any arbitration or court proceeding relating to this Agreement is entitled to recover its reasonable attorneys' fees and costs.</p>
  <p><strong>21.6 Jury Waiver.</strong> To the extent permitted by law, each party waives any right to a jury trial. Client acknowledges that it is giving up the right to a court or jury trial for disputes covered by this Section.</p>
  <p><strong>21.7 Judicial Reference Fallback.</strong> If Section 21.2 is held unenforceable as to any dispute, that dispute will be heard by a general referee (a retired judge) appointed under California Code of Civil Procedure sections 638 through 645.1, whose decision will be entered as a judgment.</p>

  <h2>22. Third-Party Tools, AI-Assisted Content, and Relationship of the Parties</h2>
  <p><strong>22.1</strong> Agency may use subcontractors, third-party software, and artificial-intelligence tools to perform the Services.</p>
  <p><strong>22.2</strong> Content drafted with AI assistance may contain errors or omissions. Client's approval under Section 7 constitutes Client's review and adoption of that content, and Client is solely responsible for its accuracy, legality, and regulatory compliance once approved. Agency does not provide compliance review.</p>
  <p><strong>22.3</strong> Agency is an independent contractor. Nothing in this Agreement creates a partnership, joint venture, agency, fiduciary, or employment relationship. There are no third-party beneficiaries.</p>
  <p><strong>22.4</strong> Agency may provide similar services to other clients, including Client's competitors, subject only to any exclusivity expressly stated in Section 4.</p>
  <p><strong>22.5</strong> Agency may suspend or decline to run any campaign, content, or outreach that it reasonably believes is unlawful, non-compliant, or likely to violate platform policy, without liability.</p>

  <h2>23. Notices; Electronic Signature and Delivery</h2>
  <p><strong>23.1</strong> Notices may be given by email to the addresses most recently provided by each party (for Agency: ${notice}; for Client: the signer's email on the signature record) and are effective when sent unless the sender receives a delivery-failure message. Each party will notify the other of any change of address.</p>
  <p><strong>23.2</strong> Client consents to conduct this transaction and to receive all notices, disclosures, invoices, and records electronically. Electronic signatures and records have the same effect as paper under the federal ESIGN Act and the Uniform Electronic Transactions Act. Client's typed or drawn signature, together with the signature record described in Section 20.3, is Client's binding signature. This Agreement may be signed in counterparts.</p>

  <h2>24. Client Representations</h2>
  <p>Client represents and warrants that (a) the person signing is authorized to bind Client; (b) Client is a business entering this Agreement solely for business purposes and not for personal, family, or household purposes; (c) Client holds all licenses, registrations, and rights necessary to operate its business, to use the materials and data it provides, and to receive the Services; and (d) all information Client gives Agency is accurate and complete.</p>

  <h2>25. Regulatory Status and Role of Agency</h2>
  <p><strong>25.1</strong> Agency is a marketing, technology, and scheduling vendor. Agency is not registered as, and does not hold itself out as, a broker-dealer, investment adviser, investment adviser representative, municipal advisor, funding portal, or placement agent, and nothing in this Agreement authorizes any activity that requires such registration. "Securities Laws" means the Securities Act of 1933, the Securities Exchange Act of 1934, the Investment Advisers Act of 1940, the Investment Company Act of 1940, the rules under each, FINRA rules, and state securities laws. "Regulator" means the SEC, FINRA, any state securities administrator, or any other authority with jurisdiction over Client.</p>
  <p><strong>25.2</strong> Content and outreach performed for Client are Client's communications, made as Client's agent using only Approved Materials (Section 27), and Client adopts them as its own advertisements, including under Rule 206(4)-1 and, where applicable, FINRA Rule 2210. Agency's outreach role is limited to delivering Approved Materials, confirming interest in a meeting, collecting the objective scheduling information specified in Approved Materials, and booking the meeting.</p>
  <p><strong>25.3</strong> Agency does not provide investment, legal, tax, regulatory, or compliance advice. Agency's templates, AI-assisted drafts, scripts, and prohibited-claims lists are not compliance review or advice. Client relies solely on its own compliance personnel and counsel.</p>

  <h2>26. Prohibited Activities; Compensation Limits</h2>
  <p><strong>26.1</strong> Agency will not, and will ensure its personnel do not: (a) offer, sell, or solicit any security, including any private fund interest; (b) discuss performance of any kind, specific securities, strategies, fees (other than verbatim Approved Materials), or the merits or risks of any investment or service; (c) discuss fund or offering terms; (d) handle funds, securities, subscription documents, account applications, or investor questionnaires; (e) recommend, advise, or compare Client to other advisers; (f) identify, contact, qualify, or introduce prospective investors for any private fund or securities offering; (g) contact any government entity (as defined in Rule 206(4)-5) or any of its officials to obtain advisory business; (h) participate in any negotiation; (i) use any testimonial, endorsement, rating, award, or "best" or "top" claim, or describe any person as a "fiduciary," "conflict-free," "guaranteed," or "SEC-approved," unless it appears verbatim in Approved Materials; or (j) deviate from Approved Materials. Agency may remove any person who violates this Section from Client's account.</p>
  <p><strong>26.2 AI Content.</strong> Agency will not use AI tools to create testimonials, reviews, endorsements, client stories, or personas; to create likenesses or voices of real persons without their written consent and Client's approval; to conduct AI-voiced or autonomous-agent outreach without Client's written approval and any consent required by law; or to generate performance figures, predictions, or investment content. Client's nonpublic personal information will not be entered into AI tools that train on inputs or lack confidentiality and data-protection terms.</p>
  <p><strong>26.3 Compensation Limits.</strong> No Fee, bonus, credit, refund, equity, or other consideration payable to Agency is, or will be, measured by or contingent on any securities transaction, any capital commitment, subscription, or amount raised from investors in any fund or offering, or Client's assets under management.<!--COMM--> Any Commission is measured solely by the Attributable Revenue defined in Section 1 and charged under Section 4, applies only to Client's advisory relationships, and never to any private fund, securities offering, or capital raised.<!--/COMM--></p>

  <h2>27. Client Compliance Approval; Approved Materials</h2>
  <p><strong>27.1</strong> Client will designate its chief compliance officer or a written delegate as its compliance approver. No script, template, advertisement, post, landing page, email sequence, chatbot flow, or AI prompt will be used until the approver approves it in the Command Center or in writing; the approval records the approver, timestamp, version, and scope ("Approved Materials"). Approvals expire twelve (12) months after they are given or on any material change. Client may withdraw approval at any time, and Agency will stop using withdrawn material within one (1) business day.</p>
  <p><strong>27.2</strong> Client is solely responsible for the compliance of Approved Materials with the Securities Laws, including substantiation, disclosures, consistency with its Form ADV, filings, and any principal approvals. Approval is Client's adoption of the content. Agency will keep audit logs of approvals, dissemination, and edits, and will provide them on request.</p>
  <p><strong>27.3</strong> Where Agency's work includes live outreach, Client will review recordings, transcripts, and monthly reports provided by Agency as part of Client's own oversight.</p>

  <h2>28. Marketing Rule; Promoter Terms</h2>
  <p><strong>28.1</strong> To the extent Agency is compensated for soliciting or referring prospective clients and its outreach is a compensated endorsement under Rule 206(4)-1, this Section is the written agreement required by that rule, describing the scope of Agency's activities (Section 25.2) and its compensation (Sections 3 and 4).</p>
  <p><strong>28.2</strong> At the start of every live call, and within every written outreach, Agency will deliver Client's approved disclosure, clearly and prominently, in the same medium as the outreach: that Agency is an independent marketing firm and not a client of Client, that Client pays Agency, and the material terms of that payment. Client will supply or approve the disclosure text. A hyperlink alone does not satisfy this requirement.</p>
  <p><strong>28.3</strong> Agency represents that neither it, its owners, its managers, nor any personnel performing outreach for Client is an "ineligible person" under Rule 206(4)-1(e)(9), is subject to a disqualifying event under Rule 506(d), or is subject to a statutory disqualification, and will notify Client within two (2) business days if that changes. Client represents that it is not subject to any Regulator order that would make Agency's performance unlawful and has disclosed to Agency any pending marketing-related Regulator proceeding. Either party may suspend immediately, and terminate on ten (10) days' written notice, if the other's representation becomes untrue.</p>
  <p><strong>28.4</strong> Client is responsible for determining any registration requirement applicable to outreach personnel under state law, for its Form ADV disclosures, and for the oversight that the Marketing Rule requires. Agency will not conduct outreach in any state that Client identifies as excluded.</p>

  <h2>29. Records; Regulator Cooperation</h2>
  <p><strong>29.1</strong> All outreach, Approved Materials, dissemination logs, call recordings, transcripts, texts, emails, messages, AI prompts and outputs, approvals, and meeting records created on Client's behalf ("Client Regulatory Records") are Client's records. Agency will journal them to Client's designated archive at least daily, or make them available for export in a format Client reasonably specifies. Agency will use only Agency-controlled, archived systems for outreach and will report any off-channel communication to Client within two (2) business days.</p>
  <p><strong>29.2</strong> Notwithstanding any Agency deletion practice, Agency will keep Client Regulatory Records for the longer of six (6) years or until Client confirms in writing that they are in its archive, and will suspend deletion of relevant records on notice of a legal hold or learning of a Regulator inquiry or litigation.</p>
  <p><strong>29.3</strong> Agency will reasonably cooperate with Regulator examinations and inquiries directed to Client and will produce Client Regulatory Records within five (5) business days or any shorter period a Regulator requires. Each party will notify the other within three (3) business days of any Regulator inquiry or subpoena concerning the Services, unless the law or the Regulator prohibits notice. Costs caused by a party's breach are that party's. Nothing in this Agreement restricts any person from communicating with, or reporting a possible violation to, any Regulator, or from receiving a whistleblower award, without notice to anyone.</p>

  <h2>30. FINRA-Affiliated Persons; Private Funds; Client Status</h2>
  <p><strong>30.1 FINRA.</strong> "FINRA-Affiliated Person" means Client or any Client personnel who is a FINRA member, an associated person of a member, or a dual registrant. Client will disclose any such status before outreach begins and report any change within five (5) business days. For a FINRA-Affiliated Person, outreach may proceed only if: (a) the member's registered principal approves all Approved Materials in writing and Client makes any required filings; (b) the member confirms in writing that Agency's compensation complies with FINRA Rule 2040; (c) the outreach concerns advisory services only and no brokerage product or security; and (d) records are delivered to the member's archive. Otherwise Agency will suspend outreach for that person within two (2) business days, and either party may terminate the affected Services on notice without penalty (Section 12.4 applies).</p>
  <p><strong>30.2 Private Funds Excluded.</strong> Agency provides the Services only to investment advisers and financial advisory firms. Client represents that it is not a venture capital, private equity, or hedge fund, or the sponsor, general partner, or manager of one, and will not use the Services to offer, market, or solicit investors for any private fund or other securities offering. Agency may suspend the Services immediately if Client breaches this Section, and Section 12.4 applies.</p>
  <p><strong>30.3 Client Status.</strong> Client will state in the Command Center onboarding, and update within five (5) business days of any change, its registration type and states, CRD or SEC numbers, any FINRA affiliation or dual registration, any government-entity business, and any states in which outreach should not occur. A change in FINRA affiliation, private fund or offering activity, or government-entity business automatically suspends affected outreach until the applicable provisions of this Section are satisfied.</p>

  <h2>31. Regulatory Suspension; Change in Law</h2>
  <p><strong>31.1</strong> Agency may suspend any Service immediately, without liability, if it reasonably believes the Service may violate the Securities Laws, may require registration, or is the subject of a Regulator inquiry, and will give notice within one (1) business day.</p>
  <p><strong>31.2</strong> If a change in law, Regulator guidance, or enforcement position materially affects the Services or their compensation structure, the parties will negotiate in good faith for thirty (30) days. If they do not agree, either party may terminate the affected Services on fifteen (15) days' written notice, and Section 12.4 applies.</p>`.replace(commission ? /<!--\/?COMM-->/g : /<!--COMM-->[\s\S]*?<!--\/COMM-->/g, "");
}

export function buildServiceAgreementHtml(args: {
  businessName: string;
  priceLine: string;
  initialFee: number;
  recurringFee: number | null;
  pricingModel: "retainer" | "commission";
  commissionRate: number | null;
  commissionRateOngoing: number | null;
  retainerKpi?: string | null;
  closingNotes: string | null;
  agencyLegalName: string;
  agencyEntityType: string;
  governingState: string;
  venueCounty: string;
  dataRetentionDays: number;
  noticeEmail?: string | null;
}): string {
  const {
    businessName, priceLine, initialFee, recurringFee, pricingModel, commissionRate, commissionRateOngoing, retainerKpi, closingNotes,
    agencyLegalName, agencyEntityType, governingState, venueCounty, dataRetentionDays, noticeEmail,
  } = args;
  const bn = esc(businessName);
  const agency = esc(agencyLegalName) + (/newlight/i.test(agencyLegalName) ? "" : ", doing business as NewLight Marketing");
  const notice = esc(noticeEmail || "team@newlightgen.com");
  const entityType = esc(agencyEntityType);
  const govState = esc(governingState);
  const venue = esc(venueCounty);
  const initFmt = fmtMoney(initialFee);
  const isCommissionDeal = pricingModel === "commission";
  const retainerBlock = `<p>Beginning upon Recoupment or ninety (90) days after the Initial Fee payment, whichever is earlier, subject to Section 3, Client will pay Agency a recurring retainer of <strong>${fmtMoney(recurringFee ?? 0)} per month</strong> (the "Recurring Fee"), invoiced in advance, due on the same calendar day each month. The Recurring Fee is a fixed dollar amount and does not vary with Client's revenue, assets under management, number of clients, or investment performance.${retainerKpi ? ` This retainer is evaluated against the following performance target: ${esc(retainerKpi)}.` : ""}</p>`;
  const commissionBlock = `<p>Beginning upon execution of this Agreement, Agency will invoice Client monthly in arrears an amount equal to a percentage of Attributable Revenue recognized by Client during that month (the "Commission"), as determined from the System of Record. For the first twelve (12) months following the Effective Date, the Commission rate is <strong>${commissionRate ?? 0}%</strong>. Beginning with the thirteenth (13th) month following the Effective Date and continuing thereafter, the Commission rate is <strong>${commissionRateOngoing ?? 0}%</strong>. This is a results-based compensation arrangement: the Commission is calculated solely on Attributable Revenue that Agency's own Services are shown to have generated for Client, as defined in Section 1, and is expressly NOT calculated on Client's overall advisory fee revenue, assets under management, or any revenue not attributable to the Services. If Attributable Revenue in a given month is zero, no Commission is due for that month.${retainerKpi ? ` This arrangement is evaluated against the following performance target: ${esc(retainerKpi)}.` : ""}</p>`;
  const recurringBlock = isCommissionDeal ? commissionBlock : retainerBlock;
  const sectionFourHeading = isCommissionDeal ? "4. Commission" : "4. Recurring Fee";
  const compensationDisclosure = isCommissionDeal
    ? `The compensation to be disclosed under this arrangement is the Initial Fee described in Section 3, and the Commission described in Section 4, which is calculated as a percentage of Attributable Revenue that Agency's own Services generate for Client. Because this compensation is results-based, Client acknowledges this creates a conflict of interest requiring specific disclosure to prospective clients under Rule 206(4)-1(b)(1)(iii), given Agency's financial incentive tied to the volume and value of business referred.`
    : `The compensation to be disclosed under this arrangement is the Fees described in Sections 3 and 4.`;
  const notesBlock = closingNotes
    ? `<div class="notes"><h3>Deal-Specific Notes</h3><p>${esc(closingNotes).replace(/\n/g,"<br>")}</p></div>`
    : "";

  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Service Agreement — ${bn}</title>
<style>
  body { font-family: Georgia, 'Times New Roman', serif; color:#1a1a1a; background:#ffffff; margin:0; padding:0; line-height:1.6; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 32px 40px 64px; }
  
  h1 { font-size: 26px; margin: 0 0 4px; letter-spacing:0.3px; }
  .subtitle { font-size: 13px; color:#555; margin: 0 0 24px; font-family:Arial,sans-serif; }
  h2 { font-size: 17px; margin: 28px 0 8px; border-bottom:1px solid #e5e7eb; padding-bottom:6px; color:#111; }
  h3 { font-size: 14px; margin: 18px 0 6px; color:#111; font-family:Arial,sans-serif; }
  p, li { font-size: 14px; }
  ul, ol { padding-left: 22px; }
  dl { margin: 8px 0; }
  dt { font-size: 14px; font-weight: 700; margin-top: 10px; }
  dd { font-size: 14px; margin: 2px 0 0 18px; }
  .terms { background:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; padding:16px 20px; margin: 16px 0 8px; font-family:Arial,sans-serif; font-size:14px; }
  .terms strong { color:#111; }
  .notes { background:#f0f9ff; border:1px solid #bae6fd; border-radius:8px; padding:14px 18px; margin: 16px 0; font-family:Arial,sans-serif; font-size:13px; }
  .fine { font-size: 12px; color:#6b7280; font-family:Arial,sans-serif; margin-top: 32px; }
</style></head><body><div class="wrap">
  <h1>Master Services Agreement</h1>
  <p class="fine" style="margin:0 0 6px">Agreement version ${AGREEMENT_VERSION}</p>
  <p class="subtitle">Between ${agency} ("Agency"), ${entityType}, and ${bn} ("Client")</p>

  <div class="terms">
    <strong>Commercial Terms:</strong> ${esc(priceLine)}<br>
    <strong>Initial Fee at signing:</strong> ${initFmt}
  </div>

  ${notesBlock}

  <h2>1. Definitions</h2>
  <dl>
    <dt>"Attributable Revenue"</dt>
    <dd>means gross revenue recognized by Client from a new client account first sourced through the Services, as recorded in the System of Record, applying last-touch attribution, over the Guarantee Period. Attributable Revenue excludes (a) revenue from pre-existing relationships, (b) revenue Client would have generated anyway absent the Services, and (c) refunded, charged-back, or cancelled amounts.</dd>
    <dt>"Guarantee Period"</dt>
    <dd>means the period of ninety (90) days from the date the Initial Fee is received by Agency.</dd>
    <dt>"Recoupment"</dt>
    <dd>means cumulative Attributable Revenue greater than or equal to the Initial Fee.</dd>
    <dt>"Fees"</dt>
    <dd>means, as applicable to the selected package, the Initial Fee or Setup Fee, the Annual Fee, the Monthly Fee or Recurring Fee, and any Commission.</dd>
    <dt>"Recurring Fee"</dt>
    <dd>means the fixed monthly fee stated in Section 4 (called the "Monthly Fee" in some packages). The Recurring Fee is expressly <strong>not</strong> calculated as a percentage of Client's revenue, assets under management, or investment performance.</dd>
    <dt>"KPI Target"</dt>
    <dd>means the internal accountability benchmark described in Section 4, if stated. The KPI Target is a performance benchmark only and is not a fee formula.</dd>
    <dt>"System of Record"</dt>
    <dd>means Client's designated CRM instance and/or ad-platform reporting, as maintained and made accessible by Client.</dd>
  </dl>

  <h2>2. No Guarantee of Specific Results</h2>
  <p>Client acknowledges that Agency cannot and does not guarantee any specific number of leads, new clients, assets under management, revenue, or investment performance. Results depend on factors outside Agency's control, including market conditions, competition, Client's product and pricing, seasonality, and third-party platform behavior. This Agreement is a commitment of Agency's efforts and service duration, not a promise of any particular outcome. Nothing in this Agreement or in any Service constitutes advice regarding, or any claim about, the investment returns or performance of Client's own advisory services or Client's clients' accounts. Agency makes no promise or representation, and Client has not relied on any promise or representation, regarding rankings, search or AI-assistant visibility or citations, impressions, traffic, lead volume, appointment volume, close rates, conversion rates, return on ad spend, or any other metric or outcome. Any figure, forecast, estimate, or example shown in a proposal, call, email, dashboard, pipeline or revenue tool, case study, or marketing material (including any estimated annual value or revenue per deal) is illustrative only and is not a prediction or promise.</p>

  <h2>3. Performance Guarantee</h2>
  <p><strong>3.1 Initial Fee.</strong> Client will pay Agency the Initial Fee stated above upon execution of this Agreement. The Initial Fee is non-refundable and is fully earned upon receipt. The mechanism in this Section 3 is a "Performance Guarantee" of continued service, and is not a money-back guarantee, satisfaction guarantee, or free-trial offer within the meaning of 16 CFR 239.3; the Initial Fee is not refundable under any circumstance in this Agreement.</p>
  <p><strong>3.2 Recoupment.</strong> If, at the end of the Guarantee Period, Attributable Revenue is less than the Initial Fee, Agency will continue to provide services at no additional charge until Recoupment occurs or until one hundred fifty (150) days total from receipt of the Initial Fee (the ninety (90) day Guarantee Period plus a sixty (60) day extension), whichever occurs first, subject to the Client Cooperation Conditions in Section 3.4. After that combined period, either party may terminate this Agreement with no further obligation to the other, and Agency will owe no further service and no payment.</p>
  <p><strong>3.3 SOLE AND EXCLUSIVE REMEDY; NO REFUND.</strong> The continued-service remedy in Section 3.2 is Client's <strong>SOLE AND EXCLUSIVE REMEDY</strong> for any failure to achieve Attributable Revenue equal to or greater than the Initial Fee. Under no circumstance — including where Agency ultimately generates Attributable Revenue in excess of the Initial Fee — will Client be entitled to any cash refund, credit, rebate, or bonus payment of any kind. The Initial Fee is fully earned upon receipt. The continued-service remedy ends immediately upon any termination of this Agreement by either party for any reason, and no refund, credit, or other compensation is owed in place of it.</p>
  <p><strong>3.4 Client Cooperation Conditions.</strong> Client's rights under Sections 3.2–3.3 are conditioned on Client, throughout the Guarantee Period and any extension:</p>
  <ul>
    <li>maintaining active, uninterrupted access for Agency to all analytics, CRM, ad accounts, and reporting systems used as the System of Record;</li>
    <li>maintaining agreed paid-media spend at or above the minimum specified at kickoff;</li>
    <li>responding to Agency approval requests and creative reviews within three (3) business days;</li>
    <li>not materially altering pricing, offer, landing pages, website, or intake process without prior consultation with Agency; and</li>
    <li>promptly notifying Agency of any operational, inventory, staffing, or fulfillment issue that affects conversion.</li>
  </ul>
  <p>Repeated or material breach of these conditions terminates the guarantee remedy.</p>
  <p><strong>3.5 Client-Caused Exclusions.</strong> Without limiting the foregoing, the guarantee remedy in Sections 3.2–3.3 is tolled for the duration of, and voided by material or repeated occurrence of, any of the following:</p>
  <ul>
    <li>(a) Client changes to pricing, product, offer, website, or landing pages that materially reduce conversion, made without prior consultation with Agency;</li>
    <li>(b) Client's failure to follow up on leads delivered by Agency within a commercially reasonable time;</li>
    <li>(c) Client reducing paid-media spend below the agreed minimum specified at kickoff;</li>
    <li>(d) Client rejecting Agency's material recommendations without offering a reasonable alternative;</li>
    <li>(e) Client's own legal, licensing, regulatory, or compliance issues that prevent Agency from executing agreed campaigns; and</li>
    <li>(f) Client-supplied assets, claims, testimonials, or representations that violate platform policy or applicable law.</li>
  </ul>
  <p><strong>3.6 Tolling.</strong> If tracking, analytics, or ad-account access is revoked, suspended, or degraded, the Guarantee Period is automatically tolled (paused) until access is restored.</p>

  <h2>${sectionFourHeading}</h2>
  ${recurringBlock}
  <p>Invoices are due upon receipt. Amounts more than ten (10) days past due accrue interest at 1.5% per month or the maximum rate permitted by law, whichever is lower. Agency may suspend services for any invoice more than fifteen (15) days past due.</p>

  <h2>5. Promoter Status and Marketing Rule Compliance</h2>
  <p><strong>5.1 Promoter Acknowledgment.</strong> Client acknowledges that Agency may act as a "promoter" of Client within the meaning of Rule 206(4)-1(e)(5) under the Investment Advisers Act of 1940, and that outreach performed under this Agreement may constitute an "endorsement" and an "Advertisement" under Rule 206(4)-1.</p>
  <p><strong>5.2 Client Responsibilities.</strong> Client is solely responsible for: (a) ensuring that all Advertisements comply with Rule 206(4)-1; (b) making all required disclosures at the time of dissemination, including that Agency is not a client of Client, that Agency is compensated, and a brief statement of any material conflicts of interest; (c) making all required Form ADV disclosures of the promoter arrangement; and (d) confirming that Agency is not an "ineligible person" under Rule 206(4)-1.</p>
  <p><strong>5.3 Agency Cooperation.</strong> Agency will cooperate by providing information reasonably needed for Client's disclosures, will not disseminate content that Client has not approved under Section 7, represents that it is not subject to a disqualifying event described in Rule 206(4)-1(e)(1)(i)–(ii), and will promptly notify Client if that representation changes.</p>
  <p><strong>5.4 Compensation Disclosure.</strong> ${compensationDisclosure}</p>

  <h2>6. FINRA Communications Rider</h2>
  <p>If Client, or any registered representative for whom Agency performs Services, is a member of, or an associated person of a member of, FINRA, Section 30.1 applies. In addition, content prepared on behalf of an individual registered representative will disclose that it was prepared by or on behalf of the representative, consistent with FINRA Regulatory Notice 08-27, unless the representative reviewed and adopted it as their own, and Client's member firm remains solely responsible for supervision, recordkeeping, and FINRA filing obligations.</p>

  <h2>7. Client Cooperation and Content Approval</h2>
  <p><strong>7.1 Prior Approval.</strong> No outreach, script, or advertisement will be disseminated on Client's behalf or in Client's name until Client's designated compliance approver has approved it as provided in Section 27, and Agency will not materially deviate from approved content without new approval.</p>
  <p><strong>7.2 Access and Contacts.</strong> Client will provide the access and cooperation described in Section 3.4 and will designate a compliance contact and a business contact.</p>
  <p><strong>7.3 Excused Delay.</strong> Agency is not in breach to the extent performance is delayed by Client's failure to provide access, approvals, or cooperation under this Section.</p>

  <h2>8. Client Data, Confidentiality, and Security</h2>
  <p><strong>8.1 Client Data Ownership.</strong> As between the parties, Client owns all Client-provided data, customer lists, brand assets, and campaign performance data generated on Client's accounts ("Client Data").</p>
  <p><strong>8.2 Safeguards.</strong> Agency will maintain reasonable administrative, technical, and physical safeguards designed to protect Client Data against unauthorized access, use, or disclosure.</p>
  <p><strong>8.3 Breach Notification.</strong> Agency will notify Client as soon as possible and in any event no later than seventy-two (72) hours after Agency becomes aware of any actual unauthorized access to or acquisition of Client Data, and will reasonably cooperate with Client's own notification obligations, including under Regulation S-P (17 CFR 248.30).</p>
  <p><strong>8.4 Data Minimization.</strong> Agency retains Client Data only as long as reasonably necessary to perform the Services and satisfy the purposes described in this Agreement, and not indefinitely.</p>
  <p><strong>8.5 Export, Retention, and Destruction on Termination.</strong> Within thirty (30) days after termination, Agency will deliver to Client a complete export of Client Data and Client Regulatory Records (as defined in Section 29). Client Regulatory Records are kept and handled as stated in Section 29.2 (including the six-year retention period, which controls over this Section). Agency will delete all other Client Data sixty (60) days after delivery of the export, except (a) data that Client notifies Agency in writing it is required to retain for regulatory or litigation-hold purposes, which Agency will retain for up to six (6) years at its then-current storage rates or transfer to Client's designated archive, and (b) copies required to be retained by law or Agency's own bona fide recordkeeping requirements and routine backup archives, which are deleted in the ordinary course, remain confidential, and are not otherwise accessed. Except as stated in this Section, Agency will not retain Client Data for any other purpose more than ${dataRetentionDays} days after termination. Agency will provide written certification of destruction on request. Client remains solely responsible for its own recordkeeping obligations.</p>
  <p><strong>8.6 Confidentiality.</strong> Each party will hold the other party's non-public business, financial, technical, customer, and marketing information ("Confidential Information") in confidence and use it only to perform this Agreement, with the same degree of care it uses for its own confidential information (and no less than reasonable care). Confidential Information excludes information that is or becomes public through no fault of the receiving party, was already known to the receiving party without a duty of confidentiality, or is independently developed. This obligation survives for two (2) years after termination.</p>
  <p><strong>8.7 Regulatory Examination Records.</strong> Agency will provide Client copies of records reasonably needed for a regulatory examination on request.</p>

  <h2>9. Intellectual Property</h2>
  <p>Client grants Agency a limited, non-exclusive license to use Client's name, trademarks, and brand materials solely to perform the Services. Deliverables created by Agency for Client and paid for in full are owned by Client upon payment. Agency retains all right, title, and interest in its own pre-existing tools, methodologies, templates, and know-how.</p>

  <h2>10. Limitation of Liability</h2>
  <p><strong>10.1 Cap.</strong> Except as provided in Sections 10.2 and 10.4, the total aggregate liability of Agency and its owners, employees, and contractors arising out of or related to this Agreement, whether in contract, tort, or otherwise, will not exceed the total Fees actually paid by Client to Agency in the three (3) months immediately preceding the event giving rise to the claim. Nothing in this Section limits Client's obligation to pay Fees.</p>
  <p><strong>10.2 Guarantee Remedy Excluded.</strong> The recoupment remedy in Section 3.2 is governed exclusively by Sections 3.1–3.6 and is not subject to the cap in Section 10.1, nor does it entitle Client to any monetary damages beyond continued free service as expressly stated.</p>
  <p><strong>10.3 Exclusion of Indirect Damages.</strong> Neither party will be liable for lost profits, lost revenue, lost data, or any indirect, incidental, consequential, special, or punitive damages, even if advised of the possibility.</p>
  <p><strong>10.4 Carve-Out.</strong> Nothing in this Agreement limits or excludes either party's liability for fraud, fraudulent misrepresentation, willful misconduct, gross negligence, or violation of law, to the extent such liability cannot be limited or excluded under California Civil Code section 1668 or other applicable law. Such liability is expressly <strong>NOT</strong> subject to the cap in Section 10.1. This Section does not limit either party's indemnification obligations, breach of Section 8 (Client Data, Confidentiality, and Security), or liability for fraud or willful misconduct, none of which are subject to the cap in this Section.</p>
  <p><strong>10.5 Essential Basis; Claim Period.</strong> These limitations are an essential basis of the bargain and apply to the maximum extent permitted by law, even if a remedy fails of its essential purpose. Any claim by Client must be brought within one (1) year after it arises or it is barred.</p>
  <p><strong>10.6 Third-Party Costs.</strong> Agency is not liable for advertising spend, platform fees, or other third-party costs incurred by Client.</p>

  <h2>11. Insurance</h2>
  <p>Agency maintains insurance coverage that it considers commercially reasonable for its business. On Client's written request, not more than once per year, Agency will confirm in writing the types of coverage then in force. Nothing in this Section creates additional liability or increases the limits in Section 10.</p>

  <h2>12. Term &amp; Termination</h2>
  ${termSection({ annual: false, hasGuarantee: true })}

  <h2>13. Force Majeure</h2>
  <p>Neither party will be liable for any delay or failure to perform (other than an obligation to pay amounts already due) caused by circumstances beyond its reasonable control, including acts of God, natural disaster, fire, flood, epidemic, war, terrorism, civil unrest, labor disruption, government action or order, changes to third-party platform policies or advertising algorithms, suspension or termination of an ad account not caused by the affected party, and failures of internet, telecommunications, hosting, or utility services. Performance is excused without penalty for the duration of the event, and the Guarantee Period is tolled accordingly per Section 3.6. The affected party will give prompt written notice, use commercially reasonable efforts to mitigate, and resume performance as soon as practicable. If the event continues for more than sixty (60) days, either party may terminate this Agreement on written notice without further liability.</p>

  <h2>14. No Suppression of Reviews</h2>
  <p>Agency will never condition guarantee performance, continued service, or any remedy under this Agreement on Client withholding, removing, retracting, or altering any public review, complaint, rating, or testimonial. This Agreement contains no non-disparagement obligation restricting Client's honest public statements about Agency, consistent with the federal Consumer Review Fairness Act (15 U.S.C. §45b).</p>

  <h2>15. General</h2>
  <p>This Agreement, together with any statement of work or order form referencing it, is the entire agreement of the parties and supersedes prior discussions on the same subject. It may be modified only in a writing signed by both parties. Neither party may assign this Agreement without the other's consent, except to a successor in a merger, acquisition, or sale of substantially all assets. If any provision is held unenforceable, the remainder remains in effect. This Agreement is governed by the laws of the State of ${govState}, without regard to conflict-of-law principles. Subject to Section 21, any court proceeding permitted by Section 21 will be brought in the state or federal courts located in ${venue}, ${govState}, and each party consents to that jurisdiction.</p>

  <h2>16. Regulatory Acknowledgment (General)</h2>
  <p>Client acknowledges the statements in Section 25 regarding Agency's regulatory status and role. Agency does not provide investment, legal, tax, or accounting advice.</p>

${NEW_SECTIONS(venue, govState, notice, isCommissionDeal)}

  ${finePrint(true)}
</div></body></html>`;
}

// ─── Package agreements (Nov 2026) ─────────────────────────────────────────
// Rewrites the commercial sections of the Master Services Agreement for the chosen package.
// Every number comes from the deal (defaults or the salesman's edits), so what's signed = what's charged.
export interface AgreementPlan {
  packageKey: "growth" | "command_center" | "enterprise";
  packageLabel: string;
  steps: string;
  cadence: "monthly" | "annual";
  ongoing: "retainer" | "commission";
  setup: number;
  monthly: number;
  commissionRate: number | null;
  commissionRateOngoing: number | null;
  paymentPlan: boolean;
  paymentPlanTotal: number | null;
  annualFirst: number | null;
  annualRenewal: number | null;
  minAdBudget: number | null;
}

function between(html: string, startMarker: string, endMarker: string, replacement: string): string {
  const a = html.indexOf(startMarker);
  const b = html.indexOf(endMarker, a + 1);
  if (a < 0 || b < 0) return html;
  return html.slice(0, a) + replacement + html.slice(b);
}


// ─── Schedule A: what each package includes (the three steps) ───────────────
// Step 1 = Get Found, Step 2 = Fill the Calendar, Step 3 = Win the Client.
// Growth = Steps 1 + 2 (changed Nov 27, 2026).  Command Center = Step 3.  Enterprise = Steps 1 + 2 + 3 (plus an exclusive market and a dedicated strategist).
const PKG_STEP_LABEL: Record<AgreementPlan["packageKey"], string> = {
  growth: "Steps 1 + 2 · Get Found, Fill the Calendar",
  command_center: "Step 3 · Win the Client",
  enterprise: "Steps 1 + 2 + 3 · Get Found, Fill the Calendar, Win the Client",
};

const STEP1_HTML = `<h3>Step 1 · Get Found</h3>
  <ul>
    <li><strong>Market and competitor research.</strong> A kickoff call with Client, then a written market plan: Client's ideal client profile, a map of the competing firms that appear in Client's market, and the searches and questions Client's ideal clients use.</li>
    <li><strong>Website and SEO.</strong> New or revised website pages built around the researched searches, local search optimization, setup or optimization of Client's Google Business Profile, and a clear booking button on every page.</li>
    <li><strong>AI search visibility.</strong> Consistent firm information across the listings and sources that search engines and AI assistants draw on, answer-style content, and tracking of where the firm is mentioned. Agency does not control, and does not promise, any ranking or mention (Section 2).</li>
    <li><strong>Content and social media.</strong> A posting plan and regular educational posts on LinkedIn and the other channels Client's ideal clients use, with the best-performing posts promoted. Every post requires Client's approval before it is published (Section 27).</li>
  </ul>`;

const STEP2_HTML = (growth: boolean, minAdBudget: number | null) => `<h3>Step 2 · Fill the Calendar</h3>
  <ul>
    <li><strong>Ideal client target.</strong> Agency and Client agree in writing who the campaigns are aimed at: life stage and goals, the asset range that fits Client's minimum, and the area Client serves.</li>
    <li><strong>Paid campaigns.</strong> Agency builds, launches, monitors, and optimizes campaigns (paid ads, boosted posts, and seeded content) whose single goal is a booked meeting. Agency recommends the monthly ad budget in writing${minAdBudget ? ` (minimum ${fmtMoney(minAdBudget)} per month)` : ""}. <strong>Ad spend is paid by Client directly to the advertising platforms and is not part of Agency's Fees.</strong></li>
    <li><strong>Landing page and booking form.</strong> One landing page and booking form with qualifying questions, connected to Client's calendar so prospects see Client's real open times.</li>
    <li><strong>Confirmations and reminders.</strong> Automatic confirmations and reminders to both sides. Text messages are sent only to people who have agreed to receive them.</li>
    <li><strong>Tracking.</strong> Meetings booked, cost per booked meeting, and show-up rates, tracked through the accounts Client connects.</li>${growth ? `
    <li><strong>Meeting and client tracking.</strong> A simple tracker in the Command Center (or Client's own CRM, as the System of Record) so booked meetings and the clients they become can be counted. Client will record meeting outcomes and new clients accurately and promptly, because Section 3 and any Commission depend on that record.</li>` : ""}
  </ul>${growth ? `
  <p><strong>Where Growth stops.</strong> Growth services end when the meeting is booked and on Client's calendar. Running the meeting and winning the client are Client's responsibility. Growth does not include the Step 3 client pipeline or any other service not listed in this Schedule A.</p>` : ""}`;

const STEP3_HTML = (standalone: boolean) => `<h3>Step 3 · Win the Client</h3>
  <ul>
    <li><strong>Client's own Command Center.</strong> A private, branded workspace for Client's firm that Client's team can install on a desktop or phone home screen, with accounts for Client's team members.</li>
    <li><strong>Booking page and Discovery Meeting (1).</strong> A booking page that shows Client's real open times and asks qualifying questions that Client can edit, including a minimum check with a polite not-a-fit path.</li>
    <li><strong>Reminders and show-up.</strong> Automatic confirmations and reminders before each meeting, with a reschedule link in every message. Text messages are sent only to people who have agreed to receive them.</li>
    <li><strong>Client pipeline.</strong> Every prospect tracked from booked meeting to won client: meeting outcomes logged, missed and rescheduled meetings followed up, and extra meetings counted.</li>
    <li><strong>Onboarding Prep (2) and Pay & Sign (3).</strong> Editable templates for Client's recommendation and pricing, and for the disclosures, agreements, and account or application forms that Client's prospects review and sign online. These are templates only. Client, with its own compliance personnel and counsel, decides what they say and is responsible for them (Sections 25.3 and 27).</li>
    <li><strong>Follow-through.</strong> Tracking of signed prospects through account opening and funding (or, for insurance, underwriting and placement) until they are counted as won clients, with each client credited to the source that produced it.</li>
    <li><strong>Reporting and adjustments.</strong> Reports on where prospects are lost and which objections come up, and Agency's recommended adjustments based on that data.</li>
  </ul>${standalone ? `
  <p><strong>What Command Center does not include.</strong> The Command Center package does not include Step 1 services (website, search, AI visibility, content, and social media) or Step 2 services (paid campaigns and landing pages), and Agency does not generate prospects or meetings for Client under it. Prospects enter the pipeline from Client's own booking page, website, referrals, events, and other sources.</p>` : ""}`;

const ENTERPRISE_EXTRAS_HTML = `<h3>Enterprise Benefits</h3>
  <ul>
    <li><strong>Exclusive market.</strong> While this Agreement is in effect and Client is current on all payments, Agency will not knowingly provide services of the kind described in Steps 1, 2, or 3 to another firm that offers the same type of services as Client and has its principal office in Client's Exclusive Market. "Exclusive Market" means the metropolitan area in which Client's principal office is located, as confirmed in Client's onboarding. This exclusivity (a) does not apply to any firm that was already an Agency client on the Effective Date; (b) does not restrict Agency from serving firms outside the Exclusive Market, or businesses that are not of the same type as Client; (c) is suspended for any period in which a payment is past due and ends automatically when this Agreement ends; and (d) does not make Agency responsible for the activities of any other marketing agency, vendor, or competitor.</li>
    <li><strong>Dedicated strategist.</strong> One named member of Agency's team serves as Client's primary contact for strategy and reviews Client's results and Agency's recommendations with Client. Agency may replace the strategist on notice to Client.</li>
    <li><strong>Attribution.</strong> Each booked meeting is traced back to the campaign or source that produced it, where Client's accounts and tracking are connected.</li>
  </ul>`;

const list = (xs: string[]) => { const a = xs.filter(Boolean); const t = a.length > 2 ? a.slice(0, -1).join(", ") + ", and " + a[a.length - 1] : a.join(" and "); return t.charAt(0).toUpperCase() + t.slice(1); };
const GENERAL_TERMS_HTML = (hasAds: boolean, hasCommandCenter: boolean, hasWebsite: boolean) => `<h3>How the Services Work</h3>
  <ul>
    <li><strong>Start.</strong> Agency begins setup after it receives the first payment due at signing and Client has completed the onboarding items Agency requests (account access, approvals, and the compliance and business contacts under Section 7.2). Any timeline Agency gives is an estimate, and Section 7.3 applies to delays caused by Client.</li>
    <li><strong>Client's accounts stay in Client's name.</strong> ${list([hasAds ? "advertising accounts" : "", "analytics accounts", hasWebsite ? "the domain name and hosting" : "", hasWebsite ? "the Google Business Profile and social media accounts" : "", "Client's data"])} belong to Client. Agency works through the access Client grants and will stop using, and Client may remove, that access when this Agreement ends.</li>
    <li><strong>Not included.</strong> ${hasAds ? "Advertising spend and platform fees; fees" : "Fees"} that third-party platforms, carriers, or vendors charge Client directly; legal, compliance, regulatory, tax, and investment advice or review (Section 25.3); video or photo production; and any service not described in this Schedule A. Additional services require a written amendment signed by both parties.</li>
    <li><strong>Changes.</strong> Agency may update, improve, or replace its tools, software, vendors, and methods during the term as long as the Services described in this Schedule A continue to be provided.</li>${hasCommandCenter ? `
    <li><strong>Command Center license.</strong> While this Agreement is in effect and Client is current on payments, Agency grants Client a non-exclusive, non-transferable, non-sublicensable right to use the Command Center for Client's internal business operations and its own prospects and clients. Client will not copy, resell, rent, or white-label the Command Center, reverse engineer it, or use it to build a competing product, and will keep its login credentials secure. Agency owns the Command Center and all of its software, templates, and know-how (Section 9). Client Data remains Client's (Section 8.1). Access ends when this Agreement ends, after the export described in Section 8.5, and becomes read-only if work is paused under Section 4.3.</li>` : ""}
    <li><strong>No guarantee of results.</strong> Nothing in this Schedule A promises any number of leads, meetings, clients, rankings, or any other outcome (Section 2).</li>
  </ul>`;

export function scheduleAHtml(p: { packageKey: AgreementPlan["packageKey"]; minAdBudget: number | null }): string {
  const k = p.packageKey;
  const growth = k === "growth", cc = k === "command_center", ent = k === "enterprise";
  const parts = [
    `<h2>Schedule A — Services in Your Package</h2>`,
    `<p>This Schedule A is part of the Agreement. It describes the services Agency will provide under the <strong>${k === "growth" ? "Growth" : k === "command_center" ? "Command Center" : "Enterprise"}</strong> package (${PKG_STEP_LABEL[k]}), referred to in the Agreement as the "Services." Agency is not required to provide any other service.</p>`,
  ];
  if (growth || ent) parts.push(STEP1_HTML);
  if (growth || ent) parts.push(STEP2_HTML(growth, p.minAdBudget));
  if (cc || ent) parts.push(STEP3_HTML(cc));
  if (ent) parts.push(ENTERPRISE_EXTRAS_HTML);
  parts.push(GENERAL_TERMS_HTML(growth || ent, cc || ent || growth, growth || ent));
  return parts.join("\n  ");
}

export function applyPlanTerms(html: string, p: AgreementPlan): string {
  const m = (n: number | null | undefined) => fmtMoney(Number(n || 0));
  const growth = p.packageKey === "growth";
  const annual = p.cadence === "annual";
  const half = p.paymentPlanTotal ? Math.round((p.paymentPlanTotal / 2) * 100) / 100 : 0;

  // Commercial terms box
  const termsLines = [
    `<strong>Package:</strong> ${esc(p.packageLabel)} (${esc(PKG_STEP_LABEL[p.packageKey])})`,
    `<strong>Services included:</strong> see Schedule A`,
    annual
      ? `<strong>Annual Fee:</strong> ${m(p.annualFirst)} for the first year (includes the Setup Fee; ${growth ? "no fee is charged during the 90-day Guarantee Period or the three months after it" : "the first three months of service are free"})${p.paymentPlan ? `, paid in two payments of ${m(half)}, 30 days apart` : ""}, then ${m(p.annualRenewal)} per year, due by bank wire on the Effective Date and each anniversary`
      : `<strong>Setup Fee:</strong> ${m(p.setup)}, paid in full at signing`,
    !annual && p.ongoing === "retainer" ? `<strong>Monthly Fee:</strong> ${m(p.monthly)} per month, billed on the 1st` : "",
    !annual && p.ongoing === "commission" ? `<strong>Commission:</strong> ${p.commissionRate ?? 0}% of Attributable Revenue from each new client in that client's first 12 months, then ${p.commissionRateOngoing ?? 0}%` : "",
    growth ? `<strong>90-Day Guarantee:</strong> yes — see Section 3` : `<strong>Guarantee:</strong> none`,
    p.packageKey === "enterprise" ? `<strong>Exclusive market and dedicated strategist:</strong> included — see Schedule A` : "",
  ].filter(Boolean).join("<br>");
  html = between(html, `<div class="terms">`, `</div>`, `<div class="terms">${termsLines}`);

  // Schedule A (what the package includes) goes right after the commercial terms, before the definitions.
  html = html.replace(`<h2>1. Definitions</h2>`, `${scheduleAHtml({ packageKey: p.packageKey, minAdBudget: p.minAdBudget })}

  <h2>1. Definitions</h2>`);
  // Definitions the base agreement uses but never defined.
  html = html.replace(`<dt>"System of Record"</dt>`, `<dt>"Services"</dt>
    <dd>means the services described in Schedule A for the package stated in the Commercial Terms, and nothing else.</dd>
    <dt>"Effective Date"</dt>
    <dd>means the date Client signs this Agreement.</dd>
    <dt>"Command Center"</dt>
    <dd>means Agency's web-based software platform, including its desktop and phone home-screen app, through which Client's workspace is provided.</dd>
    <dt>"Outreach" (or "outreach")</dt>
    <dd>means all advertising, posts, website and landing-page content, emails, text messages, calls, chat flows, and other communications that Agency prepares, sends, or runs for Client or in Client's name.</dd>
    <dt>"System of Record"</dt>`);
  if (growth) {
    // Growth: revenue is counted from the first payment until Recoupment (the guarantee can continue past day 90), and a Commission counts each new client's first 12 months.
    html = html.replace(", applying last-touch attribution, over the Guarantee Period.", ", applying last-touch attribution, counted from the date Agency receives the first Setup Fee payment. For Recoupment, it is counted through the Guarantee Period and any continuation under Section 3.2; for any Commission, it is counted as stated in Section 4.");
  }

  // Section 3
  const sec3 = growth
    ? `<h2>3. Performance Guarantee</h2>
  <p><strong>3.1 Setup Fee.</strong> ${annual ? "The Setup Fee is included in the first-year Annual Fee stated above." : "Client will pay the Setup Fee stated above in full upon execution of this Agreement."} The Setup Fee is non-refundable and is fully earned upon receipt. The mechanism in this Section 3 is a "Performance Guarantee" of continued service, and is not a money-back guarantee, satisfaction guarantee, or free-trial offer within the meaning of 16 CFR 239.3.</p>
  <p><strong>3.2 Recoupment.</strong> The Guarantee Period begins when Agency receives the first Setup Fee payment and lasts ninety (90) days. No Monthly Fee or Commission is charged during the Guarantee Period. If Recoupment has not occurred by the end of the Guarantee Period, Agency will continue to provide services at no additional charge until Recoupment occurs, subject to the Client Cooperation Conditions in Section 3.4.</p>
  <p><strong>3.3 SOLE AND EXCLUSIVE REMEDY; NO REFUND.</strong> The continued-service remedy in Section 3.2 is Client's <strong>SOLE AND EXCLUSIVE REMEDY</strong> for any failure to achieve Attributable Revenue equal to or greater than the Setup Fee. Under no circumstance will Client be entitled to any cash refund, credit, rebate, or bonus payment of any kind. The continued-service remedy ends immediately upon any termination of this Agreement by either party for any reason, and no refund, credit, or other compensation is owed in place of it.</p>
  <p><strong>3.4 Client Cooperation Conditions.</strong> Client's rights under Sections 3.2–3.3 are conditioned on Client, throughout the Guarantee Period and any extension: maintaining active access for Agency to all analytics, CRM, ad accounts, and reporting systems used as the System of Record; ${p.minAdBudget ? `maintaining paid-media spend of at least ${m(p.minAdBudget)} per month, paid by Client directly to the advertising platforms;` : "keeping paid-media campaigns funded, paid by Client directly to the advertising platforms, at the monthly level Agency recommends in writing (Agency's recommendation may change as campaigns develop);"} responding to approval requests within three (3) business days; not materially altering pricing, offer, landing pages, website, or intake process without prior consultation with Agency; and promptly notifying Agency of any issue that affects conversion. Repeated or material breach of these conditions terminates the guarantee remedy.</p>
  <p><strong>3.5 Tolling.</strong> If tracking, analytics, or ad-account access is revoked, suspended, or degraded, the Guarantee Period is tolled until access is restored.</p>
  <p><strong>3.6 Revenue Confirmation.</strong> Each month Client will confirm, in the Command Center, the revenue recognized from new clients sourced through the Services. If Client does not respond within seven (7) days, Agency may rely on the System of Record.</p>
`
    : `<h2>3. Setup Fee</h2>
  <p><strong>3.1 Setup Fee.</strong> ${annual ? "The Setup Fee is included in the first-year Annual Fee." : `Client will pay the Setup Fee of ${m(p.setup)} in full upon execution of this Agreement.`} The Setup Fee is non-refundable and fully earned when paid. This package does not include a performance guarantee.</p>
`;
  html = between(html, `<h2>3. Performance Guarantee</h2>`, `<h2>4.`, sec3 + "\n  ");

  // Section 4 (fees, payment methods, failed payments, scope)
  const fees = annual
    ? `<p><strong>4.1 Annual Fee.</strong> Client will pay ${m(p.annualFirst)} for the first year${p.paymentPlan ? `, in two equal payments of ${m(half)}: the first on the Effective Date and the second thirty (30) days later` : " on the Effective Date"}${growth ? " (the Setup Fee plus six (6) months of service: the ninety (90) day Guarantee Period is followed by three (3) further months at no charge)" : " (the Setup Fee plus nine (9) months of service: the first three (3) months of service are at no charge)"}. The Annual Fee renews automatically on each anniversary of the Effective Date at ${m(p.annualRenewal)} per year (twelve (12) months) unless either party gives notice under Section 12.${p.paymentPlan ? " If this Agreement ends, or the second payment is not received within three (3) days after its due date, the unpaid balance of the first-year Annual Fee becomes due immediately." : ""}</p>`
    : p.ongoing === "commission"
      ? `<p><strong>4.1 Commission.</strong> Beginning on the first day of the month after the later of the end of the Guarantee Period and Recoupment, Agency will charge Client on the 1st of each month a Commission equal to ${p.commissionRate ?? 0}% of Attributable Revenue recognized in the prior month from each new client during that client's first twelve (12) months, and ${p.commissionRateOngoing ?? 0}% thereafter. The Commission is calculated only on Attributable Revenue that Agency's own Services generated, never on Client's overall revenue or assets under management.</p>`
      : `<p><strong>4.1 Monthly Fee.</strong> ${growth ? "Beginning on the later of the end of the Guarantee Period and Recoupment" : "Beginning on the Effective Date"}, Client will pay ${m(p.monthly)} per month, charged in advance on the 1st of each month. The first charge covers the partial month from the start date through the end of that month plus the following full month. The Monthly Fee is a fixed amount and does not vary with Client's revenue, assets under management, number of clients, or investment performance.</p>`;
  const methods = `<p><strong>4.2 Payment Methods.</strong> ${growth && !annual ? "The Setup Fee is paid through Agency's payment processor (bank debit or card)." : (annual ? "Every Annual Fee payment is" : "The Setup Fee is") + " paid by bank wire using the instructions shown on Client's Pay &amp; Sign page and in Client's Command Center, quoting the payment reference shown there; Agency will never change its bank details by email."} ${annual ? "" : "Client authorizes Agency to charge the payment method saved at signing (bank account or card) automatically for every " + (p.ongoing === "commission" ? "Commission" : "Monthly Fee") + ", on its due date, until this Agreement ends."}</p>`;
  const failed = `<p><strong>4.3 Failed or Late Payments.</strong> If a payment fails or a wire is not received when due, Agency will notify Client and retry automatic payments one (1) and three (3) days later. If payment is still not received three (3) days after the due date, Agency may pause all work and make Client's Command Center read-only until the balance is paid, at which point work resumes.</p>`;
  const scope = p.packageKey === "enterprise"
    ? `<p><strong>4.4 Enterprise Benefits.</strong> The Exclusive Market and the dedicated strategist are described in Schedule A, which also states when they are suspended or end. They are included in the Fees above and are not a separate charge.</p>`
    : growth ? `<p><strong>4.4 Ad Spend.</strong> Paid-media spend${p.minAdBudget ? ` (minimum ${m(p.minAdBudget)} per month)` : ", at the level Agency recommends in writing,"} is paid by Client directly to the advertising platforms and is not included in Agency's fees.</p>` : "";
  const taxes = `<p><strong>4.${scope ? 5 : 4} Taxes and Bank Charges.</strong> Fees are stated before any sales, use, or similar taxes, which Client pays if they apply. Client pays its own bank, wire, and currency charges, and each payment must reach Agency in the full amount due.</p>`;
  html = between(html, `<h2>4.`, `<h2>5.`, `<h2>4. Fees and Payment</h2>\n  ${fees}\n  ${methods}\n  ${failed}\n  ${scope}\n  ${taxes}\n\n  `);
  html = html.replace(", subject only to any exclusivity expressly stated in Section 4.", p.packageKey === "enterprise" ? ", subject only to the Exclusive Market stated in Schedule A." : ".");

  // Termination: one generated block for every variant.
  html = between(html, `<p><strong>12.1 Term.</strong>`, `<h2>13.`, `${termSection({ annual, hasGuarantee: growth })}\n\n  `);
  html = html.replace(/<p class="fine">[\s\S]*?<\/p>/, finePrint(growth));
  if (growth) {
    html = html.replace("tolled accordingly per Section 3.6", "tolled accordingly per Section 3.5");
  } else {
    html = html.replace(/<p><strong>10\.2 Guarantee Remedy Excluded\.<\/strong>[\s\S]*?<\/p>/, "");
    html = html.replace("Except as provided in Sections 10.2 and 10.4", "Except as provided in Section 10.4");
    html = html.replace(", and the Guarantee Period is tolled accordingly per Section 3.6", "");
    html = html.replace(/\s*<dt>"Guarantee Period"<\/dt>\s*<dd>[\s\S]*?<\/dd>/, "");
    html = html.replace(/\s*<dt>"Recoupment"<\/dt>\s*<dd>[\s\S]*?<\/dd>/, "");
    html = html.replace(", applying last-touch attribution, over the Guarantee Period.", ", applying last-touch attribution.");
    html = html.replace("the access and cooperation described in Section 3.4 and", "the access and cooperation reasonably requested by Agency and");
  }
  html = html.replace(/\s*<dt>"KPI Target"<\/dt>\s*<dd>[\s\S]*?<\/dd>/, "");
  if (annual || p.ongoing !== "commission") html = html.replace(/<!--COMM-->[\s\S]*?<!--\/COMM-->/, "");
  // Commission packages carry the Marketing Rule conflict-of-interest disclosure.
  if (!annual && p.ongoing === "commission") {
    html = html.replace("The compensation to be disclosed under this arrangement is the Fees described in Sections 3 and 4.", "The compensation to be disclosed under this arrangement is the Setup Fee described in Section 3 and the Commission described in Section 4, which is calculated as a percentage of Attributable Revenue that Agency's own Services generate for Client. Because this compensation is results-based, Client acknowledges this creates a conflict of interest requiring specific disclosure to prospective clients under Rule 206(4)-1(b)(1)(iii).");
  }
  // Fee naming: packaged agreements use "Setup Fee"; keep the Fees definition intact.
  const KEEP = "the Initial Fee or Setup Fee,";
  html = html.split(KEEP).join("@@KEEP@@").split("Initial Fee").join("Setup Fee").split("@@KEEP@@").join(KEEP);
  return html;
}
