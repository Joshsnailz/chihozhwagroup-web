// Copy for the public help page. It is kept general on purpose: prices,
// allowances and dates live in the back end's facts, and this page must not
// state a figure that could contradict them.

export interface Section {
  id: string;
  eyebrow: string;
  title: string;
  intro: string;
  points: { title: string; body: string }[];
}

export const SECTIONS: Section[] = [
  {
    id: "mobile",
    eyebrow: "Mobile",
    title: "Plans that fit how you use your phone",
    intro:
      "From a simple plan for calls and texts to unlimited data, every plan comes with UK calls and texts, 5G where we have it, and the option to change plan as your needs change.",
    points: [
      {
        title: "Four plans, one network",
        body: "Lite, Core, Plus and Flex Unlimited cover light use through to streaming on the move. See plans in your account for what each one includes today.",
      },
      {
        title: "Change when you need to",
        body: "Move up or down a plan from your account or by asking us in chat. We'll tell you when the change takes effect before you confirm it.",
      },
      {
        title: "Lost or stolen phone",
        body: "We can block your SIM straight away and send a replacement, so nobody else can use your allowance.",
      },
    ],
  },
  {
    id: "broadband",
    eyebrow: "Broadband",
    title: "Fibre broadband for home",
    intro:
      "Our fibre plans are available in towns and cities across the UK. Enter your postcode in chat to check what's available at your address.",
    points: [
      {
        title: "Check availability",
        body: "Coverage changes as we build. Ask in chat with your postcode for an up-to-date answer.",
      },
      {
        title: "Fixing a fault",
        body: "Most problems are solved by restarting the router. If not, we can run a line test and, where needed, book an engineer visit.",
      },
      {
        title: "Outages",
        body: "If several homes nearby are affected, we'll tell you what we know and when we expect it to be fixed.",
      },
    ],
  },
  {
    id: "roaming",
    eyebrow: "Roaming",
    title: "Using your phone abroad",
    intro:
      "Take your plan with you. What's included depends on where you're going and which plan you're on, so check before you travel.",
    points: [
      {
        title: "Europe and beyond",
        body: "Many destinations are covered by your plan; others have a daily rate or an add-on. See plans or ask us in chat for your destination.",
      },
      {
        title: "Switch roaming on or off",
        body: "Roaming can be turned on or off for each line. We can do it for you in chat once we've checked your details.",
      },
      {
        title: "Calling home",
        body: "Calls and texts to UK numbers from abroad are treated differently from international calls made from the UK. Ask us if you're not sure.",
      },
    ],
  },
  {
    id: "devices",
    eyebrow: "Devices",
    title: "Phones and gadgets",
    intro:
      "Buy a phone outright or spread the cost, and pair it with the plan that suits you. Every device comes with a warranty.",
    points: [
      {
        title: "Pay your way",
        body: "Pay for a device upfront or by monthly instalments. Either way, the price is set out clearly before you order.",
      },
      {
        title: "Warranty and repairs",
        body: "If something goes wrong, tell us in chat. We'll check your warranty and explain the next steps.",
      },
      {
        title: "Bring your own phone",
        body: "SIM-only plans work with any unlocked phone that supports our network.",
      },
    ],
  },
];

export const HELP_TOPICS = [
  { title: "Understanding your bill", body: "What each line on your bill means and when it's due.", prompt: "Check my bill" },
  { title: "Roaming abroad", body: "What's included where you're going, and switching roaming on.", prompt: "Roaming abroad" },
  { title: "Report a fault", body: "No signal, slow broadband or a line that's down.", prompt: "Report a fault" },
  { title: "Lost or stolen phone", body: "Block your SIM and get a replacement.", prompt: "I've lost my phone" },
  { title: "Change your plan", body: "Move to a plan that suits you better.", prompt: "I'd like to change my plan" },
  { title: "Speak to a person", body: "Billing, complaints, or anything we can't sort in chat.", prompt: "Talk to a person" },
] as const;
