/** The activity log in plain words. A unit test checks that every action is here. */
export const actionGroups = {
  investors: "Investors",
  pages: "Pages and menu",
  research: "Research",
  site: "Settings, images and messages",
  staff: "Staff",
  owner: "Own account and terminal",
} as const;
export type ActionGroup = keyof typeof actionGroups;

export const actionLabels: Record<string, { text: string; group: ActionGroup }> = {
  "investor.added": { text: "Investor added", group: "investors" },
  "investor.edited": { text: "Investor's details changed", group: "investors" },
  "investor.password-issued": { text: "New password issued", group: "investors" },
  "investor.disabled": { text: "Investor disabled", group: "investors" },
  "investor.enabled": { text: "Investor enabled again", group: "investors" },
  "investor.deleted": { text: "Investor deleted", group: "investors" },
  "page.added": { text: "Page added", group: "pages" },
  "page.published": { text: "Page published", group: "pages" },
  "page.unpublished": { text: "Page taken off the site", group: "pages" },
  "page.hidden": { text: "Page hidden", group: "pages" },
  "page.shown": { text: "Page shown again", group: "pages" },
  "page.address-changed": { text: "Address of a page changed", group: "pages" },
  "page.deleted": { text: "Page deleted", group: "pages" },
  "page.added-to-menu": { text: "Page added to the menu", group: "pages" },
  "page.removed-from-menu": { text: "Page removed from the menu", group: "pages" },
  "menu.changed": { text: "Menu changed", group: "pages" },
  "research.added": { text: "Item added", group: "research" },
  "research.published": { text: "Item published", group: "research" },
  "research.unpublished": { text: "Item taken off", group: "research" },
  "research.address-changed": { text: "Address of an item changed", group: "research" },
  "research.readers-changed": { text: "Who can read an item changed", group: "research" },
  "research.made-public": { text: "Item moved to public research", group: "research" },
  "research.made-exclusive": { text: "Item made exclusive", group: "research" },
  "research.deleted": { text: "Item deleted", group: "research" },
  "settings.changed": { text: "Settings changed", group: "site" },
  "image.deleted": { text: "Image deleted", group: "site" },
  "message.deleted": { text: "Message deleted", group: "site" },
  "staff.added": { text: "Staff account added", group: "staff" },
  "staff.edited": { text: "Staff details changed", group: "staff" },
  "staff.password-issued": { text: "New password issued to staff", group: "staff" },
  "staff.authenticator-reset": { text: "Authenticator of staff reset", group: "staff" },
  "staff.disabled": { text: "Staff account disabled", group: "staff" },
  "staff.enabled": { text: "Staff account enabled again", group: "staff" },
  "staff.deleted": { text: "Staff account deleted", group: "staff" },
  "staff.ownership-handed-over": { text: "Role of owner handed over", group: "staff" },
  "own.password-changed": { text: "Own password changed", group: "owner" },
  "own.authenticator-added": { text: "Own authenticator added", group: "owner" },
  "own.authenticator-removed": { text: "Own authenticator removed", group: "owner" },
  // From before there were roles.
  "owner.created": { text: "Owner account created by script", group: "owner" },
  "owner.password-changed": { text: "Own password changed", group: "owner" },
  "owner.authenticator-added": { text: "Own authenticator added", group: "owner" },
  "owner.authenticator-removed": { text: "Own authenticator removed", group: "owner" },
  "owner.authenticator-reset": { text: "Authenticator reset by script", group: "owner" },
};

export const actionText = (action: string) => actionLabels[action]?.text ?? action;
export const actionsIn = (group: ActionGroup) =>
  Object.keys(actionLabels).filter((action) => actionLabels[action]?.group === group);
