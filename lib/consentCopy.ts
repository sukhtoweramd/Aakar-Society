// Words on the public consent pages (LG_06 PR 2). English only for now; Gujarati / Hindi are drafts for PR 3 ("English prevails").
// No society name is typed here: it comes from the database. No claim of legal compliance.
export const ITEM_SHOWS: Record<string, string> = {
  name: "Your name and relation, shown to other logged-in members of this society in the DIRECTORY.",
  mobile: "Your mobile number, shown next to your name in the DIRECTORY.",
  birthday: "Your birthday (day and month, never the year), shown in the DIRECTORY and on the birthday banner.",
  business: "Your profession and business details, listed with your name in the BUSINESS tab.",
};
export const ITEM_TITLE: Record<string, string> = { name: "Name", mobile: "Mobile number", birthday: "Birthday", business: "Business details" };

export const NOTICE_POINTS = [
  "Only members of this society who are logged in can see what you agree to show. It is never shown to the public.",
  "Saying no is fine. Nothing changes for you: you keep every service of the society.",
  "You can stop sharing at any time: tell the head of your family or the committee, and they switch it off.",
  "The society keeps a record of your answer (what, when, and the kind of device). It does not keep your internet address.",
];
export const GENERIC_PROBLEM = "This link has already been used, has run out, or is not correct. Please ask the person who sent it for a new link.";
export const CONFIRM_TEXT = (name: string) => `I am ${name}, and I am answering for myself.`;

export const STOP_LATER = "To stop sharing at any time, tell the head of your family or the committee.";
export const WHAT_IT_MEANS = "What does this mean?";
