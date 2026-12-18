export const officialResources = Object.freeze({
  account: {
    icon: 'account_circle',
    title: 'Your account',
    href: 'https://www.ebmud.com/customers/account',
    text: 'Sign in, find My Water Report, see alerts, or manage your account.'
  },
  myWaterReport: {
    icon: 'query_stats',
    title: 'My Water Report',
    href: 'https://www.ebmud.com/water/conservation-and-rebates/my-water-report-program',
    text: 'Learn to use EBMUD’s water use charts and alerts.'
  },
  billingQuestions: {
    title: 'Billing questions',
    href: 'https://www.ebmud.com/customers/billing-questions'
  },
  leaksHighBills: {
    icon: 'plumbing',
    title: 'Leaks and high bills',
    href: 'https://www.ebmud.com/customers/billing-questions/leaks-and-high-bills',
    text: 'See what EBMUD suggests if you suspect a leak or get a higher bill.'
  },
  alertsOutages: {
    icon: 'warning',
    title: 'Alerts and outages',
    href: 'https://www.ebmud.com/customers/alerts',
    text: 'Look up outages and service alerts or get help with water pressure.'
  },
  waterQuality: {
    title: 'Water quality',
    href: 'https://www.ebmud.com/water/about-your-water/water-quality'
  },
  conservationRebates: {
    icon: 'water_drop',
    title: 'Conservation and rebates',
    href: 'https://www.ebmud.com/water/conservation-and-rebates',
    text: 'Get help saving water, watering your yard, and finding rebates.'
  },
  waterSmartGardener: {
    title: 'WaterSmart gardener',
    href: 'https://www.ebmud.com/water/conservation-and-rebates/watersmart-gardener'
  },
  contactEmergency: {
    icon: 'support_agent',
    title: 'Contact EBMUD or report an emergency',
    href: 'https://www.ebmud.com/contact-us',
    text: 'Get help with your account, bill, water pressure, or water quality.'
  }
});

export const landingResources = Object.freeze([
  officialResources.account,
  officialResources.myWaterReport,
  officialResources.leaksHighBills,
  officialResources.conservationRebates,
  officialResources.alertsOutages,
  officialResources.contactEmergency
]);

export const reportOfficialLinks = Object.freeze([
  officialResources.billingQuestions,
  officialResources.leaksHighBills,
  officialResources.alertsOutages,
  officialResources.waterQuality,
  officialResources.conservationRebates,
  officialResources.contactEmergency
]);
