/* Social sign-in settings for Renderblender.
   Each provider only works once you've registered the site with them AND the site is on a real https address
   (not a file opened from your computer). Paste the IDs in and the buttons switch on.

   Google:  console.cloud.google.com → APIs & Services → Credentials → OAuth client ID (Web).
            Add your site address under "Authorised JavaScript origins".
   Apple:   developer.apple.com → Identifiers → Services IDs. Turn on "Sign in with Apple",
            add your domain and the return URL (your signin.html address).
   Xbox:    portal.azure.com → App registrations → New. Supported accounts: "Personal Microsoft accounts only".
            Add a Single-page application redirect URI (your signin.html address). Xbox accounts are Microsoft accounts.
   Discord: discord.com/developers/applications → New Application → OAuth2. Copy the Client ID (never the secret).
            Add a Redirect (your signin.html AND signup.html addresses, exactly as they appear in the address bar).
            Only the "identify" scope is used: your Discord name and ID, nothing else.
            The Discord button stays hidden until discordClientId is filled in. */
/* Community: where "Send to the community" points. A GitHub new-issue address gets the form
   (.github/ISSUE_TEMPLATE/community.yml) with the name and credit filled in. Change it to any form you like.

   Donations: paste the full https:// link of your donation page into donateUrl. The Donate button on the
   home and account pages stays hidden until it's filled in. Fill in [DONATION SERVICE] in privacy.html
   and terms.html at the same time. */
window.RB_CONFIG = {
  communitySubmitUrl: 'https://github.com/bnaunidh/renderblender/issues/new',
  donateUrl: '',
  googleClientId: '',
  appleServiceId: '',
  appleRedirectURI: '',
  microsoftClientId: '',
  discordClientId: '',
  discordRedirectURI: ''
};
