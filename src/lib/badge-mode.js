// Optional permissions behind the "Badge on every page" setting.
// Without them the extension only gets access to a tab when the user clicks its icon (activeTab).
export const BADGE_MODE = {
  permissions: ['webRequest', 'webNavigation'],
  origins: ['http://*/*', 'https://*/*'],
};
