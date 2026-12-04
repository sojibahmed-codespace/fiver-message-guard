/**
 * Ready-to-use, Fiverr-policy-safe message templates.
 *
 * Placeholders use {{double_braces}}. Every template is tested to produce no
 * high or medium policy warnings (see scripts/check-templates.ts).
 */

export interface Template {
  id: string;
  category: TemplateCategory;
  title: string;
  description: string;
  body: string;
}

export type TemplateCategory =
  | "first-contact"
  | "in-progress"
  | "delivery"
  | "revisions"
  | "feedback"
  | "difficult"
  | "mine";

export const TEMPLATE_CATEGORIES: { id: TemplateCategory; title: string }[] = [
  { id: "first-contact", title: "First contact" },
  { id: "in-progress", title: "Order in progress" },
  { id: "delivery", title: "Delivery" },
  { id: "revisions", title: "Revisions" },
  { id: "feedback", title: "Feedback & follow-up" },
  { id: "difficult", title: "Difficult situations" },
  { id: "mine", title: "My templates" },
];

/** Friendly labels and example values for placeholders. */
export const VARIABLES: Record<string, { label: string; example: string }> = {
  buyer_name: { label: "Buyer name", example: "Sarah" },
  your_name: { label: "Your name", example: "Rahim" },
  service: { label: "Service", example: "logo design" },
  project: { label: "Project", example: "your bakery logo" },
  days: { label: "Days", example: "3" },
  date: { label: "Date", example: "Friday" },
  price: { label: "Price", example: "$120" },
  extra_days: { label: "Extra days", example: "2" },
  reason: { label: "Reason", example: "the extra pages you added" },
  revisions: { label: "Revisions included", example: "2" },
  details: { label: "What you need", example: "your brand colors and logo files" },
  delivered: { label: "What you delivered", example: "3 logo concepts in PNG, SVG and PDF" },
  next_step: { label: "Next step", example: "the final color variations" },
  progress: { label: "Progress", example: "the homepage layout is finished" },
};

export const TEMPLATES: Template[] = [
  /* ---------------------------- First contact ---------------------------- */
  {
    id: "reply-inquiry",
    category: "first-contact",
    title: "Reply to a new inquiry",
    description: "Warm first reply that asks the right questions.",
    body: `Hi {{buyer_name}},

Thank you for reaching out! I'd be happy to help with your {{service}}.

To make sure I understand your needs, could you share a few details?
• What is the main goal of the project?
• Do you have any examples or references you like?
• When would you like it to be ready?

Once I have these details, I'll suggest the best package or send you a Custom Offer here on Fiverr.

Best regards,
{{your_name}}`,
  },
  {
    id: "custom-offer-sent",
    category: "first-contact",
    title: "Custom Offer sent",
    description: "Explain the Custom Offer you just sent.",
    body: `Hi {{buyer_name}},

Thanks for the details! I've sent you a Custom Offer for {{project}}.

It includes:
• Delivery in {{days}} days
• {{revisions}} revisions
• All source files

Total: {{price}}. If you'd like to change anything in the offer, just let me know here and I'll update it.

Best regards,
{{your_name}}`,
  },
  {
    id: "not-a-fit",
    category: "first-contact",
    title: "Politely decline a project",
    description: "Say no kindly when a project isn't a good fit.",
    body: `Hi {{buyer_name}},

Thank you for considering me for this project. After reviewing your requirements, I don't think I'm the best fit for it, and I want to be honest with you rather than take on work I can't do perfectly.

I wish you the best of luck, and I hope we can work together on a future project.

Kind regards,
{{your_name}}`,
  },

  /* --------------------------- Order in progress -------------------------- */
  {
    id: "order-started",
    category: "in-progress",
    title: "Order started",
    description: "Confirm you've started and set expectations.",
    body: `Hi {{buyer_name}},

Thank you for your order! I've reviewed your requirements and I'm starting on {{project}} today.

You can expect the first version by {{date}}. If anything changes on your side, feel free to message me here at any time.

Best regards,
{{your_name}}`,
  },
  {
    id: "need-details",
    category: "in-progress",
    title: "Ask for missing information",
    description: "Request what you need to continue.",
    body: `Hi {{buyer_name}},

To continue with your order, I need a few more details from you:
• {{details}}

You can attach the files here in the order page. As soon as I receive them, I'll get right back to work.

Thank you!
{{your_name}}`,
  },
  {
    id: "progress-update",
    category: "in-progress",
    title: "Progress update",
    description: "Keep the buyer informed mid-order.",
    body: `Hi {{buyer_name}},

Just a quick update on your order: {{progress}}.

Next, I'll be working on {{next_step}}. Everything is on track for delivery by {{date}}.

Best regards,
{{your_name}}`,
  },
  {
    id: "extension-request",
    category: "in-progress",
    title: "Request more time",
    description: "Ask for an extension before the deadline.",
    body: `Hi {{buyer_name}},

I wanted to let you know early that I need {{extra_days}} more days to deliver your order because of {{reason}}.

I'll send an extension request through Fiverr so the new date is clear for both of us. I'm sorry for the delay, and thank you for your patience. The extra time will help me deliver the quality you expect.

Best regards,
{{your_name}}`,
  },

  /* ------------------------------- Delivery ------------------------------- */
  {
    id: "delivery",
    category: "delivery",
    title: "Delivery message",
    description: "Clear delivery note with what's included.",
    body: `Hi {{buyer_name}},

Your order is ready! Here's what I've delivered:
• {{delivered}}

Please take a look and let me know if you'd like any changes. You have {{revisions}} revisions included, and I'm happy to adjust anything.

If you're happy with everything, you can accept the delivery to complete the order.

Thank you for working with me!
{{your_name}}`,
  },
  {
    id: "delivery-revised",
    category: "delivery",
    title: "Revised delivery",
    description: "Deliver an updated version after revisions.",
    body: `Hi {{buyer_name}},

I've made the changes you requested and attached the updated files.

Here's a summary of what changed:
• {{details}}

Please take a look and let me know if anything else needs adjusting.

Best regards,
{{your_name}}`,
  },

  /* ------------------------------- Revisions ------------------------------ */
  {
    id: "revision-accepted",
    category: "revisions",
    title: "Revision received",
    description: "Confirm a revision request.",
    body: `Hi {{buyer_name}},

Thank you for the notes! I'll work on these changes now and send the updated version by {{date}}.

If you think of anything else in the meantime, just add it here so I can include it in the same revision.

Best regards,
{{your_name}}`,
  },
  {
    id: "out-of-scope",
    category: "revisions",
    title: "Request is outside the original scope",
    description: "Offer an extra politely for new work.",
    body: `Hi {{buyer_name}},

Thank you for the request! This change goes beyond the original scope of the order, since it includes {{reason}}.

I'd be glad to do it. I can add it as an extra to this order for {{price}} and {{extra_days}} additional days. Let me know if that works for you and I'll send the offer here on Fiverr.

Best regards,
{{your_name}}`,
  },

  /* -------------------------- Feedback & follow-up ------------------------ */
  {
    id: "honest-feedback",
    category: "feedback",
    title: "Thank you after completion",
    description: "A neutral note that invites honest feedback.",
    body: `Hi {{buyer_name}},

Thank you for working with me on {{project}}! It was a pleasure.

If you have a moment, I'd appreciate your honest thoughts about the experience. It helps me keep improving.

Wishing you all the best,
{{your_name}}`,
  },
  {
    id: "repeat-work",
    category: "feedback",
    title: "Welcome back a returning buyer",
    description: "Reply when a past buyer messages again.",
    body: `Hi {{buyer_name}},

Great to hear from you again! I'd be happy to help with your next project.

Please share the details here and I'll put together the best option for you.

Best regards,
{{your_name}}`,
  },

  /* -------------------------- Difficult situations ------------------------ */
  {
    id: "decline-offplatform",
    category: "difficult",
    title: "Buyer asks to work outside Fiverr",
    description: "Stay on Fiverr without sounding rude.",
    body: `Hi {{buyer_name}},

Thank you for the suggestion! To keep both of us protected, I keep all communication, files and orders here on Fiverr.

This way your order is secure and everything stays in one place. I'm happy to continue here and send you a Custom Offer whenever you're ready.

Best regards,
{{your_name}}`,
  },
  {
    id: "unhappy-buyer",
    category: "difficult",
    title: "Respond to an unhappy buyer",
    description: "Calm, solution-focused reply.",
    body: `Hi {{buyer_name}},

I'm sorry to hear that the delivery didn't meet your expectations, and thank you for telling me.

Could you let me know exactly which parts you'd like changed? I want to make this right and will prioritize your revision as soon as I have your notes.

Best regards,
{{your_name}}`,
  },
  {
    id: "cancel-mutual",
    category: "difficult",
    title: "Suggest a mutual cancellation",
    description: "When the order can't be completed.",
    body: `Hi {{buyer_name}},

I've reviewed the situation carefully, and I don't think I can complete this order the way you need it because of {{reason}}.

So that you aren't left waiting, I'd suggest a mutual cancellation through Fiverr's Resolution Center. I'm sorry it didn't work out this time, and thank you for understanding.

Kind regards,
{{your_name}}`,
  },
  {
    id: "buyer-silent",
    category: "difficult",
    title: "Buyer hasn't replied",
    description: "Friendly nudge when you're waiting on the buyer.",
    body: `Hi {{buyer_name}},

Just checking in. I'm still waiting for {{details}} to continue with your order.

Whenever you're ready, please share it here and I'll continue right away.

Best regards,
{{your_name}}`,
  },
];

export const PLACEHOLDER_RE = /\{\{\s*(\w+)\s*\}\}/g;

export function templateVariables(body: string): string[] {
  return [...new Set([...body.matchAll(PLACEHOLDER_RE)].map((m) => m[1]))];
}

export function fillTemplate(body: string, values: Record<string, string>): string {
  return body.replace(PLACEHOLDER_RE, (whole, name: string) => values[name]?.trim() || whole);
}

export function variableLabel(name: string) {
  return VARIABLES[name]?.label ?? name.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}
