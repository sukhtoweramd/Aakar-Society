// The legal documents of GrihSahara, kept in ONE place (Nov 2026). Pure text and types: no Supabase, no Node-only imports, so screens and tests can load it.
//
// How it works
//   * The words of every document live here, one entry per (key, version). A document that has been PUBLISHED is never edited: a change is a NEW version
//     (same key, version + 1) and members are asked to accept it again (later PRs). Drafts may still be edited.
//   * The database holds a small registry of these documents (table legal_documents: key, version, status, audience, SHA-256 of the text) and the
//     acceptance records (table legal_acceptances: society, login, key, version, hash, time). The registry rows are made from this file by
//     `npx tsx scripts/legalSeed.ts` (see legal/README.md); tests/legalDocs.test.ts fails if legal/LG_02_DOCS_SEED.sql is out of date.
//   * {{society}} stands for the society's name and {{platform}} for GrihSahara. The hash is taken over the text WITH these placeholders, so one
//     hash proves the wording for every society.
//   * These documents are general plain-language texts written with the DPDP Act, 2023 and the DPDP Rules, 2025 in mind. They do not promise
//     compliance, and they are not legal advice: a lawyer should check them before they are published.
export type LegalSection = { title: string; paras?: string[]; bullets?: string[] };
export type LegalStatus = "draft" | "published" | "retired";
/** Who the document is for: the roles of society_memberships (society_admin = the society owner). */
export type LegalAudience = "society_admin" | "committee" | "flat" | "tenant";
export type LegalDoc = {
  key: string; version: number; status: LegalStatus; title: string;
  audience: LegalAudience[];
  /** When it must be accepted: at a login's first sign-in, or when the society is set up (later PRs use this). */
  requiredAt: "first_login" | "onboarding";
  /** Who the two sides are, in plain words (shown above the text). */
  between: string;
  sections: LegalSection[];
};

export const PLATFORM_NAME = "GrihSahara";
export const ALL_LOGINS: LegalAudience[] = ["society_admin", "committee", "flat", "tenant"];

export const SOCIETY_PRIVACY_NOTICE_V1: LegalDoc = {
  key: "society-privacy-notice", version: 1, status: "published", title: "Society Privacy Notice",
  audience: ALL_LOGINS, requiredAt: "first_login",
  between: "From {{society}} (the Society) to everyone who uses the app.",
  sections: [
    { title: "1. About this notice", paras: [
      "{{society}} (the Society) runs its work through the {{platform}} app. This notice explains what personal information the Society collects in the app, why, who can see it and what choices and rights you have.",
      "It is written with the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 in mind. It is a plain-language summary and does not promise that every legal requirement is met." ] },
    { title: "2. Who is responsible", paras: [
      "The Society, through its managing committee, decides why and how your information is used. Under the Act it is the Data Fiduciary.",
      "{{platform}} provides the software and the technical infrastructure on the Society's behalf. It does not use the Society's records for its own purposes and does not routinely open or browse them." ] },
    { title: "3. What the Society collects", bullets: [
      "Flat details: owner and tenant name, mobile number, email, address, tenancy dates and membership details.",
      "Family members: name, relation, mobile number, optional date of birth, vehicles and emergency contacts.",
      "Bills, receipts, payment reports and, if you upload one, a payment screenshot (an AI service reads the amount and reference; the committee still checks it).",
      "Complaints, letter requests, bookings, event registrations, nominee forms and documents you upload.",
      "Login and access records: who opened or changed what, and when." ] },
    { title: "4. Why it is used", paras: ["Only for the Society's own work:"], bullets: [
      "running the Society and its accounts, and sending bills, notices and messages;",
      "handling complaints, bookings, letters and events;",
      "safety, security and emergency contact;",
      "keeping the records the Society needs for its accounts and legal duties.",
      "Your information is not sold and is not used for advertising." ] },
    { title: "5. Who can see it", bullets: [
      "Your own flat.",
      "The committee, only as far as each person's role needs.",
      "Other members see only your flat number and the owner's or tenant's name. Family details are private by default (see section 6).",
      "A tenant login sees only the screens opened for tenants, and not the owner's bills.",
      "Service providers that run the app for the Society: Supabase (database and logins), Cloudflare (file storage and the AI that reads payment screenshots) and Vercel (web hosting)." ] },
    { title: "6. Family details and sharing", paras: [
      "Family details are private by default. They are shown to other logged-in members only after a sharing choice has been recorded, and only as far as that choice goes.",
      "The Society chooses how the choice is recorded. Either (a) each family member has their own switches (name and relation, mobile, birthday, business details) and the head of the family records who agreed: the person themselves, another adult who has agreed, or a parent or legal guardian; or (b) the head of the family ticks once for the whole flat and declares that every adult in the family has agreed and that the head decides for the children. The app cannot check that an adult has agreed: it records what the head of the family states, with the date.",
      "A parent or legal guardian decides for a child under 18, and the app does not track children or show them advertising.",
      "You can change or withdraw a sharing choice at any time, as easily as you gave it. The committee can also hide a person's details at once if asked. Every change is recorded." ] },
    { title: "7. Your rights", bullets: [
      "To know what personal information the Society holds about you and how it is used.",
      "To have wrong or incomplete information corrected or updated.",
      "To ask for your information to be erased when it is no longer needed, except records the Society must keep.",
      "To have a complaint about your information looked into.",
      "To name another person to act for you if you cannot, for example because of illness or death.",
      "To use a right, tell the Secretary or the committee in writing or through a complaint in the app." ] },
    { title: "8. Keeping information safe", paras: [
      "Each society's information is kept separate from every other society's. Access depends on the login, files open only through short-lived secure links, the Society can take backups, and an access log records sensitive actions. No system is perfectly secure, so please keep your password private.",
      "If personal information is exposed or misused, the Society will inform the people affected and the Data Protection Board of India as the law requires." ] },
    { title: "9. How long it is kept", paras: ["Information is kept while it is needed for the Society's work and records, and as the law requires. When it is no longer needed it is deleted or made anonymous, unless the law requires it to be kept."] },
    { title: "10. Questions and complaints", paras: [
      "Contact the Secretary or the committee through the app or at the Society office. If your complaint is not resolved, you may approach the Data Protection Board of India." ] },
    { title: "11. Changes", paras: ["When this notice changes, a new version is published and you will be asked to read and accept it again."] },
    { title: "12. About this text", paras: ["This notice was prepared without review by a lawyer. It describes what the app does, to the best of the Society's and {{platform}}'s understanding, and it is not legal advice. The Society may have it checked by its own adviser and will publish a new version if it changes."] },
  ],
};

export const SOCIETY_PRIVACY_NOTICE_V2: LegalDoc = {
  key: "society-privacy-notice", version: 2, status: "published", title: "Society Privacy Notice",
  audience: ALL_LOGINS, requiredAt: "first_login",
  between: "From {{society}} (the Society) to everyone who uses the app.",
  sections: [
    { title: "1. About this notice", paras: [
      "{{society}} (the Society) runs its work through the {{platform}} app. This notice explains what personal information the Society collects in the app, why, who can see it and what choices and rights you have.",
      "It is written with the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 in mind. It is a plain-language summary and does not promise that every legal requirement is met." ] },
    { title: "2. Who is responsible", paras: [
      "The Society, through its managing committee, decides why and how your information is used. Under the Act it is the Data Fiduciary.",
      "{{platform}} provides the software and the technical infrastructure on the Society's behalf. It does not use the Society's records for its own purposes and does not routinely open or browse them." ] },
    { title: "3. What the Society collects", bullets: [
      "Flat details: owner and tenant name, mobile number, email, address, tenancy dates and membership details.",
      "Family members: name, relation, mobile number, optional date of birth, vehicles and emergency contacts.",
      "Bills, receipts, payment reports and, if you upload one, a payment screenshot (an AI service reads the amount and reference; the committee still checks it).",
      "Complaints, letter requests, bookings, event registrations, nominee forms and documents you upload.",
      "Login and access records: who opened or changed what, and when.",
      "Questions you type into the HELP assistant, and the parts of your own records it needs to answer them (see section 6)." ] },
    { title: "4. Why it is used", paras: ["Only for the Society's own work:"], bullets: [
      "running the Society and its accounts, and sending bills, notices and messages;",
      "handling complaints, bookings, letters and events;",
      "safety, security and emergency contact;",
      "keeping the records the Society needs for its accounts and legal duties.",
      "Your information is not sold and is not used for advertising." ] },
    { title: "5. Who can see it", bullets: [
      "Your own flat.",
      "The committee, only as far as each person's role needs.",
      "Other members see only your flat number and the owner's or tenant's name. Family details are private by default (see section 7).",
      "A tenant login sees only the screens opened for tenants, and not the owner's bills.",
      "Service providers that run the app for the Society: Supabase (database and logins), Cloudflare (file storage and the AI service used by HELP and for reading payment screenshots) and Vercel (web hosting)." ] },
    { title: "6. The HELP assistant and payment screenshots (AI service)", paras: [
      "HELP answers questions about the app. To do so, the app sends your question, the relevant part of the Society's written guide and, only for some questions, a short summary of records you are allowed to see, to an AI service run by Cloudflare (Workers AI).",
      "What may be sent: for a flat or tenant login asking about its own matters, a summary of that flat's own bills and payments, complaints, bookings, letter requests or documents still to upload. For a committee login asking about the Society's dues, flat numbers and amounts owed only: no owner names, phone numbers or bank balances. Nothing is sent unless a question needs it.",
      "If you upload a payment screenshot, the picture is sent to the same AI service to read the amount and reference. The committee still checks the payment.",
      "Cloudflare states in its published policy that it does not use customer content to train its models and does not keep the text sent for answering once the answer is made. The Society has not been able to confirm in which country the AI service processes the text. The Society and {{platform}} do not use these questions for any other purpose.",
      "You do not have to use HELP, and the rest of the app works without it. Please do not type other people's phone numbers or private details into HELP." ] },
    { title: "7. Family details and sharing", paras: [
      "Family details are private by default. They are shown to other logged-in members only after a sharing choice has been recorded, and only as far as that choice goes.",
      "The Society chooses how the choice is recorded. Either (a) each family member has their own switches (name and relation, mobile, birthday, business details) and the head of the family records who agreed: the person themselves, another adult who has agreed, or a parent or legal guardian; or (b) the head of the family ticks once for the whole flat and declares that every adult in the family has agreed and that the head decides for the children. The app cannot check that an adult has agreed: it records what the head of the family states, with the date.",
      "A parent or legal guardian decides for a child under 18, and the app does not track children or show them advertising.",
      "You can change or withdraw a sharing choice at any time, as easily as you gave it: the same switch you used to give it turns it off. For anything else you agreed to, tell the Secretary and it will be stopped. The committee can also hide a person's details at once if asked. Every change is recorded." ] },
    { title: "8. Your rights", bullets: [
      "To know what personal information the Society holds about you and how it is used.",
      "To have wrong or incomplete information corrected or updated.",
      "To ask for your information to be erased when it is no longer needed, except records the Society must keep.",
      "To have a complaint about your information looked into.",
      "To name another person to act for you if you cannot, for example because of illness or death.",
      "To use a right, tell the Secretary in writing or through a complaint in the app. If you do not use the app, give a written request at the Society office or ask a family member who does. The Society may need to confirm who you are before it acts." ] },
    { title: "9. Keeping information safe", paras: [
      "Each society's information is kept separate from every other society's. Access depends on the login, files open only through short-lived secure links, the Society can take backups, and an access log records sensitive actions. No system is perfectly secure, so please keep your password private.",
      "If personal information is exposed or misused, the Society will inform the people affected and the Data Protection Board of India as the law requires, without delay." ] },
    { title: "10. How long it is kept", paras: ["Information is kept while it is needed for the Society's work and records, and as the law requires. When it is no longer needed it is deleted or made anonymous, unless the law requires it to be kept. Backup copies are not deleted at once: a deleted item can remain in an older backup until that backup is replaced."] },
    { title: "11. Questions and complaints", paras: [
      "The person to contact about your personal information, your rights and any complaint is the Secretary of the Society. Contact details are shown in the app under WHO TO CONTACT on the Cover screen once the committee has set them up, and the Society office can give them to you.",
      "The Society will reply to a complaint within a reasonable period, and not later than 90 days. Simple requests are usually answered much sooner.",
      "Please use the Society's complaint route first. If you are not satisfied, you may complain to the Data Protection Board of India, which receives complaints through its own online process; its official website gives the steps." ] },
    { title: "12. Changes", paras: ["When this notice changes, a new version is published and you will be asked to read and accept it again."] },
    { title: "13. About this text", paras: ["This notice was prepared without review by a lawyer. Version 2 adds the HELP assistant, the Secretary as contact and the complaint route. It describes what the app does, to the best of the Society's and {{platform}}'s understanding, and it is not legal advice. The Society may have it checked by its own adviser and will publish a new version if it changes."] },
  ],
};

export const SOCIETY_PRIVACY_NOTICE_V3: LegalDoc = {
  key: "society-privacy-notice", version: 3, status: "published", title: "Society Privacy Notice",
  audience: ALL_LOGINS, requiredAt: "first_login",
  between: "From {{society}} (the Society) to everyone who uses the app.",
  sections: [
    { title: "1. About this notice", paras: [
      "{{society}} (the Society) runs its work through the {{platform}} app. This notice explains what personal information the Society collects in the app, why, who can see it and what choices and rights you have.",
      "It is written with the Digital Personal Data Protection Act, 2023 and the DPDP Rules, 2025 in mind. It is a plain-language summary and does not promise that every legal requirement is met." ] },
    { title: "2. Who is responsible", paras: [
      "The Society, through its managing committee, decides why and how your information is used. Under the Act it is the Data Fiduciary.",
      "{{platform}} provides the software and the technical infrastructure on the Society's behalf. It does not use the Society's records for its own purposes and does not routinely open or browse them." ] },
    { title: "3. What the Society collects", bullets: [
      "Flat details: owner and tenant name, mobile number, email, address, tenancy dates and membership details.",
      "Family members: name, relation, mobile number, optional date of birth, vehicles and emergency contacts.",
      "Bills, receipts, payment reports and, if you upload one, a payment screenshot (an AI service reads the amount and reference; the committee still checks it).",
      "Complaints, letter requests, bookings, event registrations, nominee forms and documents you upload.",
      "Login and access records: who opened or changed what, and when.",
      "Questions you type into the HELP assistant, and the parts of your own records it needs to answer them (see section 6)." ] },
    { title: "4. Why it is used", paras: ["Only for the Society's own work:"], bullets: [
      "running the Society and its accounts, and sending bills, notices and messages;",
      "handling complaints, bookings, letters and events;",
      "safety, security and emergency contact;",
      "keeping the records the Society needs for its accounts and legal duties.",
      "Your information is not sold and is not used for advertising." ] },
    { title: "5. Who can see it", bullets: [
      "Your own flat.",
      "The committee, only as far as each person's role needs.",
      "Other members see only your flat number and the owner's or tenant's name. Family details are private by default (see section 7).",
      "A tenant login sees only the screens opened for tenants, and not the owner's bills.",
      "Service providers that run the app for the Society: Supabase (database and logins), Cloudflare (file storage and the AI service used by HELP and for reading payment screenshots) and Vercel (web hosting)." ] },
    { title: "6. The HELP assistant and payment screenshots (AI service)", paras: [
      "HELP answers questions about the app. To do so, the app sends your question, the relevant part of the Society's written guide and, only for some questions, a short summary of records you are allowed to see, to an AI service run by Cloudflare (Workers AI).",
      "What may be sent: for a flat or tenant login asking about its own matters, a summary of that flat's own bills and payments, complaints, bookings, letter requests or documents still to upload. For a committee login asking about the Society's dues, flat numbers and amounts owed only: no owner names, phone numbers or bank balances. Nothing is sent unless a question needs it.",
      "If you upload a payment screenshot, the picture is sent to the same AI service to read the amount and reference. The committee still checks the payment.",
      "Cloudflare states in its published policy that it does not use customer content to train its models and does not keep the text sent for answering once the answer is made. The Society has not been able to confirm in which country the AI service processes the text. The Society and {{platform}} do not use these questions for any other purpose.",
      "You do not have to use HELP, and the rest of the app works without it. Please do not type other people's phone numbers or private details into HELP." ] },
    { title: "7. Family details and sharing", paras: [
      "Family details are private by default. They are shown to other logged-in members only after a sharing choice has been recorded, and only as far as that choice goes.",
      "The Society chooses how the choice is recorded. Either (a) each family member has their own choice, or (b) the head of the family ticks once for the whole flat and declares that every adult in the family has agreed and that the head decides for the children. In case (b) the app cannot check that an adult has agreed: it records what the head of the family states, with the date.",
      "In case (a) each person has two choices: personal details (name, relation, mobile number and birthday that are on file) and business details. A choice is recorded in one of these ways:" ], bullets: [
      "The head of the family switches on the head's own details.",
      "Another adult agrees by a single-use link. The head of the family sends the link, which stops working after 7 days or once it has been used. The adult opens it on their own phone, sees what would be shared and says YES or NO. The head cannot tick for another adult. The app records what was asked, what was agreed, the version of this notice shown, the date and time, a short description of the phone or browser used (for example \"Android phone, Chrome\", never an IP address) and whether it was opened in the same browser that made the link.",
      "Another adult signs a paper form that the Society gives out with names already printed. The Chairman, a Secretary or the society owner then records it in the app with the form's reference and date. The Society keeps the signed paper; keeping a scan in the app is optional. The app refuses to record the same form reference twice for the same person.",
      "A parent or legal guardian decides for a child known to be under 18, and only the child's name can be shared: never a mobile number, birthday or business details. If a person's age is not on file, only their name is asked about until it is added.",
      "The app does not track children or show anyone advertising." ] },
    { title: "7A. Changing or stopping sharing", paras: [
      "You can change or withdraw a sharing choice at any time. The head of your family or the committee can switch it off on your request, and the committee can hide a person's details at once if asked. If you were earlier given a withdraw address after agreeing by a link, it still works. For anything else you agreed to, tell the Secretary and it will be stopped.",
      "Every change is recorded with the date and who made it. Stopping sharing does not erase records that show you had agreed earlier: the Society keeps them as proof of what was agreed and when." ] },
    { title: "8. Your rights", bullets: [
      "To know what personal information the Society holds about you and how it is used.",
      "To have wrong or incomplete information corrected or updated.",
      "To ask for your information to be erased when it is no longer needed, except records the Society must keep.",
      "To have a complaint about your information looked into.",
      "To name another person to act for you if you cannot, for example because of illness or death.",
      "To use a right, tell the Secretary in writing or through a complaint in the app. If you do not use the app, give a written request at the Society office or ask a family member who does. The Society may need to confirm who you are before it acts." ] },
    { title: "9. Keeping information safe", paras: [
      "Each society's information is kept separate from every other society's. Access depends on the login, files open only through short-lived secure links, the Society can take backups, and an access log records sensitive actions. No system is perfectly secure, so please keep your password private.",
      "If personal information is exposed or misused, the Society will inform the people affected and the Data Protection Board of India as the law requires, without delay." ] },
    { title: "10. How long it is kept", paras: ["Information is kept while it is needed for the Society's work and records, and as the law requires. When it is no longer needed it is deleted or made anonymous, unless the law requires it to be kept. Backup copies are not deleted at once: a deleted item can remain in an older backup until that backup is replaced."] },
    { title: "11. Questions and complaints", paras: [
      "The person to contact about your personal information, your rights and any complaint is the Secretary of the Society. Contact details are shown in the app under WHO TO CONTACT on the Cover screen once the committee has set them up, and the Society office can give them to you.",
      "The Society will reply to a complaint within a reasonable period, and not later than 90 days. Simple requests are usually answered much sooner.",
      "Please use the Society's complaint route first. If you are not satisfied, you may complain to the Data Protection Board of India, which receives complaints through its own online process; its official website gives the steps." ] },
    { title: "12. Changes", paras: ["When this notice changes, a new version is published and you will be asked to read and accept it again."] },
    { title: "13. About this text", paras: ["This notice was prepared without review by a lawyer. Version 3 describes how another adult's agreement is recorded (single-use link or signed paper form), what is kept about it, and how sharing is stopped. Version 2 added the HELP assistant, the Secretary as contact and the complaint route. It describes what the app does, to the best of the Society's and {{platform}}'s understanding, and it is not legal advice. The Society may have it checked by its own adviser and will publish a new version if it changes."] },
  ],
};

export const APPLICATION_TERMS_V1: LegalDoc = {
  key: "application-terms", version: 1, status: "published", title: "Application Terms",
  audience: ALL_LOGINS, requiredAt: "first_login",
  between: "Between {{society}} (the Society) and each person who uses the app.",
  sections: [
    { title: "1. Who may use the app", paras: ["The app is for the members and tenants of {{society}} and its committee. The committee creates each login for one flat or one person. Use only your own login."] },
    { title: "2. Your login", paras: ["Keep your password private and share it only within your own family. Tell the committee if you think someone else knows it. What is done with your login is treated as done by you."] },
    { title: "3. Correct information", paras: ["Give true and current information and update it when it changes. Enter another person's details only if you are allowed to."] },
    { title: "4. Other people's information", paras: ["Do not copy, forward or publish the directory, birthdays or any other person's details outside the Society. Do not switch on, or tick for, the sharing of an adult family member's details unless that person has agreed."] },
    { title: "5. Using the app properly", bullets: ["Do not misuse the app, try to open information that is not yours or disturb how it works.", "Do not upload anything unlawful, offensive or that you have no right to share."] },
    { title: "6. Bills and payments", paras: ["Bills, receipts and balances in the app are the Society's records. The app does not itself move money: you pay as the bill says and the committee confirms the payment. Raise any difference with the committee."] },
    { title: "7. Privacy", paras: ["The Society Privacy Notice explains what information is collected and your rights. You are asked to accept it together with these terms."] },
    { title: "8. Availability", paras: ["The app is provided as it is and may be unavailable at times."] },
    { title: "9. Suspending access", paras: ["The committee may suspend or remove a login that is misused, or when a person is no longer a member or tenant, in line with the Society's bye-laws."] },
    { title: "10. Law and contact", paras: ["Indian law applies, together with the Society's bye-laws. For any question about these terms, contact the Secretary or the committee."] },
  ],
};

/** PR 4 (29 Nov 2026): accepted once by the society owner, on behalf of the society, before logins can be created and before GO LIVE. */
export const SOCIETY_ONBOARDING_AGREEMENT_V1: LegalDoc = {
  key: "society-onboarding-agreement", version: 1, status: "published", title: "Society Onboarding Agreement",
  audience: ["society_admin"], requiredAt: "onboarding",
  between: "Between {{society}} (the Society, acting through its managing committee and its owner login) and {{platform}} (the platform that provides the app).",
  sections: [
    { title: "1. Who accepts and for whom", paras: [
      "This agreement is accepted once by the society owner, the login that manages the Society's settings in the app. The owner accepts on behalf of the Society and its managing committee. Until it is accepted, the app does not let the Society create flat, tenant or committee logins, or press GO LIVE.",
      "If the owner login changes later, the new owner does not accept again unless this agreement changes. A changed agreement is a new version and the owner is asked again." ] },
    { title: "2. The Society's responsibility for resident information", paras: [
      "The Society decides what information about its members, tenants and families is entered in the app, why it is used and who in the Society can see it. The Society, through its managing committee, is responsible for that information and for using it only for the Society's own work.",
      "{{platform}} provides the software and the technical infrastructure on the Society's behalf. It does not use the Society's records for its own purposes and does not routinely open or browse them." ] },
    { title: "3. Looking after logins", bullets: [
      "Create a login only for a real flat, a real tenant or a real committee member of the Society.",
      "Committee logins are for the Chairman and the Secretaries. Give each person their own login and never share one login among committee members.",
      "Hand over a first password privately. Remove or switch off a login when the person is no longer a member, tenant or committee member.",
      "Do not create a login for anyone outside the Society." ] },
    { title: "4. Privacy notice, terms and sharing choices", bullets: [
      "Every login is asked to read and accept the Society Privacy Notice and the Application Terms. The Society must not tell members to skip them.",
      "The owner chooses how members agree to share family details (each person decides, or one tick per flat). The Society keeps the choice truthful and does not tick for members.",
      "When a member asks that their details be hidden or changed, the committee acts promptly. Hiding never needs the family's consent." ] },
    { title: "5. Permissions and roles", paras: [
      "Committee members see and change only what their role needs. The owner can add, reset and remove committee logins, remove flat logins, restore backups and press GO LIVE, so the owner login must be kept safe and handed to a successor on purpose."] },
    { title: "6. Records, backups and going live", paras: [
      "The Society is responsible for keeping its own backups safely and for checking its test data before going live. GO LIVE locks bulk clearing for ever and cannot be undone."] },
    { title: "7. A contact person", paras: [
      "The Society should name a person members can contact about their information, and tell members who it is. The app does not yet record this name."] },
    { title: "8. Changes", paras: ["When this agreement changes, a new version is published and the owner is asked to accept it again."] },
    { title: "9. About this text", paras: ["This agreement was prepared without review by a lawyer. It describes how the app and the Society are expected to work together, to the best of the Society's and {{platform}}'s understanding, and it is not legal advice. It does not promise that any law is complied with. The Society may have it checked by its own adviser."] },
  ],
};

/** PR 5 (29 Nov 2026): the two agreements between the Society and the platform, accepted once by the society owner at onboarding together with the Onboarding Agreement. */
export const SOCIETY_SERVICE_AGREEMENT_V1: LegalDoc = {
  key: "society-service-agreement", version: 1, status: "published", title: "Society Service Agreement",
  audience: ["society_admin"], requiredAt: "onboarding",
  between: "Between {{society}} (the Society) and {{platform}} (the platform that provides the app).",
  sections: [
    { title: "1. What {{platform}} provides", bullets: [
      "The {{platform}} app for the Society's work: flats and families, bills and receipts, complaints, bookings, events, notices, letters and the other screens the Society switches on.",
      "A separate space for the Society. Its records, files and backups are kept apart from every other society's.",
      "The technical infrastructure behind the app, through service providers (Supabase for the database and logins, Cloudflare for file storage and the AI that reads payment screenshots, Vercel for web hosting).",
      "Setting up the Society and its first owner login. After that the Society runs its own app." ] },
    { title: "2. What the Society does", bullets: [
      "Keeps the owner login safe and creates other logins only as the Society Onboarding Agreement says.",
      "Decides what information is entered, who in the Society sees it, and how long it is kept.",
      "Takes its own backups regularly (ADMIN, then BACKUP & RESTORE) and keeps them safely. The Society is responsible for its records.",
      "Checks the numbers, bills and documents in the app. The app helps the Society keep records; it does not move money or give financial, legal or tax advice." ] },
    { title: "3. How {{platform}} treats the Society's records", paras: [
      "{{platform}} does not use the Society's records for its own purposes, does not sell them and does not show them to other societies. It does not routinely open or browse them.",
      "Because it runs the infrastructure, {{platform}} can technically reach the database and the files. It will do so only to run, secure, repair or restore the service, or when the Society asks for help, and it will not copy records for any other purpose." ] },
    { title: "4. Availability and changes", paras: [
      "The app is provided as it is and may be unavailable at times, for example for repairs or because a service provider has a problem. {{platform}} does not promise that it will always be available or free of mistakes.",
      "{{platform}} may improve or change the app. If a change affects how the Society's information is used, the Society will be told." ] },
    { title: "5. Charges", paras: ["Any charge for the service is agreed separately and in writing. Nothing in this agreement creates a charge."] },
    { title: "6. Ending", paras: [
      "The Society may stop using the app at any time. Before it does, the Society should download a full backup. On the Society's written request, {{platform}} will arrange for the Society's records and files to be deleted from the app and its storage, as described in the Data Processing Agreement.",
      "{{platform}} may suspend a society's access if the app is misused, or to protect other societies. It will tell the owner why." ] },
    { title: "7. Law and contact", paras: ["Indian law applies. For any question about this agreement, contact {{platform}} through the owner login's usual contact for the app."] },
    { title: "8. About this text", paras: ["This agreement was prepared without review by a lawyer. It describes how the app and the Society are expected to work together, to the best of the Society's and {{platform}}'s understanding, and it is not legal advice. It does not promise that any law is complied with. The Society may have it checked by its own adviser."] },
  ],
};

export const DATA_PROCESSING_AGREEMENT_V1: LegalDoc = {
  key: "data-processing-agreement", version: 1, status: "published", title: "Data Processing Agreement",
  audience: ["society_admin"], requiredAt: "onboarding",
  between: "Between {{society}} (the Society, which decides how its residents' information is used) and {{platform}} (which handles that information for the Society only through the app).",
  sections: [
    { title: "1. Roles", paras: [
      "The Society, through its managing committee, decides why and how the personal information of its members, tenants and families is used. {{platform}} provides the app and the infrastructure and handles that information only on the Society's behalf and for the Society's purposes.",
      "Whether these roles carry particular legal duties under the Digital Personal Data Protection Act, 2023 and its Rules has not been checked by a lawyer. This agreement states how the two sides intend to work." ] },
    { title: "2. What is handled", paras: ["The records the Society enters in the app: flat, member, tenant and family details, bills and receipts, complaints, bookings, events, notices, letters, uploaded documents and payment screenshots, and the app's access records."] },
    { title: "3. How it is handled", bullets: [
      "Only to provide the app to the Society: storing records, showing them to the Society's own logins, taking backups, and keeping the service running and secure.",
      "Not for advertising, not sold, not used to profile residents, not shown to other societies.",
      "Service providers: Supabase (database and logins), Cloudflare (file storage and the AI that reads payment screenshots) and Vercel (web hosting). {{platform}} chooses them and remains responsible for using them for the Society's records only for the purposes above." ] },
    { title: "4. Keeping societies apart", paras: [
      "Every society's rows carry the society's own identity and the database refuses to show one society's rows to another society's logins. Files are stored under each society's own folder and are opened only through short-lived links after a login check. Backups belong to one society and restore only into the same society.",
      "{{platform}}'s own product-owner page shows societies as counts only (for example the number of flats and logins). It does not show resident records." ] },
    { title: "5. Confidentiality and access", bullets: [
      "{{platform}} does not routinely open the Society's records. Anyone working on the service who can reach them does so only for the purposes in section 3 and keeps them confidential.",
      "Sensitive actions in the app (backups, restores, creating or removing logins, GO LIVE, refused attempts) are written to an access log that the Society's committee can read.",
      "Acceptances of the Society's legal documents and changes to family sharing are recorded in records that cannot be edited from the app and that a restore does not remove." ] },
    { title: "6. Security", paras: [
      "Access depends on the login. A new login must choose its own password at its first sign-in. Files open only through short-lived secure links. The app sends security headers. No system is perfectly secure, and {{platform}} does not promise that none of these measures will ever fail." ] },
    { title: "7. If something goes wrong", paras: [
      "If {{platform}} finds that the Society's personal information has been exposed or misused, it will tell the owner without undue delay, say what is known, and help the Society to inform the people affected and the Data Protection Board of India where the law requires. The exact time limits under the law have not been checked." ] },
    { title: "8. Helping with people's requests", paras: [
      "The Society answers requests from its members about their information. {{platform}} will help where the app is needed to do so, for example to correct or hide a person's details, which the committee can already do in the app, or to find a record." ] },
    { title: "9. Return and deletion", paras: [
      "At any time the Society can download a full backup of its records from the app. When the Society stops using the app, it should do so first. On the Society's written request {{platform}} will arrange for the Society's records and files to be deleted from the app and its storage. Copies held by service providers in their own backups may take some time to expire. How long information must be kept for legal reasons is for the Society to decide, and has not been checked by a lawyer." ] },
    { title: "10. About this text", paras: ["This agreement was prepared without review by a lawyer and is not legal advice. It does not promise that the Society or {{platform}} complies with any law. The Society may have it checked by its own adviser. A changed version is published as a new version and the owner is asked to accept it again."] },
  ],
};

/** Every document and version, oldest first. A new version of a document is added here, never edited in place once published. */
export const LEGAL_DOCS: LegalDoc[] = [SOCIETY_PRIVACY_NOTICE_V1, SOCIETY_PRIVACY_NOTICE_V2, SOCIETY_PRIVACY_NOTICE_V3, APPLICATION_TERMS_V1, SOCIETY_ONBOARDING_AGREEMENT_V1, SOCIETY_SERVICE_AGREEMENT_V1, DATA_PROCESSING_AGREEMENT_V1];

/** The document texts with {{society}} / {{platform}} filled in. With no society name: "your housing society". */
export function renderText(text: string, society?: string | null): string {
  const s = society && society.trim() ? society.trim() : "your housing society";
  return text.replace(/\{\{society\}\}/g, s).replace(/\{\{platform\}\}/g, PLATFORM_NAME);
}
export function renderDoc(doc: LegalDoc, society?: string | null): LegalDoc {
  const r = (t: string) => renderText(t, society);
  return { ...doc, between: r(doc.between), sections: doc.sections.map((s) => ({ title: r(s.title), paras: s.paras?.map(r), bullets: s.bullets?.map(r) })) };
}
/** The latest PUBLISHED version of a document, or undefined. */
export function latestPublished(key: string, docs: LegalDoc[] = LEGAL_DOCS): LegalDoc | undefined {
  return docs.filter((d) => d.key === key && d.status === "published").sort((a, b) => b.version - a.version)[0];
}
/** The text that is hashed: title, audience-free, with the placeholders left in. One line per part, so a wording change changes the hash. */
export function canonicalText(doc: LegalDoc): string {
  const lines = [doc.title, doc.between];
  for (const s of doc.sections) { lines.push(s.title); (s.paras || []).forEach((p) => lines.push(p)); (s.bullets || []).forEach((b) => lines.push("- " + b)); }
  return lines.join("\n");
}
