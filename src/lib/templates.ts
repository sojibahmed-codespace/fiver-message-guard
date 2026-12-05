/**
 * Message templates.
 *
 * Templates and categories live in the database and are managed from the
 * admin panel (/admin). The lists below are only the starting content that is
 * copied into an empty database on first run.
 *
 * Placeholders use {{double_braces}}.
 */

export interface Template {
  id: string;
  /** Category id. "mine" is reserved for templates saved in the browser. */
  category: string;
  title: string;
  description: string;
  body: string;
}

export interface TemplateCategoryInfo {
  id: string;
  title: string;
}

export const MINE_CATEGORY: TemplateCategoryInfo = { id: "mine", title: "My templates" };

export const SEED_CATEGORIES: TemplateCategoryInfo[] = [
  { id: "first-contact", title: "First contact" },
  { id: "in-progress", title: "Order in progress" },
  { id: "extensions", title: "Time extensions" },
  { id: "delivery", title: "Delivery" },
  { id: "revisions", title: "Revisions" },
  { id: "feedback", title: "Follow-up & feedback" },
  { id: "difficult", title: "Difficult situations" },
];

/** Friendly labels and example values for placeholders. */
export const VARIABLES: Record<string, { label: string; example: string; default?: string }> = {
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
  support_days: { label: "Support days", example: "30", default: "30" },
  progress: { label: "Progress", example: "the homepage layout is finished" },
};

export const SEED_TEMPLATES: Template[] = [
  /* ---------------------------- First contact ---------------------------- */
  {
    id: "reply-inquiry",
    category: "first-contact",
    title: "Reply to a new inquiry",
    description: "Warm first reply that asks the right questions.",
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

Thank you for considering me for this project. After reviewing your requirements, I don't think I'm the best fit for it, and I want to be honest with you rather than take on work I can't do perfectly.

I wish you the best of luck, and I hope we can work together on a future project.

Kind regards,
{{your_name}}`,
  },

  {
    id: "security-note",
    category: "first-contact",
    title: "Keep communication on Fiverr",
    description: "Security note to send at the start of a project.",
    body: `Hi there,

Just a quick note for your security: please keep all communication about this project here on Fiverr.

If anyone contacts you somewhere else claiming to be part of my team, please check with me here before replying, and I'll confirm whether it's genuine.

Keeping everything in this chat makes the project secure and transparent from start to finish.

Best regards,
{{your_name}}`,
  },
  {
    id: "security-note-short",
    category: "first-contact",
    title: "Quick scam-safety reminder",
    description: "Short, friendly version of the security note.",
    body: `Hi there,

One quick thing: please use this Fiverr chat for everything related to the project. If someone reaches out to you elsewhere saying they're from my team, let me know here before you respond.

This keeps everything secure and avoids any confusion. Thanks!
{{your_name}}`,
  },

  /* --------------------------- Order in progress -------------------------- */
  {
    id: "order-started",
    category: "in-progress",
    title: "Order started",
    description: "Confirm you've started and set expectations.",
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

Just a quick update on your order: {{progress}}.

Next, I'll be working on {{next_step}}. Everything is on track for delivery by {{date}}.

Best regards,
{{your_name}}`,
  },
  {
    id: "extension-request",
    category: "extensions",
    title: "Request more time",
    description: "Ask for an extension before the deadline.",
    body: `Hi there,

I wanted to let you know early that I need {{extra_days}} more days to deliver your order because of {{reason}}.

I'll send an extension request through Fiverr so the new date is clear for both of us. I'm sorry for the delay, and thank you for your patience. The extra time will help me deliver the quality you expect.

Best regards,
{{your_name}}`,
  },

  /* ---------------------------- Time extensions --------------------------- */
  {
    id: "ext-deadline-changes",
    category: "extensions",
    title: "Deadline is close: time for changes",
    description: "Extend so the buyer has time to ask for changes.",
    body: `Hi there,

As the delivery deadline is approaching, I've sent you a time extension request. This gives us enough time for any further changes you might need.

Please accept the extension request so we can continue without any deadline pressure.

Thank you!
{{your_name}}`,
  },
  {
    id: "ext-waiting-buyer",
    category: "extensions",
    title: "Waiting to hear back from the buyer",
    description: "Extend while you wait for the buyer's response.",
    body: `Hi there,

I'm waiting to hear back from you before moving on to the next steps, and the order deadline is getting close, so I've sent a time extension request.

The extra time lets us apply any updates properly without rushing. Please accept the extension request. I appreciate your patience and cooperation.

Best regards,
{{your_name}}`,
  },
  {
    id: "ext-no-issues-yet",
    category: "extensions",
    title: "No changes requested yet",
    description: "Extend when the buyer hasn't shared any issues so far.",
    body: `Hi there,

So far I haven't received any specific issues or new requirements for the current work, so I'm waiting for your thoughts before making further adjustments.

Since the deadline is approaching, I've sent a time extension request. This gives us the flexibility to make any changes once you've had a chance to look everything over.

Please accept the extension request. Thank you!
{{your_name}}`,
  },
  {
    id: "ext-still-working",
    category: "extensions",
    title: "Still working on the latest changes",
    description: "Extend while you finish the buyer's last revision.",
    body: `Hi there,

I'm still working on your latest changes and will send the update as soon as it's ready. Since the delivery time is almost over, I've sent a time extension request so I can finish everything properly.

Please accept the extension request. Thank you for your patience!
{{your_name}}`,
  },
  {
    id: "ext-more-days",
    category: "extensions",
    title: "A few more days to keep the quality",
    description: "Ask for extra days to finish the remaining work carefully.",
    body: `Hi there,

To make sure the remaining work is completed properly and gets the attention it deserves, I'd like to ask for {{extra_days}} more days on the delivery timeline.

This lets me finish everything carefully and keep the quality you expect, rather than rushing the final stages. I've sent a time extension request, so please accept it whenever you have a moment.

Thank you for your patience and understanding.
{{your_name}}`,
  },
  {
    id: "ext-overdue",
    category: "extensions",
    title: "Order has passed its delivery date",
    description: "Extend a late order while you wait on the buyer.",
    body: `Hi there,

I'm still waiting to hear from you, and no specific issues have been shared yet. As the order has now passed its delivery date, I've sent a time extension request.

Accepting it gives us enough time to make any changes once you share your thoughts. Thank you for understanding!
{{your_name}}`,
  },
  {
    id: "ext-short",
    category: "extensions",
    title: "Short extension request",
    description: "Quick note asking the buyer to accept the extension.",
    body: `Hi there,

The delivery deadline is getting close, so I've sent a time extension request to give us enough time for any updates. Please accept it when you can. Thank you!
{{your_name}}`,
  },

  /* ------------------------------- Delivery ------------------------------- */
  {
    id: "delivery",
    category: "delivery",
    title: "Delivery message",
    description: "Clear delivery note with what's included.",
    body: `Hi there,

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
    body: `Hi there,

I've made the changes you requested and attached the updated files.

Here's a summary of what changed:
• {{details}}

Please take a look and let me know if anything else needs adjusting.

Best regards,
{{your_name}}`,
  },

  {
    id: "delivery-support",
    category: "delivery",
    title: "Delivery with free support period",
    description: "Deliver the order and offer ongoing support afterwards.",
    body: `Hi there,

I've completed all the work on my end, so I'm delivering your project now.

After you accept the delivery, you'll still have {{support_days}} days of free support from me. If you need any changes or adjustments during that time, just message me here on Fiverr and I'll take care of it.

If everything looks good, please accept the delivery to complete the order.

It's been a pleasure working with you, and I hope we can work together again.

Best regards,
{{your_name}}`,
  },
  {
    id: "delivery-deadline",
    category: "delivery",
    title: "Delivery as the deadline approaches",
    description: "Deliver on time and reassure the buyer that support continues.",
    body: `Hi there,

The work is complete on my side, and since the order deadline is approaching, I'm delivering the project now.

This doesn't end our work together. You'll have {{support_days}} days of free support after accepting, so if you notice anything you'd like adjusted, send me a message here and I'll be happy to update it.

If everything looks good, please go ahead and accept the delivery.

Thank you!
{{your_name}}`,
  },

  /* ------------------------------- Revisions ------------------------------ */
  {
    id: "revision-accepted",
    category: "revisions",
    title: "Revision received",
    description: "Confirm a revision request.",
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

Great to hear from you again! I'd be happy to help with your next project.

Please share the details here and I'll put together the best option for you.

Best regards,
{{your_name}}`,
  },

  {
    id: "follow-up-updates",
    category: "feedback",
    title: "Follow up on your latest update",
    description: "Check in when the buyer hasn't responded to your changes.",
    body: `Hi there,

I hope you're doing well.

I just wanted to follow up and see if you've had a chance to look at the latest updates I shared.

Please let me know if everything looks good, or if there's anything you'd like me to change. I'll make the adjustments and send them back to you promptly.

Looking forward to hearing from you.

Best regards,
{{your_name}}`,
  },
  {
    id: "follow-up-short",
    category: "feedback",
    title: "Short follow-up",
    description: "A brief, friendly nudge about your last update.",
    body: `Hi there,

Just checking in to see if you've had a chance to look at my last update. Let me know if everything looks good or if you'd like any changes.

Looking forward to hearing from you!
{{your_name}}`,
  },

  /* -------------------------- Difficult situations ------------------------ */
  {
    id: "decline-offplatform",
    category: "difficult",
    title: "Buyer asks to work outside Fiverr",
    description: "Stay on Fiverr without sounding rude.",
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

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
    body: `Hi there,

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
