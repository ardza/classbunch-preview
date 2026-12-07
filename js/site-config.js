/* ClassBunch site settings: the one place the public name and address live for the browser.
   SITE_NAME is the brand as it shows in headers, titles, footers and share tags (TM until the mark is registered).
   SITE_SHORT is the plain product name (the default teacher name). SITE_URL is the public address.
   tools/site-config.json holds the same values for the build tools and the server; tests/classbunch-brand.test.js checks they match.
   The admin console does not live on SITE_URL; its own address stays in the server config (admin_host). */
(function (root) {
  'use strict';
  root.MASite = Object.freeze({ SITE_NAME: 'ClassBunch\u2122', SITE_SHORT: 'ClassBunch', SITE_URL: 'https://classbunch.com' });
})(window);
